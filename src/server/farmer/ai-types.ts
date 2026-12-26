export type PreSuggestedPrompt = {
  topicId: string;
  en: string;
  bn: string;
};

export const PRE_SUGGESTED_PROMPTS: ReadonlyArray<PreSuggestedPrompt> = [
  {
    topicId: "cultivate",
    en: "What crops are best to cultivate in this season?",
    bn: "এই মৌসুমে কোন ফসল চাষ করা সবচেয়ে লাভজনক?",
  },
  {
    topicId: "disease",
    en: "How do I identify and prevent common crop diseases?",
    bn: "ফসলের ক্ষতিকর রোগবালাই শনাক্ত ও প্রতিকার কীভাবে করব?",
  },
  {
    topicId: "guide",
    en: "What are the essential steps for soil and fertilizer preparation?",
    bn: "মাটি পরীক্ষা ও সুষম সার প্রয়োগের সঠিক নিয়ম কী?",
  },
  {
    topicId: "weather",
    en: "How should I plan my farming activities with the current weather?",
    bn: "বর্তমান আবহাওয়ায় সেচ ও রোপণ কীভাবে পরিকল্পনা করব?",
  },
  {
    topicId: "finance",
    en: "How can I minimize farming costs and maximize net profit?",
    bn: "কীভাবে চাষের খরচ কমিয়ে নিট মুনাফা বাড়ানো যায়?",
  },
];

export type SuggestionItem = {
  id: string;
  cadence: "DAILY" | "WEEKLY" | "MONTHLY";
  title: string;
  description: string | null;
  isActionable: boolean;
  suggestedTaskTitle: string | null;
  suggestedTaskDueDays: number | null;
  createdAt: string;
  expiresAt: string;
  saved: boolean;
  /** Set for a video suggestion: the video plays under the description. */
  videoUrl: string | null;
  /** Set for a seasonal crop guide: details shown under the description. */
  guide?: { startsInDays: number; fertilizer: string; steps: string; where: string } | null;
};

export type ConversationSummary = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
};

export type ChatMessageItem = {
  id: string;
  role: "user" | "assistant";
  content: string;
  options?: string[];
  /** A form or window Krishi AI opened for this reply; shown in this session only, not stored. */
  action?: AiAction;
  createdAt: string;
};

/** Windows Krishi AI can open for the farmer. */
export const AI_WINDOWS = ["home", "suggestions", "community", "consult", "you", "allAlerts", "tasks", "finance", "cropTracker", "land", "appointments", "saved", "friends", "accountInfo"] as const;
export type AiWindow = (typeof AI_WINDOWS)[number];

/** A form Krishi AI fills in for the farmer to check and confirm, or a window to open. Nothing is saved without the farmer. */
export type AiAction =
  | { type: "addTask"; title: string; dueDate?: string }
  | { type: "addCost"; title: string; amount?: number; category?: string; date?: string; note?: string }
  | { type: "addIncome"; title: string; amount?: number; date?: string; note?: string }
  | { type: "addCrop"; cropName: string; variety?: string; startDate?: string; totalDays?: number }
  | { type: "newPost"; body: string }
  | { type: "open"; window: AiWindow };

export type ConversationDetail = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessageItem[];
};
