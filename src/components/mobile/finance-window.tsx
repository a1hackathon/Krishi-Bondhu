"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { HandCoins, Plus, Receipt, Sparkles } from "lucide-react";
import { deleteCashRecordsAction, loadCashflowAction, loadFinanceInsightAction, type FarmActionState } from "@/app/[locale]/farmer-actions";
import { AddCashDialog } from "@/components/farmer/task-and-cashflow-cards";
import { Feedback, FormDialog, SectionError, formatLongDate, formatTaka, idle, useSection } from "@/components/farmer/farmer-shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { financeRanges, inRange, type FinanceRange } from "@/lib/finance-range";
import type { FinanceInsight } from "@/server/farmer/finance-insight";
import type { CashRecord } from "@/server/farmer/records";
import { SelectableRow } from "./selectable-row";
import { isoDay } from "./task-order";
import { brandCard } from "./task-row";
import { SearchField, WindowToolbar, fabClass, matchesQuery, useListSelection } from "./window-toolbar";
import { useReadAloud } from "@/components/voice/voice";

type Kind = "cost" | "income";
type Cashflow = { costs: CashRecord[]; incomes: CashRecord[] };
type Entry = { key: string; kind: Kind; record: CashRecord };

/** All records newest first, keyed by kind so a cost and an income never collide. */
function entries({ costs, incomes }: Cashflow): Entry[] {
  return [
    ...costs.map((record) => ({ key: `cost:${record.id}`, kind: "cost" as const, record })),
    ...incomes.map((record) => ({ key: `income:${record.id}`, kind: "income" as const, record })),
  ].sort((a, b) => b.record.recordDate.localeCompare(a.record.recordDate));
}

/**
 * The Finance window, in the brand green: range chips (All, This year, This month, This week), an AI summary of the
 * chosen range's income and cost (no card when the range is empty), then that range's records, newest first.
 * The top bar (`toolbar`) holds Search; holding a record selects it and swaps Search for Select all, Edit and Delete.
 * The FAB opens Income and Cost.
 */
export function FinanceWindow({ toolbar }: { toolbar: HTMLElement | null }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadCashflowAction(), []);
  const { state, reload } = useSection<Cashflow>(loader);
  const { selected, selecting, toggle, toggleAll, clear } = useListSelection();
  const [query, setQuery] = useState<string | null>(null);
  const [range, setRange] = useState<FinanceRange>("all");
  const [version, setVersion] = useState(0); // bumped after a save or delete so the summary is regenerated
  const [dialog, setDialog] = useState<{ type: "add"; kind: Kind } | { type: "edit" } | { type: "delete" } | null>(null);
  const [result, setResult] = useState<FarmActionState>(idle);
  const [pending, startTransition] = useTransition();
  const read = useReadAloud();

  if (state.status === "loading") return <FinanceSkeleton />;
  if (state.status === "error") return <SectionError onRetry={reload} />;

  const today = isoDay(new Date());
  const all = entries({ costs: inRange(state.data.costs, range, today), incomes: inRange(state.data.incomes, range, today) });
  const searching = query !== null && query.trim() !== "";
  const visible = all.filter(({ record }) => matchesQuery(query ?? "", record.title, record.category, record.note));
  const editing = selected.size === 1 ? all.find((entry) => selected.has(entry.key)) : undefined;
  const refresh = () => { clear(); setDialog(null); setVersion((v) => v + 1); reload(); };
  const pickRange = (next: FinanceRange) => { setRange(next); clear(); };

  function deleteSelected() {
    const chosen = all.filter((entry) => selected.has(entry.key));
    const ids = (kind: Kind) => chosen.filter((entry) => entry.kind === kind).map((entry) => entry.record.id);
    startTransition(async () => {
      const outcome = await deleteCashRecordsAction({ costIds: ids("cost"), incomeIds: ids("income") }, locale);
      if (outcome.ok) refresh();
      else { setDialog(null); setResult(outcome); }
    });
  }

  return (
    <div className="space-y-7">
      <WindowToolbar
        toolbar={toolbar}
        selecting={selecting}
        selectedCount={selected.size}
        selectedLabel={t("recordsSelected", { count: selected.size })}
        editLabel={t("editRecord")}
        canEdit={Boolean(editing)}
        onSearch={() => setQuery("")}
        onSelectAll={() => toggleAll(visible.map((entry) => entry.key))}
        onEdit={() => setDialog({ type: "edit" })}
        onDelete={() => setDialog({ type: "delete" })}
      />
      {query !== null && <SearchField value={query} placeholder={t("searchFinance")} onChange={setQuery} onClose={() => setQuery(null)} />}
      <Feedback result={result} />

      <div role="group" aria-label={t("financeRange")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {financeRanges.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={range === value}
            onClick={() => pickRange(value)}
            className={`h-9 shrink-0 rounded-full border px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${range === value ? "border-primary bg-primary text-primary-foreground" : "border-primary/40 text-foreground hover:bg-primary/10"}`}
          >
            {t(`range_${value}`)}
          </button>
        ))}
      </div>

      {all.length > 0 && <InsightCard range={range} today={today} version={version} />}

      {all.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{t("financeRangeEmpty")}</p>
      ) : searching && visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("noResults", { query: query.trim() })}</p>
      ) : (
        <ul data-testid="finance-list" className={`${brandCard} divide-y divide-primary/20 px-5 py-1`}>
          {visible.map(({ key, kind, record }) => (
            <SelectableRow
              key={key}
              selection={{ selecting, selected: selected.has(key), onToggle: () => toggle(key) }}
              read={read(`money-${key}`)}
              trailing={
                <span className={`shrink-0 text-lg font-semibold tabular-nums ${kind === "income" ? incomeText : costText}`}>
                  <span className="sr-only">{t(kind === "cost" ? "costKind" : "incomeKind")}: </span>
                  {kind === "income" ? "+" : "−"}{formatTaka(record.amountTaka, locale)}
                </span>
              }
            >
              <span className="block truncate text-base">{record.title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{formatLongDate(record.recordDate, locale)}</span>
            </SelectableRow>
          ))}
        </ul>
      )}

      {dialog?.type === "add" && <AddCashDialog kind={dialog.kind} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog?.type === "edit" && editing && <AddCashDialog kind={editing.kind} record={editing.record} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog?.type === "delete" && (
        <FormDialog title={t("deleteRecordsTitle", { count: selected.size })} description={t("deleteTasksBody")} onClose={() => setDialog(null)}>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>{t("cancel")}</Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={deleteSelected}>{t("deleteConfirm")}</Button>
          </div>
        </FormDialog>
      )}

      <AddFab onPick={(kind) => setDialog({ type: "add", kind })} />
    </div>
  );
}

// Same greens and reds as the Home cashflow list.
const incomeText = "text-[oklch(0.5_0.15_150)] dark:text-[oklch(0.8_0.22_148)]";
const costText = "text-[oklch(0.52_0.2_27)] dark:text-[oklch(0.74_0.17_25)]";

// The alert card's look in the app's brand green, with a regular 1px border.
export const insightStyle = {
  card: "border-[oklch(0.62_0.15_150)] bg-[oklch(0.925_0.075_150)] dark:border-[oklch(0.62_0.16_150)] dark:bg-[oklch(0.29_0.07_150)]",
  accent: "text-[oklch(0.4_0.12_150)] dark:text-[oklch(0.86_0.12_150)]",
  body: "text-[oklch(0.28_0.05_150)] dark:text-[oklch(0.96_0.01_80/0.88)]",
  button: "bg-[oklch(0.48_0.13_150)] text-white hover:bg-[oklch(0.43_0.12_150)] dark:bg-[oklch(0.76_0.15_150)] dark:text-[oklch(0.2_0.03_150)] dark:hover:bg-[oklch(0.8_0.14_150)]",
};

/** AI summary and suggestions for the chosen range; regenerated whenever the range or the records change. */
function InsightCard({ range, today, version }: { range: FinanceRange; today: string; version: number }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const [attempt, setAttempt] = useState(0);
  const request = useMemo(() => ({ range, today, version, attempt }), [range, today, version, attempt]);
  const [result, setResult] = useState<{ for: typeof request; insight: FinanceInsight | null } | null>(null);

  useEffect(() => {
    let current = true;
    loadFinanceInsightAction(request.range, request.today, locale).then((outcome) => {
      if (current) setResult({ for: request, insight: outcome.ok ? outcome.data : null });
    });
    return () => { current = false; };
  }, [request, locale]);

  if (result?.for !== request) return <InsightSkeleton />;
  const insight = result.insight;
  if (insight?.status === "empty") return null;

  return (
    <article data-testid="finance-insight" aria-live="polite" className={`rounded-2xl border p-4 shadow-sm ${insightStyle.card}`}>
      <h2 className={`flex items-center gap-2.5 text-base font-semibold leading-snug ${insightStyle.accent}`}>
        <Sparkles aria-hidden="true" className="size-6 shrink-0" />
        {t("financeInsightTitle")}
      </h2>
      {insight?.status === "ready" ? (
        <p className={`mt-2 whitespace-pre-wrap text-sm leading-6 ${insightStyle.body}`}>{insight.text}</p>
      ) : (
        <>
          <p className={`mt-2 text-sm leading-6 ${insightStyle.body}`}>{t("financeInsightUnavailable")}</p>
          <Button type="button" size="sm" className={`mt-3 ${insightStyle.button}`} onClick={() => setAttempt((n) => n + 1)}>{t("tryAgain")}</Button>
        </>
      )}
    </article>
  );
}

function InsightSkeleton() {
  const nav = useTranslations("mobileNav");
  return (
    <div role="status" aria-busy="true" className="rounded-2xl border border-foreground/10 p-4">
      <span className="sr-only">{nav("loading")}</span>
      <div className="flex items-center gap-2.5"><Skeleton className="size-6 rounded-full" /><Skeleton className="h-5 w-40" /></div>
      <Skeleton className="mt-3 h-3.5 w-full" />
      <Skeleton className="mt-2 h-3.5 w-full" />
      <Skeleton className="mt-2 h-3.5 w-4/5" />
      <Skeleton className="mt-2 h-3.5 w-3/5" />
    </div>
  );
}

/** Add FAB that unfolds into two small labelled actions, Income and Cost, above it. */
function AddFab({ onPick }: { onPick: (kind: Kind) => void }) {
  const t = useTranslations("farmer");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const actions = [
    { kind: "income" as const, label: t("fabIncome"), icon: HandCoins, tone: "bg-success text-success-foreground" },
    { kind: "cost" as const, label: t("fabCost"), icon: Receipt, tone: "bg-destructive text-destructive-foreground" },
  ];
  return (
    <>
      {open && <button type="button" aria-hidden="true" tabIndex={-1} className="fixed inset-0 z-30 cursor-default bg-black/25 animate-in fade-in-0" onClick={() => setOpen(false)} />}
      {open && (
        <ul id="finance-add-actions" className="fixed bottom-[calc(9.5rem+env(safe-area-inset-bottom))] right-6 lg:bottom-28 lg:right-10 z-30 flex flex-col items-end gap-3">
          {actions.map(({ kind, label, icon: Icon, tone }, index) => (
            <li key={kind} className="animate-in fade-in-0 slide-in-from-bottom-2" style={{ animationDelay: `${(actions.length - 1 - index) * 40}ms`, animationFillMode: "backwards" }}>
              <button type="button" onClick={() => { setOpen(false); onPick(kind); }} className="group flex items-center gap-3 outline-none">
                <span className="rounded-full bg-card px-3 py-1.5 text-sm font-semibold text-foreground shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring">{label}</span>
                <span aria-hidden="true" className={`grid size-10 place-items-center rounded-xl shadow-md transition-transform group-active:scale-95 ${tone}`}>
                  <Icon className="size-5" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        aria-label={t("addRecord")}
        aria-expanded={open}
        aria-controls="finance-add-actions"
        className={fabClass}
        onClick={() => setOpen((value) => !value)}
      >
        <Plus aria-hidden="true" className={`size-6 transition-transform duration-200 ${open ? "rotate-45" : ""}`} />
      </button>
    </>
  );
}

/** Loading placeholder shaped like the Finance window: chips, summary card and list. */
function FinanceSkeleton() {
  const nav = useTranslations("mobileNav");
  return (
    <div role="status" aria-busy="true" className="space-y-7">
      <span className="sr-only">{nav("loading")}</span>
      <div className="flex gap-2">{[16, 20, 20, 22].map((w, i) => <Skeleton key={i} className="h-9 rounded-full" style={{ width: `${w * 4}px` }} />)}</div>
      <InsightSkeleton />
      <div className={`${brandCard} space-y-5 px-5 py-4`}>
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center justify-between gap-4"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-5 w-20" /></div>
        ))}
      </div>
    </div>
  );
}
