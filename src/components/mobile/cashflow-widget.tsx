"use client";

import { useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowDown, ArrowUp } from "lucide-react";
import { loadCashflowAction } from "@/app/[locale]/farmer-actions";
import { SectionError, formatNumber, formatTaka, useSection } from "@/components/farmer/farmer-shared";
import { Skeleton } from "@/components/ui/skeleton";
import type { CashRecord } from "@/server/farmer/records";
import { pastMonthSummary } from "./cashflow-summary";

type Cashflow = { costs: CashRecord[]; incomes: CashRecord[]; totals: { cost: number; income: number; profit: number } };

// Cyan card, shaded like the tasks card: a light tint by day, a barely-there dark shade at night.
const cashCard = "rounded-3xl bg-[oklch(0.935_0.06_210)] dark:bg-[oklch(0.215_0.03_215)] shadow-[0_10px_28px_-12px_oklch(0.42_0.1_220/0.45)] dark:shadow-[0_10px_28px_-12px_oklch(0_0_0/0.7)]";
const profitText = "text-[oklch(0.5_0.15_150)] dark:text-[oklch(0.8_0.17_150)]";
const lossText = "text-[oklch(0.52_0.2_27)] dark:text-[oklch(0.74_0.17_25)]";

/** Mobile Home cashflow: all-time totals, last month's net result, and last month's largest incomes. */
export function CashflowWidget() {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadCashflowAction(), []);
  const { state, reload } = useSection<Cashflow>(loader);

  if (state.status === "loading") return <CashflowWidgetSkeleton />;
  if (state.status === "error") return <SectionError onRetry={reload} />;

  const { totals, costs, incomes } = state.data;
  const month = pastMonthSummary(costs, incomes, new Date());
  const profit = month.net >= 0;
  const Arrow = profit ? ArrowUp : ArrowDown;

  return (
    <section data-testid="mobile-cashflow" aria-label={t("cashflow")} className={`${cashCard} p-5`}>
      <div className="flex items-start justify-between gap-4">
        <dl className="shrink-0">
          <dt className="text-sm font-medium text-cash">{t("incomeTotal")}</dt>
          <dd className="whitespace-nowrap text-2xl font-bold tabular-nums">{formatTaka(totals.income, locale)}</dd>
          <dt className="mt-4 text-sm font-medium text-cash">{t("costTotal")}</dt>
          <dd className="whitespace-nowrap text-2xl font-bold tabular-nums">{formatTaka(totals.cost, locale)}</dd>
        </dl>

        <div className="flex min-w-0 flex-col items-end text-right">
          {month.percent === null ? (
            <p className="text-sm font-medium text-muted-foreground">{t("netNoCost")}</p>
          ) : (
            <>
              <p
                role="img"
                aria-label={t("netPercentLabel", { kind: profit ? "profit" : "loss", percent: formatNumber(month.percent, locale) })}
                className={`flex items-center gap-1 ${profit ? profitText : lossText}`}
              >
                <span aria-hidden="true" className="flex items-baseline">
                  <span className="text-5xl font-bold leading-none tabular-nums">{formatNumber(month.percent, locale)}</span>
                  <span className="ml-0.5 text-xl font-semibold">%</span>
                </span>
                <Arrow aria-hidden="true" strokeWidth={2.75} className="size-7" />
              </p>
              <p className="mt-2 text-sm font-medium text-cash">{t("netPastMonth", { kind: profit ? "profit" : "loss" })}</p>
            </>
          )}
        </div>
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
    </section>
  );
}

/** Loading placeholder shaped like the cashflow widget. */
function CashflowWidgetSkeleton() {
  const nav = useTranslations("mobileNav");
  return (
    <div role="status" aria-busy="true" className={`${cashCard} p-5`}>
      <span className="sr-only">{nav("loading")}</span>
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-7 w-32" /><Skeleton className="mt-4 h-4 w-24" /><Skeleton className="h-7 w-28" /></div>
        <div className="flex flex-col items-end space-y-2"><Skeleton className="h-12 w-28" /><Skeleton className="h-4 w-32" /></div>
      </div>
      <div className="mt-6 space-y-3">
        <Skeleton className="h-5 w-44" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center justify-between gap-3"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-5 w-20" /></div>
        ))}
      </div>
    </div>
  );
}
