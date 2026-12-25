"use client";

import { useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import { loadCashflowAction } from "@/app/[locale]/farmer-actions";
import { SectionError, formatNumber, formatTaka, useSection } from "@/components/farmer/farmer-shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { CashRecord } from "@/server/farmer/records";
import { pastMonthSummary } from "./cashflow-summary";
import { useReadAloud } from "@/components/voice/voice";

type Cashflow = { costs: CashRecord[]; incomes: CashRecord[]; totals: { cost: number; income: number; profit: number } };

// Cyan card, shaded like the tasks card: a light tint by day, a barely-there dark shade at night.
// The light tint leans blue so the green profit figure stands apart from it.
const cashCard = "rounded-3xl bg-[oklch(0.935_0.05_226)] dark:bg-[oklch(0.25_0.035_215)] shadow-[0_10px_28px_-12px_oklch(0.42_0.1_220/0.45)] dark:shadow-[0_10px_28px_-12px_oklch(0_0_0/0.7)]";
const profitText = "text-[oklch(0.5_0.15_150)] dark:text-[oklch(0.8_0.22_148)]";
const lossText = "text-[oklch(0.52_0.2_27)] dark:text-[oklch(0.74_0.17_25)]";
// Secondary button in the widget's cyan: a slightly more saturated tint of the card.
const cashSecondary = "bg-[oklch(0.86_0.09_222)] text-[oklch(0.36_0.09_225)] hover:bg-[oklch(0.82_0.11_222)] dark:bg-[oklch(0.33_0.07_218)] dark:text-cash dark:hover:bg-[oklch(0.37_0.08_218)]";

/** Mobile Home cashflow: all-time totals, last month's net result, and last month's largest incomes. */
export function CashflowWidget({ onSeeMore }: { onSeeMore: () => void }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadCashflowAction(), []);
  const { state, reload } = useSection<Cashflow>(loader);
  const read = useReadAloud();

  if (state.status === "loading") return <CashflowWidgetSkeleton />;
  if (state.status === "error") return <SectionError onRetry={reload} />;

  const { totals, costs, incomes } = state.data;
  const month = pastMonthSummary(costs, incomes, new Date());
  const profit = month.net >= 0;

  return (
    <section data-testid="mobile-cashflow" aria-label={t("cashflow")} {...read("home-cashflow")} className={`${cashCard} p-5`}>
      <div className="flex items-center justify-between gap-4">
        <dl className="shrink-0">
          <dt className="text-sm font-medium text-cash">{t("incomeTotal")}</dt>
          <dd className="whitespace-nowrap text-2xl font-bold tabular-nums">{formatTaka(totals.income, locale)}</dd>
          <dt className="mt-4 text-sm font-medium text-cash">{t("costTotal")}</dt>
          <dd className="whitespace-nowrap text-2xl font-bold tabular-nums">{formatTaka(totals.cost, locale)}</dd>
        </dl>

        {month.percent === null ? (
          <p className="min-w-0 text-right text-sm font-medium text-muted-foreground">{t("netNoCost")}</p>
        ) : (
          // The caption is as wide as the figure (w-0 min-w-full) and wraps, right-aligned, past that.
          <div className="inline-flex shrink-0 flex-col">
            <p
              role="img"
              aria-label={t("netPercentLabel", { kind: profit ? "profit" : "loss", percent: formatNumber(month.percent, locale) })}
              className={`flex items-stretch ${profit ? profitText : lossText}`}
            >
              <span aria-hidden="true" className="flex items-baseline">
                <span className="text-5xl font-bold leading-none tabular-nums">{formatNumber(month.percent, locale)}</span>
                <span className="text-[0.7rem] font-bold leading-none">%</span>
              </span>
              {/* Arrow beside the %, 75% of the figure's digit height, centred on the digits. */}
              <span aria-hidden="true" className="relative ml-1 w-[0.66rem]">
                <TrendArrow up={profit} className="absolute left-1/2 top-[47%] h-[1.65rem] w-[0.66rem] -translate-x-1/2 -translate-y-1/2" />
              </span>
            </p>
            <p className="mt-0.5 w-0 min-w-full text-right text-sm font-medium text-cash">{t("netPastMonth", { kind: profit ? "profit" : "loss" })}</p>
          </div>
        )}
      </div>

      <h3 className="mt-6 text-lg font-bold">{t("topIncomesPastMonth")}</h3>
      {month.topIncomes.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{t("noIncomePastMonth")}</p>
      ) : (
        <ul className="mt-2 divide-y divide-cash/20">
          {month.topIncomes.map((income) => (
            <li key={income.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0 truncate text-base">{income.title}</span>
              <span className={`shrink-0 text-lg font-semibold tabular-nums ${profitText}`}>{formatTaka(income.amountTaka, locale)}</span>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" variant="secondary" className={`mt-4 w-full ${cashSecondary}`} onClick={onSeeMore}>{t("seeMore")}</Button>
    </section>
  );
}

/** A long-tailed arrow with a small filled head, pointing up for profit and down for loss. */
function TrendArrow({ up, className }: { up: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 12 30" fill="currentColor" className={`${className} ${up ? "" : "rotate-180"}`}>
      <rect x="4.6" y="7" width="2.8" height="23" rx="1.4" />
      <path d="M6 0 11.5 9H.5Z" />
    </svg>
  );
}

/** Loading placeholder shaped like the cashflow widget. */
function CashflowWidgetSkeleton() {
  const nav = useTranslations("mobileNav");
  return (
    <div role="status" aria-busy="true" className={`${cashCard} p-5`}>
      <span className="sr-only">{nav("loading")}</span>
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-7 w-32" /><Skeleton className="mt-4 h-4 w-24" /><Skeleton className="h-7 w-28" /></div>
        <div className="flex flex-col items-end space-y-2"><Skeleton className="h-12 w-28" /><Skeleton className="h-4 w-32" /></div>
      </div>
      <div className="mt-6 space-y-3">
        <Skeleton className="h-5 w-44" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center justify-between gap-3"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-5 w-20" /></div>
        ))}
      </div>
      <Skeleton className="mt-4 h-9 w-full rounded-md" />
    </div>
  );
}
