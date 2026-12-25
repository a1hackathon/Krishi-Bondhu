"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { isSameOriginAction } from "@/server/auth/csrf";
import { getCurrentUser } from "@/server/auth/service";
import { logger } from "@/server/logger";
import { currentCropStage, daysPassed, netProfit, sumAmounts, totalLandDecimals, type CropStage } from "@/server/farmer/calculations";
import {
  createCostRecord, createCropPlan, createFarmTask, deleteCashRecords, deleteCropPlans, deleteFarmTasks, createIncomeRecord, createPlot, listCashflow, listCropPlans,
  listFarmerActiveAlerts, listFarmerAlertHistory, listFarmTasks, listPlots, setFarmTaskCompleted, updateFarmTask, updateCostRecord, updateCropPlan,
  updateIncomeRecord, updatePlot, type CashRecord, type CropPlanItem, type FarmerAlertHistoryItem, type FarmerAlertItem, type FarmTaskItem,
  type PlotItem,
} from "@/server/farmer/records";
import { listFarmerSuggestions, refreshFarmerSuggestions, type SuggestionItem } from "@/server/farmer/suggestions";
import { listSavedItems, removeSavedItem, setPostSaved, setSuggestionSaved, type SavedItem } from "@/server/farmer/saved";
import { detectMediaMime, loadPostForAssistant } from "@/server/community/community";
import { financeRanges } from "@/lib/finance-range";
import { getFinanceInsight, type FinanceInsight } from "@/server/farmer/finance-insight";
import { rankCrops, type CropStatus } from "@/lib/crop-deck";
import { syncStageTasks } from "@/server/farmer/crop-stage-tasks";
import {
  deleteFarmerConversation, getFarmerConversation, listFarmerConversations, sendFarmerMessage,
  type ConversationDetail, type ConversationSummary, type ChatMessageItem,
} from "@/server/farmer/ai-assistant";

export type FarmActionState = { ok: boolean; message: string };
export type SectionResult<T> = { ok: true; data: T } | { ok: false };

const messages = {
  en: {
    origin: "This request could not be verified. Refresh and try again.",
    session: "Your session has ended. Sign in again.",
    farmerOnly: "Only Farmer accounts can use these records.",
    invalid: "Check the highlighted fields and try again.",
    saved: "Saved.",
    taskNotFound: "This task could not be found.",
    recordNotFound: "This record could not be found. It may have been removed.",
    failed: "Could not save. Please try again.",
  },
  bn: {
    origin: "অনুরোধটি যাচাই করা যায়নি। পৃষ্ঠাটি রিফ্রেশ করে আবার চেষ্টা করুন।",
    session: "আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।",
    farmerOnly: "শুধুমাত্র কৃষক অ্যাকাউন্ট এই তথ্যগুলো ব্যবহার করতে পারবে।",
    invalid: "চিহ্নিত ঘরগুলো দেখে আবার চেষ্টা করুন।",
    saved: "সংরক্ষণ হয়েছে।",
    taskNotFound: "এই কাজটি খুঁজে পাওয়া যায়নি।",
    recordNotFound: "এই তথ্যটি খুঁজে পাওয়া যায়নি। এটি মুছে ফেলা হয়ে থাকতে পারে।",
    failed: "সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।",
  },
} as const;

function copyFor(locale: string) {
  return locale === "bn" ? messages.bn : messages.en;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Invalid date");
/** The client's calendar day, accepted only near the server's own (time zones differ by at most a day). */
const clientToday = isoDate.refine((value) => Math.abs(Date.parse(`${value}T00:00:00.000Z`) - Date.now()) <= 2 * 86_400_000);

const optionalNote = z.string().trim().max(300).transform((value) => value || null);
const amountTaka = z.number().int().min(1).max(100_000_000);

const taskSchema = z.object({
  title: z.string().trim().min(3).max(120),
  dueDate: z.union([isoDate, z.literal("")]).transform((value) => value || null),
});
const costSchema = z.object({
  title: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60),
  amountTaka,
  recordDate: isoDate,
  note: optionalNote,
});
const incomeSchema = z.object({
  title: z.string().trim().min(1).max(120),
  amountTaka,
  recordDate: isoDate,
  note: optionalNote,
});
const plotSchema = z.object({
  label: z.string().trim().min(1).max(120),
  amount: z.number().positive().max(100_000).multipleOf(0.01),
  unit: z.enum(["decimal", "acre"]),
});
const cropSchema = z.object({
  cropName: z.string().trim().min(1).max(80),
  variety: z.string().trim().max(60).default("").transform((value) => value || null),
  startDate: isoDate,
  totalDays: z.number().int().min(1).max(365),
  plotId: z.union([z.string().uuid(), z.literal("")]).default("").transform((value) => value || null),
});
const taskIdSchema = z.string().uuid();

async function canMutate(): Promise<boolean> {
  return isSameOriginAction(await headers());
}

/** Resolves the signed-in Farmer, or returns the reason it failed. */
async function currentFarmer(): Promise<{ id: string } | "session" | "role"> {
  const user = await getCurrentUser();
  if (!user) return "session";
  if (user.role !== "FARMER") return "role";
  return { id: user.id };
}

function failureMessage(t: ReturnType<typeof copyFor>, reason: "session" | "role") {
  return reason === "session" ? t.session : t.farmerOnly;
}

class RecordNotFoundError extends Error {}

async function runMutation(locale: string, work: (userId: string) => Promise<void>, parsed: boolean): Promise<FarmActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  if (!parsed) return { ok: false, message: t.invalid };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false, message: failureMessage(t, farmer) };
  try {
    await work(farmer.id);
    return { ok: true, message: t.saved };
  } catch (error) {
    if (error instanceof RecordNotFoundError) return { ok: false, message: t.recordNotFound };
    logger.error("Farmer record save failed.", { errorCode: error instanceof Error ? error.name : "unknown" });
    return { ok: false, message: t.failed };
  }
}

/** Runs an update for one record the farmer owns; a foreign or missing id reports not found. */
async function runUpdate(
  locale: string,
  recordId: unknown,
  parsed: boolean,
  work: (userId: string, id: string) => Promise<boolean>,
): Promise<FarmActionState> {
  const id = z.string().uuid().safeParse(recordId);
  if (!id.success) return { ok: false, message: copyFor(locale).recordNotFound };
  return runMutation(locale, async (userId) => {
    if (!(await work(userId, id.data))) throw new RecordNotFoundError("record-not-found");
  }, parsed);
}

/**
 * With the client's day, crops that just reached a stage first get their one-day task,
 * so it shows in the same list. A failed sync never blocks the tasks themselves.
 */
export async function loadTasksAction(today?: unknown): Promise<SectionResult<FarmTaskItem[]>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  const sync = clientToday.safeParse(today);
  if (sync.success) await syncStageTasks(farmer.id, sync.data);
  try {
    return { ok: true, data: await listFarmTasks(farmer.id) };
  } catch {
    return { ok: false };
  }
}

export async function createTaskAction(input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = taskSchema.safeParse(input);
  return runMutation(locale, (userId) => createFarmTask(userId, parsed.data!), parsed.success);
}

export async function updateTaskAction(taskId: unknown, input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = taskSchema.safeParse(input);
  return runUpdate(locale, taskId, parsed.success, (userId, id) => updateFarmTask(userId, id, parsed.data!));
}

export async function deleteTasksAction(taskIds: unknown, locale: string): Promise<FarmActionState> {
  const parsed = z.array(taskIdSchema).min(1).max(200).safeParse(taskIds);
  if (!parsed.success) return { ok: false, message: copyFor(locale).taskNotFound };
  return runMutation(locale, async (userId) => {
    await deleteFarmTasks(userId, parsed.data);
  }, true);
}

export async function setTaskCompletedAction(taskId: unknown, completed: boolean, locale: string): Promise<FarmActionState> {
  const t = copyFor(locale);
  const parsed = taskIdSchema.safeParse(taskId);
  if (!parsed.success) return { ok: false, message: t.taskNotFound };
  return runMutation(locale, async (userId) => {
    const updated = await setFarmTaskCompleted(userId, parsed.data, completed);
    if (!updated) throw new Error("task-not-found");
  }, true);
}

export async function loadCashflowAction(): Promise<SectionResult<{ costs: CashRecord[]; incomes: CashRecord[]; totals: { cost: number; income: number; profit: number } }>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const { costs, incomes } = await listCashflow(farmer.id);
    const cost = sumAmounts(costs);
    const income = sumAmounts(incomes);
    return { ok: true, data: { costs, incomes, totals: { cost, income, profit: netProfit(income, cost) } } };
  } catch {
    return { ok: false };
  }
}

export async function createCostAction(input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = costSchema.safeParse(input);
  return runMutation(locale, (userId) => createCostRecord(userId, parsed.data!), parsed.success);
}

export async function updateCostAction(recordId: unknown, input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = costSchema.safeParse(input);
  return runUpdate(locale, recordId, parsed.success, (userId, id) => updateCostRecord(userId, id, parsed.data!));
}

export async function deleteCashRecordsAction(input: unknown, locale: string): Promise<FarmActionState> {
  const ids = z.array(z.string().uuid()).max(200);
  const parsed = z.object({ costIds: ids, incomeIds: ids })
    .refine((value) => value.costIds.length + value.incomeIds.length > 0)
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: copyFor(locale).recordNotFound };
  return runMutation(locale, async (userId) => {
    await deleteCashRecords(userId, parsed.data);
  }, true);
}

/** AI summary of the farmer's own income and cost in one Finance range; `today` is the farmer's local date. */
export async function loadFinanceInsightAction(range: unknown, today: unknown, locale: string): Promise<SectionResult<FinanceInsight>> {
  const parsed = z.object({ range: z.enum(financeRanges), today: isoDate }).safeParse({ range, today });
  if (!parsed.success) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const cash = await listCashflow(farmer.id);
    return { ok: true, data: await getFinanceInsight(farmer.id, cash, parsed.data.range, parsed.data.today, locale) };
  } catch (error) {
    logger.error("Finance insight failed.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function createIncomeAction(input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = incomeSchema.safeParse(input);
  return runMutation(locale, (userId) => createIncomeRecord(userId, parsed.data!), parsed.success);
}

export async function updateIncomeAction(recordId: unknown, input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = incomeSchema.safeParse(input);
  return runUpdate(locale, recordId, parsed.success, (userId, id) => updateIncomeRecord(userId, id, parsed.data!));
}

export async function loadLandAction(): Promise<SectionResult<{ plots: PlotItem[]; totalDecimals: number }>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const plots = await listPlots(farmer.id);
    return { ok: true, data: { plots, totalDecimals: totalLandDecimals(plots) } };
  } catch {
    return { ok: false };
  }
}

export async function createPlotAction(input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = plotSchema.safeParse(input);
  return runMutation(locale, (userId) => createPlot(userId, parsed.data!), parsed.success);
}

export async function updatePlotAction(plotId: unknown, input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = plotSchema.safeParse(input);
  return runUpdate(locale, plotId, parsed.success, (userId, id) => updatePlot(userId, id, parsed.data!));
}

export type CropDeckItem = { id: string; cropName: string; variety: string | null; totalDays: number; status: CropStatus };

/** Crops in the field for the Home deck, the one nearest a milestone first. */
export async function loadCropDeckAction(today: unknown): Promise<SectionResult<CropDeckItem[]>> {
  const parsed = clientToday.safeParse(today);
  if (!parsed.success) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  await syncStageTasks(farmer.id, parsed.data);
  try {
    const ranked = rankCrops(await listCropPlans(farmer.id), parsed.data);
    return { ok: true, data: ranked.map(({ id, cropName, variety, totalDays, status }) => ({ id, cropName, variety, totalDays, status })) };
  } catch {
    return { ok: false };
  }
}

export type CropPlanView = CropPlanItem & { daysPassed: number; stage: CropStage };

export async function loadCropPlansAction(): Promise<SectionResult<CropPlanView[]>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const today = new Date();
    const plans = await listCropPlans(farmer.id);
    return {
      ok: true,
      data: plans.map((plan) => {
        const start = new Date(`${plan.startDate}T00:00:00.000Z`);
        const passed = daysPassed(start, plan.totalDays, today);
        return { ...plan, daysPassed: passed, stage: currentCropStage(passed, plan.totalDays) };
      }),
    };
  } catch {
    return { ok: false };
  }
}

export async function loadFarmerAlertsAction(): Promise<SectionResult<FarmerAlertItem[]>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    return { ok: true, data: await listFarmerActiveAlerts(farmer.id) };
  } catch {
    return { ok: false };
  }
}

export async function loadFarmerAlertHistoryAction(): Promise<SectionResult<FarmerAlertHistoryItem[]>> {
  const farmer = await currentFarmer();
  // Officers and admins can open the window too; alerts are matched to a farmer's area, so theirs is empty.
  if (farmer === "role") return { ok: true, data: [] };
  if (typeof farmer === "string") return { ok: false };
  try {
    return { ok: true, data: await listFarmerAlertHistory(farmer.id) };
  } catch {
    return { ok: false };
  }
}

export async function createCropPlanAction(input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = cropSchema.safeParse(input);
  return runMutation(locale, async (userId) => {
    if (!(await createCropPlan(userId, parsed.data!))) throw new RecordNotFoundError();
  }, parsed.success);
}

export async function deleteCropPlansAction(planIds: unknown, locale: string): Promise<FarmActionState> {
  const parsed = z.array(z.string().uuid()).min(1).max(200).safeParse(planIds);
  if (!parsed.success) return { ok: false, message: copyFor(locale).recordNotFound };
  return runMutation(locale, async (userId) => {
    await deleteCropPlans(userId, parsed.data);
  }, true);
}

export async function updateCropPlanAction(planId: unknown, input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = cropSchema.safeParse(input);
  return runUpdate(locale, planId, parsed.success, (userId, id) => updateCropPlan(userId, id, parsed.data!));
}

// -------------------------------------------------------------
// Suggestions & Krishi AI Assistant Actions (M5)
// -------------------------------------------------------------

export async function loadSuggestionsAction(locale?: string): Promise<SectionResult<SuggestionItem[]>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const data = await listFarmerSuggestions(farmer.id, locale);
    return { ok: true, data };
  } catch (error) {
    logger.error("Failed to load suggestions.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function refreshSuggestionsAction(locale?: string): Promise<SectionResult<SuggestionItem[]>> {
  if (!(await canMutate())) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const data = await refreshFarmerSuggestions(farmer.id, locale);
    return { ok: true, data };
  } catch (error) {
    logger.error("Failed to refresh suggestions.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function loadSavedItemsAction(locale?: string): Promise<SectionResult<SavedItem[]>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    return { ok: true, data: await listSavedItems(farmer.id, locale) };
  } catch (error) {
    logger.error("Failed to load saved items.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

const saveInput = z.object({ id: z.string().uuid(), saved: z.boolean() });

/** Bookmark a suggestion (kind "suggestion") or a community post (kind "post"). */
export async function setSavedAction(kind: "suggestion" | "post", input: unknown, locale: string): Promise<FarmActionState> {
  const parsed = saveInput.safeParse(input);
  return runMutation(locale, async (userId) => {
    const { id, saved } = parsed.data!;
    const found = kind === "post" ? await setPostSaved(userId, id, saved) : await setSuggestionSaved(userId, id, saved);
    if (!found) throw new RecordNotFoundError();
  }, parsed.success && (kind === "post" || kind === "suggestion"));
}

export async function removeSavedItemAction(savedId: unknown, locale: string): Promise<FarmActionState> {
  const parsed = z.string().uuid().safeParse(savedId);
  return runMutation(locale, async (userId) => {
    if (!(await removeSavedItem(userId, parsed.data!))) throw new RecordNotFoundError();
  }, parsed.success);
}

export async function loadConversationsAction(): Promise<SectionResult<ConversationSummary[]>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const data = await listFarmerConversations(farmer.id);
    return { ok: true, data };
  } catch (error) {
    logger.error("Failed to load AI conversations.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function loadConversationDetailAction(conversationId: unknown): Promise<SectionResult<ConversationDetail>> {
  const parsed = z.string().uuid().safeParse(conversationId);
  if (!parsed.success) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const data = await getFarmerConversation(farmer.id, parsed.data);
    if (!data) return { ok: false };
    return { ok: true, data };
  } catch (error) {
    logger.error("Failed to load conversation detail.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function deleteConversationAction(conversationId: unknown, locale: string): Promise<FarmActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = z.string().uuid().safeParse(conversationId);
  if (!parsed.success) return { ok: false, message: t.recordNotFound };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false, message: failureMessage(t, farmer) };
  try {
    const deleted = await deleteFarmerConversation(farmer.id, parsed.data);
    if (!deleted) return { ok: false, message: t.recordNotFound };
    return { ok: true, message: t.saved };
  } catch (error) {
    logger.error("Failed to delete conversation.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

/** About 1.5 MB of photo once base64-encoded. */
const MAX_ASSISTANT_IMAGE_CHARS = 2_000_000;

const messageInputSchema = z.object({
  conversationId: z.string().uuid().optional(),
  prompt: z.string().trim().max(2000),
  locale: z.string().max(10).optional(),
  contextPostId: z.string().uuid().optional(),
  /** A photo as a data URL; the client shrinks it to about 1280 px first. */
  image: z.string().max(MAX_ASSISTANT_IMAGE_CHARS).optional(),
}).refine((input) => input.prompt.length > 0 || input.image, { path: ["prompt"] });

/** The photo's real type, read from its bytes; null when it is not a JPEG, PNG or WebP image. */
function checkedImage(dataUrl: string): string | null {
  const match = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const bytes = Buffer.from(match[1], "base64");
  const mime = detectMediaMime(bytes);
  return mime && mime.startsWith("image/") ? `data:${mime};base64,${match[1]}` : null;
}

export type SendMessageResult =
  | {
      ok: true;
      data: {
        conversationId: string;
        conversationTitle: string;
        userMessage: ChatMessageItem;
        assistantMessage: ChatMessageItem;
      };
    }
  | { ok: false; message: string };

export async function sendAssistantMessageAction(input: unknown, locale = "en"): Promise<SendMessageResult> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = messageInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.invalid };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false, message: failureMessage(t, farmer) };

  try {
    // A community post is passed as read-only context; it is loaded only if the farmer can read it.
    const contextNote = parsed.data.contextPostId && !parsed.data.conversationId
      ? await loadPostForAssistant(farmer.id, parsed.data.contextPostId)
      : null;
    const image = parsed.data.image ? checkedImage(parsed.data.image) : undefined;
    if (image === null) return { ok: false, message: t.invalid };
    const lang = parsed.data.locale ?? locale;
    const result = await sendFarmerMessage(farmer.id, {
      conversationId: parsed.data.conversationId,
      // A photo sent without words still gets a question the model and the chat can show.
      prompt: parsed.data.prompt || (lang === "bn" ? "এই ছবিটি দেখে সমস্যা ও করণীয় বলুন।" : "What is wrong here, and what should I do?"),
      image,
      locale: parsed.data.locale ?? locale,
      contextNote,
    });
    return { ok: true, data: result };
  } catch (error) {
    logger.error("Failed to generate assistant message.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

