import "server-only";

import { createHash } from "node:crypto";
import { inRange, rangeBounds, type FinanceRange } from "@/lib/finance-range";
import { logger } from "@/server/logger";
import { completeChat } from "./ai-provider";
import type { CashRecord } from "./records";
import { getFarmerShadowCopy } from "./shadow-copy";
import { getFarmerWeather } from "./weather";

/**
 * What the AI sees for a Finance summary: farm context and the chosen period's cashflow, nothing that
 * identifies the farmer (no name, phone, account id, plot labels, task titles or record notes).
 */
export type FinanceInsightContext = {
  readonly location: { readonly division?: string; readonly district?: string; readonly upazila?: string } | null;
  readonly today: string;
  readonly season: string;
  readonly weather: { readonly condition: string; readonly tempC: number; readonly minC: number | null; readonly maxC: number | null; readonly rainChancePct: number | null; readonly humidity: number } | null;
  readonly farmSizeDecimals: number;
  readonly crops: ReadonlyArray<{ readonly name: string; readonly stage: string; readonly day: number; readonly totalDays: number }>;
  /** Livestock is not recorded yet; the slot is here so the prompt already knows about it. */
  readonly livestock: ReadonlyArray<{ readonly kind: string; readonly count: number }>;
  readonly period: { readonly range: FinanceRange; readonly start: string | null; readonly end: string | null };
  readonly cashflow: {
    readonly totalIncome: number;
    readonly totalCost: number;
    readonly costByCategory: Readonly<Record<string, number>>;
    readonly incomeByCategory: Readonly<Record<string, number>>;
    readonly largestCosts: ReadonlyArray<CashEntry>;
    readonly largestIncomes: ReadonlyArray<CashEntry>;
  };
};
type CashEntry = { readonly title: string; readonly category: string | null; readonly amountTaka: number; readonly date: string };

/** Largest records sent individually per kind; the rest only count toward the category totals. */
const LARGEST = 12;

function byCategory(records: readonly CashRecord[]) {
  const totals: Record<string, number> = {};
  for (const r of records) {
    const key = r.category ?? "—";
    totals[key] = (totals[key] ?? 0) + r.amountTaka;
  }
  return totals;
}

function largest(records: readonly CashRecord[]): CashEntry[] {
  return [...records]
    .sort((a, b) => b.amountTaka - a.amountTaka)
    .slice(0, LARGEST)
    .map((r) => ({ title: r.title, category: r.category, amountTaka: r.amountTaka, date: r.recordDate }));
}

/** Pure: the anonymous context for one period. Exported for tests. */
export function buildFinanceContext(input: {
  shadow: Awaited<ReturnType<typeof getFarmerShadowCopy>>;
  weather: Awaited<ReturnType<typeof getFarmerWeather>>;
  costs: readonly CashRecord[];
  incomes: readonly CashRecord[];
  range: FinanceRange;
  today: string;
}): FinanceInsightContext {
  const { shadow, weather, costs, incomes, range, today } = input;
  const bounds = rangeBounds(range, today);
  const sum = (records: readonly CashRecord[]) => records.reduce((total, r) => total + r.amountTaka, 0);
  return {
    location: shadow.location ? { division: shadow.location.division, district: shadow.location.district, upazila: shadow.location.upazila } : null,
    today,
    season: shadow.currentSeason,
    weather: weather && {
      condition: weather.conditionText,
      tempC: weather.tempC,
      minC: weather.minTempC,
      maxC: weather.maxTempC,
      rainChancePct: weather.rainChancePct,
      humidity: weather.humidity,
    },
    farmSizeDecimals: shadow.totalLandDecimals,
    crops: shadow.activeCrops.map((c) => ({ name: c.cropName, stage: c.stage, day: c.daysPassed, totalDays: c.totalDays })),
    livestock: [],
    period: { range, start: bounds?.start ?? null, end: bounds?.end ?? null },
    cashflow: {
      totalIncome: sum(incomes),
      totalCost: sum(costs),
      costByCategory: byCategory(costs),
      incomeByCategory: byCategory(incomes),
      largestCosts: largest(costs),
      largestIncomes: largest(incomes),
    },
  };
}

function systemPrompt(isBangla: boolean) {
  return `You are Krishi Bondhu, a farm finance adviser for smallholder farmers in Bangladesh.
You get one farm's context and its income and cost for a period, as JSON. Amounts are in Bangladeshi taka.
Write a short, practical review of that period for the farmer:
- one sentence on the result (income against cost);
- then 3 or 4 concrete suggestions to raise income or cut cost, based on the actual categories, crops, livestock, season, weather and location;
- where it fits, name a better alternative (a cheaper input, a different crop or market, a better time to sell).
Rules: ${isBangla ? "write in simple Bangla (বাংলা) only" : "write in simple English"}; each suggestion on its own line starting with "• "; no headings, no markdown, no greetings; at most 120 words. Only use numbers that are in the data or are standard Bangladesh agricultural guidance. Never ask questions.`;
}

/** Recent answers, keyed by the exact context and language, so chip switching does not re-spend the rate limit. */
const cache = new Map<string, { text: string; expiresAt: number }>();
const CACHE_TTL_MS = 30 * 60_000;
const CACHE_MAX = 200;

export type FinanceInsight = { status: "empty" } | { status: "ready"; text: string } | { status: "unavailable" };

/**
 * An AI summary of the farmer's income and cost in a period, with suggestions.
 * `empty` when the period has no records (no card is shown); `unavailable` when the AI is not reachable.
 */
export async function getFinanceInsight(userId: string, cash: { costs: CashRecord[]; incomes: CashRecord[] }, range: FinanceRange, today: string, locale: string): Promise<FinanceInsight> {
  const costs = inRange(cash.costs, range, today);
  const incomes = inRange(cash.incomes, range, today);
  if (costs.length + incomes.length === 0) return { status: "empty" };

  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) return { status: "unavailable" };

  const shadow = await getFarmerShadowCopy(userId);
  const weather = await getFarmerWeather(shadow.location?.district ?? null);
  const context = buildFinanceContext({ shadow, weather, costs, incomes, range, today });
  const isBangla = locale === "bn";
  const payload = JSON.stringify(context);
  const key = createHash("sha256").update(`${locale}\n${payload}`).digest("hex");

  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return { status: "ready", text: hit.text };

  const text = await completeChat(apiKey, [
    { role: "system", content: systemPrompt(isBangla) },
    { role: "user", content: payload },
  ], 500);
  if (text === null) {
    logger.warn("Finance insight unavailable.", { range });
    return { status: "unavailable" };
  }
  const clean = text.replace(/\*\*/g, "").replace(/^#+\s*/gm, "").trim();
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, { text: clean, expiresAt: Date.now() + CACHE_TTL_MS });
  return { status: "ready", text: clean };
}
