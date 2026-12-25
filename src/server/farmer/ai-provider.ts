import "server-only";

import { z } from "zod";
import type { FarmerShadowCopy } from "./shadow-copy";
import { AI_WINDOWS, type AiAction } from "./ai-types";

export type AiResponse = {
  content: string;
  options?: string[];
  action?: AiAction;
};

type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export type MessageHistory = Array<{
  role: "user" | "assistant" | "system";
  content: string | ContentPart[];
}>;

const SYSTEM_PROMPT = `You are Krishi Bondhu (কৃষি বন্ধু), an expert agricultural AI assistant in Bangladesh.
Your mission is to help Bangladeshi farmers with practical, science-based, and actionable farming advice.
Follow these guidelines:
1. Provide accurate advice tailored to Bangladeshi agro-ecological conditions, crops (rice, potato, wheat, jute, mustard, vegetables), and seasons (Rabi, Kharif-1, Kharif-2).
2. Maintain an empathetic, practical, and clear tone. Avoid over-complicated jargon.
3. Respond in the same language as the farmer's prompt (Bangla if prompt is in Bengali, English if in English).
4. If an inquiry is broad or needs specification (e.g. "Way of cultivating", "crop disease", "what to plant"), provide a helpful summary AND ask a clarifying question with 3-5 concrete options.
5. When offering options, append them on a separate line at the very end in this exact format:
OPTIONS: ["Option 1", "Option 2", "Option 3"]
6. You have read-only access to the farmer's farm profile. You cannot save anything yourself, but you can open the app's forms already filled in, for the farmer to check and confirm.
7. When the farmer asks to add, record, write, post or open something in the app, put exactly one line at the very end:
ACTION: {"type": "...", ...}
Types and fields:
- {"type":"addTask","title":"short task name","dueDate":"YYYY-MM-DD"}
- {"type":"addCost","title":"what was bought or paid","amount":500,"category":"Seed, Fertilizer, Labour, Pesticide, Irrigation, Transport or Other","date":"YYYY-MM-DD","note":""}
- {"type":"addIncome","title":"what was sold","amount":1200,"date":"YYYY-MM-DD","note":""}
- {"type":"addCrop","cropName":"crop","variety":"","startDate":"YYYY-MM-DD","totalDays":120}
- {"type":"newPost","body":"the community post text, written for the farmer"}
- {"type":"open","window":"one of: ${AI_WINDOWS.join(", ")}"} (tasks = Tasks, finance = Krishi Khata money records, cropTracker = crop progress, land = farm land, allAlerts = alerts, appointments = Krishi Doctor appointments, consult = find a Krishi Doctor, suggestions = tips, community = posts and messages, you = Me, saved = saved items)
Fill only what the farmer said or what is certain; leave other fields out. Take dates from the date list given below ("next week" means the same day next week). Write titles, categories and text in the farmer's language. Amounts are numbers in taka.
With an ACTION, reply in one short sentence that the form is open to check and confirm (or that the window is open). Never say it is saved, and do not add OPTIONS.`;

/** Today and the dates farmers name most, in Bangladesh, so the model never has to count days itself. */
export function todayLine(now = new Date()): string {
  const iso = (days: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(now.getTime() + days * 86_400_000));
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "long" }).format(now);
  return `Today: ${weekday}, ${iso(0)}. Tomorrow: ${iso(1)}. Same day next week: ${iso(7)}. In two weeks: ${iso(14)}. A month from now: ${iso(30)}.`;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);
const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional().catch(undefined);
const amount = z.coerce.number().int().positive().max(100_000_000).optional().catch(undefined);

/** The model's ACTION, checked: it is model output, so anything malformed is dropped. */
const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("addTask"), title: text(120), dueDate: isoDate }),
  z.object({ type: z.literal("addCost"), title: text(120), amount, category: optionalText(60), date: isoDate, note: optionalText(300) }),
  z.object({ type: z.literal("addIncome"), title: text(120), amount, date: isoDate, note: optionalText(300) }),
  z.object({ type: z.literal("addCrop"), cropName: text(80), variety: optionalText(60), startDate: isoDate, totalDays: z.coerce.number().int().min(1).max(365).optional().catch(undefined) }),
  z.object({ type: z.literal("newPost"), body: text(500) }),
  z.object({ type: z.literal("open"), window: z.enum(AI_WINDOWS) }),
]);

/** Takes the ACTION line out of the reply; returns the action only when it is valid. */
export function takeAction(rawText: string): { text: string; action?: AiAction } {
  const match = rawText.match(/^[ \t]*ACTION:\s*(\{.*\})[ \t]*$/m);
  if (!match) return { text: rawText };
  const rest = rawText.replace(match[0], "").trim();
  try {
    const parsed = actionSchema.safeParse(JSON.parse(match[1]));
    return parsed.success ? { text: rest, action: parsed.data } : { text: rest };
  } catch {
    return { text: rest };
  }
}

function buildShadowCopyContext(shadow: FarmerShadowCopy): string {
  const locStr = shadow.location
    ? `${shadow.location.upazila ?? ""}, ${shadow.location.district ?? ""}, ${shadow.location.division ?? ""}`
    : "Not specified";
  const cropsStr = shadow.activeCrops.length > 0
    ? shadow.activeCrops.map((c) => {
        const status = c.daysPassed >= c.totalDays ? "harvested" : `Day ${c.daysPassed}/${c.totalDays}, Stage: ${c.stage}`;
        return `${c.cropName}${c.variety ? ` [${c.variety}]` : ""} on ${c.plot ?? "unspecified plot"}, started ${c.startDate} (${status})`;
      }).join("; ")
    : "None registered";
  const plotsStr = shadow.plots.length > 0
    ? shadow.plots.map((p) => `${p.label}: ${p.amount} ${p.unit}`).join("; ")
    : "None";

  return `[FARMER PROFILE CONTEXT]
Farmer Name: ${shadow.farmerName}
Location: ${locStr}
Season: ${shadow.currentSeason}
Total Cultivated Land: ${shadow.totalLandDecimals} decimals
Plots: ${plotsStr}
Crop plans (newest first, past seasons included): ${cropsStr}
Pending Tasks: ${shadow.tasksSummary.pending}
Cashflow: Total Cost ৳${shadow.cashflowSummary.totalCost}, Total Income ৳${shadow.cashflowSummary.totalIncome}, Net Profit ৳${shadow.cashflowSummary.netProfit}`;
}

export function parseAssistantOutput(fullText: string): AiResponse {
  const { text: rawText, action } = takeAction(fullText);
  const optionsMatch = rawText.match(/OPTIONS:\s*(\[[\s\S]*?\])/i);
  let options: string[] | undefined;
  let cleanContent = rawText;

  if (optionsMatch) {
    try {
      const parsed = JSON.parse(optionsMatch[1]);
      if (Array.isArray(parsed) && parsed.length > 0) {
        options = parsed.map((item) => String(item).trim()).filter(Boolean);
      }
      cleanContent = rawText.replace(/OPTIONS:\s*\[[\s\S]*?\]/i, "").trim();
    } catch {
      // If JSON parse fails, attempt comma-split
      const inner = optionsMatch[1].replace(/^\[|\]$/g, "");
      const items = inner.split(",").map((s) => s.replace(/['"]/g, "").trim()).filter(Boolean);
      if (items.length > 0) options = items;
      cleanContent = rawText.replace(/OPTIONS:\s*\[[\s\S]*?\]/i, "").trim();
    }
  }

  return {
    content: cleanContent,
    options: action ? undefined : options,
    action,
  };
}

export async function generateAiReply(params: {
  prompt: string;
  conversationContext: string;
  shadowCopy: FarmerShadowCopy;
  recentMessages?: Array<{ role: "user" | "assistant"; content: string }>;
  locale?: string;
  /** A photo the farmer attached to this message, as a data URL. Sent with this turn only. */
  image?: string;
}): Promise<AiResponse> {
  const apiKey = process.env.AI_API_KEY?.trim();
  const isBangla = params.locale === "bn" || /[\u0980-\u09FF]/.test(params.prompt);

  // No key configured (local dev, unit tests): use the offline engine.
  if (!apiKey) {
    if (params.image) return busyReply(isBangla);
    return getFallbackAgriculturalReply(params.prompt, params.shadowCopy, isBangla);
  }

  const messages: MessageHistory = [
    { role: "system", content: `${SYSTEM_PROMPT}\n\n${todayLine()}\n\n${buildShadowCopyContext(params.shadowCopy)}\n\n[CONVERSATION CONTEXT SO FAR]\n${params.conversationContext || "New conversation started."}` },
  ];
  for (const msg of params.recentMessages?.slice(-4) ?? []) {
    messages.push({ role: msg.role, content: msg.content });
  }
  messages.push({
    role: "user",
    content: params.image
      ? [{ type: "text", text: `${params.prompt}\n\n(The farmer attached a photo. Describe what you see that matters for farming, name the likely problem if any, and give practical steps.)` }, { type: "image_url", image_url: { url: params.image } }]
      : params.prompt,
  });

  // Reading a photo takes the model longer.
  const text = await completeChat(apiKey, messages, 800, params.image ? 30_000 : 12_000);
  if (text !== null) return parseAssistantOutput(text);

  // The provider is configured but unavailable: say so honestly instead of
  // answering an unrelated canned topic.
  return busyReply(isBangla);
}

const MAX_RETRY_WAIT_MS = 15_000;

/**
 * One chat completion from the configured provider, retried once after a short rate limit.
 * Returns the answer text without reasoning tags, or null when the provider is unavailable.
 */
export async function completeChat(apiKey: string, messages: MessageHistory, maxTokens: number, timeoutMs = 12_000): Promise<string | null> {
  let result = await callProvider(apiKey, messages, maxTokens, timeoutMs);
  // Rate limited: wait once if the provider says the budget frees up soon.
  if (result.kind === "rateLimited" && result.retryAfterMs <= MAX_RETRY_WAIT_MS) {
    const waitMs = result.retryAfterMs;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    result = await callProvider(apiKey, messages, maxTokens, timeoutMs);
  }
  return result.kind === "ok" ? result.text : null;
}

type ProviderResult =
  | { kind: "ok"; text: string }
  | { kind: "rateLimited"; retryAfterMs: number }
  | { kind: "failed" };

async function callProvider(apiKey: string, messages: MessageHistory, maxTokens: number, timeoutMs: number): Promise<ProviderResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "qwen/qwen3.8-27b",
        messages,
        temperature: 0.6,
        max_tokens: maxTokens,
      }),
      signal: controller.signal,
    });

    if (response.status === 429) {
      const seconds = Number(response.headers.get("retry-after"));
      return { kind: "rateLimited", retryAfterMs: Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 5000 };
    }
    if (response.ok) {
      const json = await response.json();
      const rawContent = json?.choices?.[0]?.message?.content;
      if (typeof rawContent === "string" && rawContent.trim().length > 0) {
        const text = stripThinking(rawContent);
        if (text) return { kind: "ok", text };
      }
    }
    return { kind: "failed" };
  } catch {
    return { kind: "failed" };
  } finally {
    clearTimeout(timeoutId);
  }
}

/** Reasoning models may emit <think>…</think>; farmers should only see the answer. */
function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export function busyReply(isBangla: boolean): AiResponse {
  return {
    content: isBangla
      ? "দুঃখিত, এই মুহূর্তে অনেকে একসাথে প্রশ্ন করছেন, তাই কৃষি বন্ধু এআই উত্তর দিতে পারছে না। অনুগ্রহ করে এক মিনিট পর আবার প্রশ্নটি পাঠান।"
      : "Sorry, Krishi Bondhu AI is busy right now and could not answer. Please send your question again in a minute.",
  };
}

export function getFallbackAgriculturalReply(
  prompt: string,
  shadow: FarmerShadowCopy,
  isBangla: boolean
): AiResponse {
  const lower = prompt.toLowerCase();
  const locName = shadow.location?.upazila ?? shadow.location?.district ?? (isBangla ? "আপনার এলাকা" : "your area");

  // 1. Crop disease & pest control (check first to avoid general "crop" keyword collision)
  if (lower.includes("disease") || lower.includes("pest") || lower.includes("insect") || lower.includes("blight") || lower.includes("রোগ") || lower.includes("পোকা") || lower.includes("বালাই") || lower.includes("ক্ষতি")) {
    if (isBangla) {
      return {
        content: `ফসলের রোগবালাই দমনে প্রাথমিক লক্ষণ শনাক্ত করা সবচেয়ে জরুরি। শীতকালে সাধারণ সমস্যাগুলোর মধ্যে আলুর লেট ব্লাইট (নাবি ধসা), সরিষার জাবপোকা এবং ধানের মাজরা পোকা ও ব্লাস্ট অন্যতম।\n\nজৈব বালাইনাশক ও সমন্বিত বালাই ব্যবস্থাপনা (IPM) মেনে চললে খরচ কম হয় এবং ফসল সুরক্ষিত থাকে।\n\nআপনার ফসলে কোন ধরনের সমস্যা দেখা যাচ্ছে?`,
        options: ["আলুর নাবি ধসা (Late Blight)", "সরিষার জাবপোকা দমন", "ধানের মাজরা পোকা", "পাতায় দাগ রোগ", "জৈব বালাইনাশক প্রস্তুতি"],
      };
    }
    return {
      content: `Early identification of crop diseases and pests is critical. In this season, common issues include Late Blight in potato, Aphids in mustard, and Stem Borers or Blast in rice.\n\nAdopting Integrated Pest Management (IPM) and timely spray schedules prevents heavy losses.\n\nWhich specific pest or disease symptom are you observing?`,
      options: ["Potato Late Blight", "Mustard Aphid Control", "Rice Stem Borer", "Leaf Spot / Fungal Disease", "Organic Pest Control"],
    };
  }

  // 2. Crop cultivation & planting
  if (lower.includes("cultivat") || lower.includes("plant") || lower.includes("crop") || lower.includes("চাষ") || lower.includes("ফসল") || lower.includes("রোপণ")) {
    if (isBangla) {
      return {
        content: `বর্তমানে রবি মৌসুমে ${locName}-তে গম, আলু, সরিষা, বোরো বীজতলা এবং শীতকালীন সবজি (ফুলকপি, বাঁধাকপি, টমেটো) চাষের জন্য সবচেয়ে উপযোগী সময়।\n\nসঠিক ফলন নিশ্চিত করতে জমি ভালো করে ৪-৫ বার চাষ ও মই দিয়ে ঝুরঝুরে করুন এবং সুষম সার প্রয়োগ করুন।\n\nআপনি কোন নির্দিষ্ট ফসল সম্পর্কে বিস্তারিত চাষ পদ্ধতি জানতে চান?`,
        options: ["বোরো ধান চাষ", "আলু চাষ পদ্ধতি", "সরিষা চাষ", "শীতকালীন সবজি", "গম চাষ পদ্ধতি"],
      };
    }
    return {
      content: `In the current Rabi season in ${locName}, it is the ideal time to cultivate Boro rice seedbeds, potatoes, mustard, wheat, and winter vegetables (cauliflower, cabbage, tomatoes).\n\nTo maximize yield, prepare soil with 4–5 deep ploughings, level well, and apply balanced organic compost and NPK.\n\nWhich specific crop cultivation guide would you like to explore?`,
      options: ["Boro Rice Cultivation", "Potato Farming Guide", "Mustard Cultivation", "Winter Vegetables", "Wheat Farming"],
    };
  }

  // 3. Farming guide & soil / fertilizer
  if (lower.includes("guide") || lower.includes("soil") || lower.includes("fertiliz") || lower.includes("সার") || lower.includes("মাটি") || lower.includes("পদ্ধতি") || lower.includes("নিয়ম")) {
    if (isBangla) {
      return {
        content: `উন্নত চাষাবাদের মূল চাবিকাঠি হলো সুষম সার ও সঠিক সেচ ব্যবস্থাপনা।\n\n১. শেষ চাষের সময় ইউরিয়া ছাড়া অন্য সব অজৈব সার (টিএসপি, এমওপি, জিপসাম, দস্তা) ও ট্রাইকোডার্মা মিশ্রিত জৈব সার প্রয়োগ করুন।\n২. ইউরিয়া সার কিস্তিতে উপরিপ্রয়োগ করুন।\n৩. মাটি আর্দ্র রাখতে সেচ দেওয়ার পর জো অবস্থায় নিড়ানি দিন।\n\nকোন বিষয়ে বিস্তারিত নির্দেশিকা জানতে চান?`,
        options: ["সুষম সার প্রয়োগ মাত্রা", "জৈব সার ও কম্পোস্ট তৈরি", "আধুনিক সেচ ব্যবস্থাপনা", "মাটি পরীক্ষা পদ্ধতি"],
      };
    }
    return {
      content: `The foundation of productive farming is balanced fertilization and timely irrigation.\n\n1. Apply all phosphorus (TSP), potassium (MoP), gypsum, and organic compost during final land preparation.\n2. Apply nitrogen (urea) in split top-dressings at critical growth stages.\n3. Weed timely when soil reaches optimal moisture.\n\nWhich guide would you like to review?`,
      options: ["Balanced Fertilizer Dosage", "Organic Compost Guide", "Efficient Irrigation Tips", "Soil Testing Guide"],
    };
  }

  // 4. Weather alert & planning
  if (lower.includes("weather") || lower.includes("rain") || lower.includes("fog") || lower.includes("আবহাওয়া") || lower.includes("বৃষ্টি") || lower.includes("কুয়াশা") || lower.includes("সেচ")) {
    if (isBangla) {
      return {
        content: `শীতকালীন আবহাওয়ায় ঘন কুয়াশা ও শৈত্যপ্রবাহ ফসলের ক্ষতি করতে পারে।\n\n১. ঘন কুয়াশায় বোরো বীজতলা স্বচ্ছ পলিথিন দিয়ে ঢেকে রাখুন এবং সকালে জমা শিশির নাড়িয়ে দিন।\n২. আলুর জমিতে লেট ব্লাইট প্রতিরোধে আগাম সতর্কতামূলক ছত্রাকনাশক স্প্রে করুন।\n৩. সেচ দেওয়ার সময় খেয়াল রাখুন যাতে জমিতে অতিরিক্ত পানি জমে না থাকে।\n\nআপনার কি নির্দিষ্ট কোনো আবহাওয়া সংক্রান্ত পরামর্শ দরকার?`,
        options: ["কুয়াশায় বীজতলা সুরক্ষা", "শৈত্যপ্রবাহে আলু রক্ষা", "পরিমিত সেচ সূচি", "বৃষ্টির পর নিষ্কাশন ব্যবস্থা"],
      };
    }
    return {
      content: `Winter weather conditions like dense fog and cold waves require preventive care for your crops.\n\n1. Cover Boro rice seedbeds with transparent polythene during cold nights and shake off dew in the morning.\n2. Apply preventive fungicidal spray on potatoes if dense fog persists for more than 2 days.\n3. Ensure proper drainage channels in your plots.\n\nWhat specific weather advisory do you need?`,
      options: ["Seedbed Fog Protection", "Potato Cold Protection", "Irrigation Timing", "Field Drainage Steps"],
    };
  }

  // 5. Finance & cost reduction
  if (lower.includes("finance") || lower.includes("cost") || lower.includes("profit") || lower.includes("টাকা") || lower.includes("খরচ") || lower.includes("লাভ") || lower.includes("বাজেট")) {
    const profitStr = shadow.cashflowSummary.netProfit >= 0
      ? (isBangla ? `৳${shadow.cashflowSummary.netProfit} লাভ` : `৳${shadow.cashflowSummary.netProfit} profit`)
      : (isBangla ? `৳${Math.abs(shadow.cashflowSummary.netProfit)} ঘাটতি` : `৳${Math.abs(shadow.cashflowSummary.netProfit)} deficit`);
    if (isBangla) {
      return {
        content: `আপনার বর্তমান রেকর্ড অনুযায়ী মোট ব্যয় ৳${shadow.cashflowSummary.totalCost} এবং মোট আয় ৳${shadow.cashflowSummary.totalIncome} (${profitStr})।\n\nকৃষি খরচ কমানোর সেরা উপায়সমূহ:\n১. গুটি ইউরিয়া বা এলসিসি (LCC) ব্যবহার করে ২০-৩০% ইউরিয়া সাশ্রয়।\n২. সমবায় ভিত্তিতে কৃষি যন্ত্রপাতি বা ডিজেল পাম্প শেয়ারিং।\n৩. রাসায়নিক বালাইনাশকের বদলে সেক্স ফেরোমন ট্র্যাপ ও হলুদ ফাঁদ ব্যবহার।\n\nকোন বিষয়ে বিস্তারিত দেখতে চান?`,
        options: ["সার খরচ সাশ্রয়ের উপায়", "বালাইনাশক খরচ কমানো", "লাভজনক আন্তঃফসল চাষ", "বাজারজাতকরণ ও বিক্রয়"],
      };
    }
    return {
      content: `Based on your records, total cost is ৳${shadow.cashflowSummary.totalCost} and income is ৳${shadow.cashflowSummary.totalIncome} (${profitStr}).\n\nTop strategies to cut farm expenses:\n1. Use Urea Deep Placement (Guti Urea) or Leaf Color Chart to save 20–30% fertilizer cost.\n2. Adopt pheromone traps and biopesticides instead of expensive chemicals.\n3. Intercropping to double profit from the same plot.\n\nWhich strategy would you like to explore?`,
      options: ["Fertilizer Cost Saving", "Pest Control Savings", "Profitable Intercropping", "Crop Marketing & Sales"],
    };
  }

  // Default general response
  if (isBangla) {
    return {
      content: `স্বাগতম! আমি কৃষি বন্ধু এআই সহকারী। ${shadow.farmerName ? shadow.farmerName + ", " : ""}আপনার চাষাবাদ, রোগবালাই দমন, সার প্রয়োগ এবং ফসল ব্যবস্থাপনা সংক্রান্ত যেকোনো প্রশ্ন আমাকে করতে পারেন।\n\nনিচের যেকোনো অপশন বেছে নিতে পারেন অথবা আপনার প্রশ্ন লিখে পাঠাতে পারেন:`,
      options: ["এই মৌসুমে কী চাষ করব?", "ফসলের রোগবালাই প্রতিকার", "সুষম সার প্রয়োগ নির্দেশিকা", "খরচ কমিয়ে লাভ বৃদ্ধির উপায়"],
    };
  }

  return {
    content: `Welcome! I am your Krishi Bondhu AI assistant. ${shadow.farmerName ? shadow.farmerName + ", " : ""}feel free to ask any question regarding crop cultivation, pest management, fertilizers, and farm planning.\n\nYou can pick any option below or type your custom question:`,
    options: ["What crops to plant now?", "Identify crop disease", "Fertilizer dosage guide", "How to minimize farm costs"],
  };
}
