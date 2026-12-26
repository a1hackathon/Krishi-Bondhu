"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { detectMediaMime } from "@/server/community/community";
import { validWeeklyHours } from "@/server/consult/schedule";
import { isSameOriginAction } from "@/server/auth/csrf";
import { getCurrentUser } from "@/server/auth/service";
import { logger } from "@/server/logger";
import {
  bookConsultation, cancelConsultation, listExperts, listFarmerConsultations, setExpertFavorite, listOfficerThreads,
  loadOfficerSchedule, loadThread, setOfficerHours, openThread, sendThreadMessage,
  type BookingOutcome, type ConsultationItem, type ExpertCard, type OfficerSchedule, type ThreadDetail, type ThreadSummary,
} from "@/server/consult/consult";

export type ConsultActionState = { ok: boolean; message: string };
export type ConsultSectionResult<T> = { ok: true; data: T } | { ok: false };

const messages = {
  en: {
    origin: "This request could not be verified. Refresh and try again.",
    session: "Your session has ended. Sign in again.",
    farmerOnly: "Only Farmer accounts can book consultations.",
    officerOnly: "Only verified Officer accounts can open this view.",
    invalid: "Check the highlighted fields and try again.",
    photoInvalid: "Choose a JPEG, PNG or WebP photo up to 2 MB.",
    booked: "Your consultation is booked.",
    taken: "That time was just taken. Choose another slot.",
    unavailable: "That expert or time is no longer available.",
    cancelled: "Your consultation has been cancelled.",
    cancelFailed: "This consultation can no longer be cancelled.",
    sent: "Message sent.",
    chatUnavailable: "This chat could not be opened.",
    failed: "Could not save. Please try again.",
    hoursSaved: "Your available hours are saved.",
    hoursInvalid: "Each time range must end after it starts and must not overlap another on the same day.",
  },
  bn: {
    origin: "অনুরোধটি যাচাই করা যায়নি। পৃষ্ঠাটি রিফ্রেশ করে আবার চেষ্টা করুন।",
    session: "আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।",
    farmerOnly: "শুধুমাত্র কৃষক অ্যাকাউন্ট পরামর্শ বুক করতে পারবে।",
    officerOnly: "শুধুমাত্র যাচাইকৃত কর্মকর্তা অ্যাকাউন্ট এই পাতা দেখতে পারবে।",
    invalid: "চিহ্নিত ঘরগুলো দেখে আবার চেষ্টা করুন।",
    photoInvalid: "২ মেগাবাইটের মধ্যে JPEG, PNG বা WebP ছবি বেছে নিন।",
    booked: "আপনার পরামর্শ বুক হয়েছে।",
    taken: "সময়টি এইমাত্র বুক হয়ে গেছে। অন্য সময় বেছে নিন।",
    unavailable: "এই বিশেষজ্ঞ বা সময়টি আর পাওয়া যাচ্ছে না।",
    cancelled: "আপনার পরামর্শ বাদ দেওয়া হয়েছে।",
    cancelFailed: "এই পরামর্শটি আর বাদ দেওয়া যাবে না।",
    sent: "বার্তা পাঠানো হয়েছে।",
    chatUnavailable: "এই চ্যাটটি খোলা যায়নি।",
    failed: "সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।",
    hoursSaved: "আপনার সময়সূচি সংরক্ষণ হয়েছে।",
    hoursInvalid: "প্রতিটি সময়ের শেষ শুরুর পরে হতে হবে, আর একই দিনের অন্য সময়ের সঙ্গে মিলতে পারবে না।",
  },
} as const;

function copyFor(locale: string) {
  return locale === "bn" ? messages.bn : messages.en;
}

const uuidSchema = z.string().uuid();
const bookingSchema = z.object({
  officerId: uuidSchema,
  startsAt: z.string().datetime(),
  callType: z.enum(["CALL", "VISIT"]),
  reason: z.string().trim().min(10).max(300),
});
const messageSchema = z.string().trim().min(1).max(500);

async function canMutate(): Promise<boolean> {
  return isSameOriginAction(await headers());
}

/** Resolves the signed-in user with the expected role, or the reason the request was refused. */
async function currentUserWithRole(role: "FARMER" | "OFFICER" | "ANY"): Promise<{ id: string; role: string } | "session" | "role"> {
  const user = await getCurrentUser();
  if (!user) return "session";
  if (role !== "ANY" && user.role !== role) return "role";
  return { id: user.id, role: user.role };
}

function refusal(t: ReturnType<typeof copyFor>, reason: "session" | "role", officer: boolean): string {
  if (reason === "session") return t.session;
  return officer ? t.officerOnly : t.farmerOnly;
}

const bookingMessage = (t: ReturnType<typeof copyFor>, outcome: BookingOutcome): string => {
  if (outcome === "booked") return t.booked;
  if (outcome === "slot-taken") return t.taken;
  return t.unavailable;
};

export async function loadConsultAction(): Promise<ConsultSectionResult<{ experts: ExpertCard[]; consultations: ConsultationItem[] }>> {
  const farmer = await currentUserWithRole("FARMER");
  if (typeof farmer === "string") return { ok: false };
  try {
    const [experts, consultations] = await Promise.all([listExperts(farmer.id), listFarmerConsultations(farmer.id)]);
    return { ok: true, data: { experts, consultations } };
  } catch (error) {
    logger.error("Failed to load consultations.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function bookConsultationAction(input: unknown, locale: string): Promise<ConsultActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.invalid };
  const farmer = await currentUserWithRole("FARMER");
  if (typeof farmer === "string") return { ok: false, message: refusal(t, farmer, false) };
  try {
    const outcome = await bookConsultation(farmer.id, {
      officerId: parsed.data.officerId,
      startsAt: new Date(parsed.data.startsAt),
      callType: parsed.data.callType,
      reason: parsed.data.reason,
    });
    return { ok: outcome === "booked", message: bookingMessage(t, outcome) };
  } catch (error) {
    logger.error("Failed to book consultation.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

export async function cancelConsultationAction(consultationId: unknown, locale: string): Promise<ConsultActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const id = uuidSchema.safeParse(consultationId);
  if (!id.success) return { ok: false, message: t.invalid };
  const farmer = await currentUserWithRole("FARMER");
  if (typeof farmer === "string") return { ok: false, message: refusal(t, farmer, false) };
  try {
    const done = await cancelConsultation(farmer.id, id.data);
    return done ? { ok: true, message: t.cancelled } : { ok: false, message: t.cancelFailed };
  } catch (error) {
    logger.error("Failed to cancel consultation.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

export async function openThreadAction(officerId: unknown, locale: string): Promise<ConsultSectionResult<{ threadId: string }> & { message?: string }> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const id = uuidSchema.safeParse(officerId);
  if (!id.success) return { ok: false, message: t.invalid };
  const farmer = await currentUserWithRole("FARMER");
  if (typeof farmer === "string") return { ok: false, message: refusal(t, farmer, false) };
  try {
    const threadId = await openThread(farmer.id, id.data);
    return threadId ? { ok: true, data: { threadId } } : { ok: false, message: t.unavailable };
  } catch (error) {
    logger.error("Failed to open chat.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.chatUnavailable };
  }
}

/** Chat thread for a farmer or the expert in it. Other users receive null. */
export async function loadThreadAction(threadId: unknown): Promise<ConsultSectionResult<ThreadDetail | null>> {
  const id = uuidSchema.safeParse(threadId);
  if (!id.success) return { ok: false };
  const user = await currentUserWithRole("ANY");
  if (typeof user === "string") return { ok: false };
  try {
    return { ok: true, data: await loadThread(user.id, id.data) };
  } catch (error) {
    logger.error("Failed to load chat.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

/** Sends a chat message: text, a photo (FormData "image": JPEG, PNG or WebP up to 2 MB), or both. */
export async function sendThreadMessageAction(threadId: unknown, body: unknown, locale: string, photo?: FormData): Promise<ConsultActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const id = uuidSchema.safeParse(threadId);
  const file = photo?.get("image");
  const image = file instanceof File && file.size > 0 ? await checkedChatImage(file) : null;
  if (image === "bad") return { ok: false, message: t.photoInvalid };
  const text = (image ? messageSchema.or(z.literal("")) : messageSchema).safeParse(typeof body === "string" ? body.trim() : body);
  if (!id.success || !text.success) return { ok: false, message: t.invalid };
  const user = await currentUserWithRole("ANY");
  if (typeof user === "string") return { ok: false, message: refusal(t, user, false) };
  try {
    const sent = await sendThreadMessage(user.id, id.data, text.data, image);
    return sent ? { ok: true, message: t.sent } : { ok: false, message: t.chatUnavailable };
  } catch (error) {
    logger.error("Failed to send chat message.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

const MAX_CHAT_IMAGE_BYTES = 2 * 1024 * 1024;

/** The photo's real type from its first bytes (not the browser's claim), or "bad". */
async function checkedChatImage(file: File): Promise<{ mime: string; data: Buffer } | "bad"> {
  if (file.size > MAX_CHAT_IMAGE_BYTES) return "bad";
  const data = Buffer.from(await file.arrayBuffer());
  const mime = detectMediaMime(data);
  return mime && mime.startsWith("image/") ? { mime, data } : "bad";
}

const hoursSchema = z.array(z.object({ weekday: z.number().int(), startMinute: z.number().int(), endMinute: z.number().int() })).max(21)
  .refine(validWeeklyHours);

/** Saves the Krishi Doctor's weekly hours; farmers then book only inside them. */
export async function saveOfficerHoursAction(hours: unknown, locale: string): Promise<ConsultActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsed = hoursSchema.safeParse(hours);
  if (!parsed.success) return { ok: false, message: t.hoursInvalid };
  const officer = await currentUserWithRole("OFFICER");
  if (typeof officer === "string") return { ok: false, message: refusal(t, officer, true) };
  try {
    await setOfficerHours(officer.id, parsed.data);
    return { ok: true, message: t.hoursSaved };
  } catch (error) {
    logger.error("Failed to save officer hours.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

export async function loadOfficerHomeAction(): Promise<ConsultSectionResult<OfficerSchedule>> {
  const officer = await currentUserWithRole("OFFICER");
  if (typeof officer === "string") return { ok: false };
  try {
    return { ok: true, data: await loadOfficerSchedule(officer.id) };
  } catch (error) {
    logger.error("Failed to load officer schedule.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function loadOfficerThreadsAction(): Promise<ConsultSectionResult<ThreadSummary[]>> {
  const officer = await currentUserWithRole("OFFICER");
  if (typeof officer === "string") return { ok: false };
  try {
    return { ok: true, data: await listOfficerThreads(officer.id) };
  } catch (error) {
    logger.error("Failed to load officer messages.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function setExpertFavoriteAction(expertId: unknown, favorite: boolean): Promise<ConsultSectionResult<null>> {
  const id = z.string().uuid().safeParse(expertId);
  if (!id.success || typeof favorite !== "boolean" || !(await canMutate())) return { ok: false };
  const farmer = await currentUserWithRole("FARMER");
  if (typeof farmer === "string") return { ok: false };
  try {
    await setExpertFavorite(farmer.id, id.data, favorite);
    return { ok: true, data: null };
  } catch (error) {
    logger.error("Failed to update favourite expert.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}
