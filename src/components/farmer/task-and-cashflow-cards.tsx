"use client";

import { useCallback, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ListChecks, Pencil, Plus, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  createCostAction, createIncomeAction, createTaskAction, loadCashflowAction, loadTasksAction, setTaskCompletedAction, updateTaskAction,
  updateCostAction, updateIncomeAction, type FarmActionState,
} from "@/app/[locale]/farmer-actions";
import type { CashRecord, FarmTaskItem } from "@/server/farmer/records";
import {
  Feedback, FormDialog, Loading, SectionError, formatDate, formatNumber, formatTaka, idle, dateInputClass, inputClass, todayIso, useSave, useSection,
} from "./farmer-shared";
import { FeatureCard } from "@/components/feature-card";
import { MicField } from "@/components/voice/voice";

// ---------- Tasks ----------

export function TaskCard() {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadTasksAction(), []);
  const { state, reload } = useSection<FarmTaskItem[]>(loader);
  const [adding, setAdding] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toggleResult, setToggleResult] = useState<FarmActionState>(idle);
  const [, startToggle] = useTransition();

  function toggle(task: FarmTaskItem) {
    setTogglingId(task.id);
    startToggle(async () => {
      const outcome = await setTaskCompletedAction(task.id, !task.isCompleted, locale);
      setToggleResult(outcome);
      setTogglingId(null);
      if (outcome.ok) reload();
    });
  }

  const tasks = state.status === "ready" ? state.data : [];
  const done = tasks.filter((task) => task.isCompleted).length;

  return (
    <FeatureCard testId="farmer-tasks" title={t("tasks")} icon={ListChecks} tone="task" action={
      state.status === "ready" && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">{t("tasksDone", { done: formatNumber(done, locale), total: formatNumber(tasks.length, locale) })}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}><Plus aria-hidden="true" />{t("addTask")}</Button>
        </div>
      )
    }>
      {state.status === "loading" && <Loading />}
      {state.status === "error" && <SectionError onRetry={reload} />}
      {state.status === "ready" && (
        <>
          <Feedback result={toggleResult} />
          {tasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noTasks")}</p>
          ) : (
            <ul className="divide-y divide-border">
              {tasks.map((task) => (
                <li key={task.id} className="flex items-center gap-3 py-3">
                  <input
                    id={`task-${task.id}`}
                    type="checkbox"
                    className="size-5 shrink-0 accent-primary"
                    checked={task.isCompleted}
                    disabled={togglingId !== null}
                    onChange={() => toggle(task)}
                  />
                  <label htmlFor={`task-${task.id}`} className={`min-w-0 flex-1 text-sm ${task.isCompleted ? "text-muted-foreground line-through" : "font-medium"}`}>
                    <span className="block truncate">{task.title}</span>
                    {task.dueDate && <span className="block text-xs text-muted-foreground">{t("due", { date: formatDate(task.dueDate, locale) })}</span>}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {adding && <AddTaskDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </FeatureCard>
  );
}

/** Adds a task, or edits one when `task` is given (prefilled, with its own title and save label). */
/** Edits `task`, or adds a new task, prefilled from `draft` (e.g. a suggestion) when given. */
export function AddTaskDialog({ task, draft, onClose, onSaved }: {
  task?: FarmTaskItem; draft?: { title: string; dueDate: string }; onClose: () => void; onSaved: () => void;
}) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const { result, pending, submit } = useSave((data) => {
    const input = { title: String(data.get("title") ?? ""), dueDate: String(data.get("dueDate") ?? "") };
    return task ? updateTaskAction(task.id, input, locale) : createTaskAction(input, locale);
  }, onSaved);
  return (
    <FormDialog title={task ? t("editTask") : t("addTask")} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1.5 text-sm font-medium">
          <span>{t("taskTitle")}</span>
          <MicField><input name="title" required minLength={3} maxLength={120} defaultValue={task?.title ?? draft?.title} aria-describedby="task-title-help" className={inputClass} /></MicField>
          <span id="task-title-help" className="block text-xs font-normal text-muted-foreground">{t("taskTitleHelp")}</span>
        </label>
        <label className="block space-y-1.5 text-sm font-medium"><span>{t("dueDate")}</span><input name="dueDate" type="date" defaultValue={task?.dueDate ?? draft?.dueDate ?? ""} className={dateInputClass} /></label>
        <Feedback result={result} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t("formCancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("saving") : task ? t("saveChanges") : t("formAdd")}</Button></div>
      </form>
    </FormDialog>
  );
}

// ---------- Cashflow ----------

type Cashflow = { costs: CashRecord[]; incomes: CashRecord[]; totals: { cost: number; income: number; profit: number } };

export function CashflowCard() {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadCashflowAction(), []);
  const { state, reload } = useSection<Cashflow>(loader);
  const [adding, setAdding] = useState<"cost" | "income" | null>(null);
  const [details, setDetails] = useState(false);
  const [editing, setEditing] = useState<{ kind: "cost" | "income"; record: CashRecord } | null>(null);

  return (
    <FeatureCard testId="farmer-cashflow" title={t("cashflow")} icon={Wallet} tone="money" action={
      state.status === "ready" && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setAdding("cost")}><Plus aria-hidden="true" />{t("addCost")}</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setAdding("income")}><Plus aria-hidden="true" />{t("addIncome")}</Button>
        </div>
      )
    }>
      {state.status === "loading" && <Loading />}
      {state.status === "error" && <SectionError onRetry={reload} />}
      {state.status === "ready" && (
        <>
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-money-soft p-3"><dt className="text-xs text-muted-foreground">{t("totalCost")}</dt><dd className="mt-1 font-semibold text-destructive">{formatTaka(state.data.totals.cost, locale)}</dd></div>
            <div className="rounded-2xl bg-money-soft p-3"><dt className="text-xs text-muted-foreground">{t("totalIncome")}</dt><dd className="mt-1 font-semibold text-success">{formatTaka(state.data.totals.income, locale)}</dd></div>
          </dl>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-border p-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{t("netProfit")}</p>
              <p className={`mt-1 flex items-center gap-1.5 font-semibold ${state.data.totals.profit >= 0 ? "text-success" : "text-destructive"}`}>
                {state.data.totals.profit >= 0 ? <TrendingUp aria-hidden="true" className="size-4" /> : <TrendingDown aria-hidden="true" className="size-4" />}
                <span>{formatTaka(state.data.totals.profit, locale)}</span>
              </p>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setDetails(true)}>{t("seeDetails")}</Button>
          </div>
        </>
      )}
      {adding && <AddCashDialog kind={adding} onClose={() => setAdding(null)} onSaved={() => { setAdding(null); reload(); }} />}
      {editing && (
        <AddCashDialog
          kind={editing.kind}
          record={editing.record}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
      {details && state.status === "ready" && (
        <CashflowDetails
          costs={state.data.costs}
          incomes={state.data.incomes}
          onEdit={(kind, record) => { setDetails(false); setEditing({ kind, record }); }}
          onClose={() => setDetails(false)}
        />
      )}
    </FeatureCard>
  );
}

export function AddCashDialog({ kind, record, draft, onClose, onSaved }: {
  kind: "cost" | "income"; record?: CashRecord;
  /** Values to start a new record with, from Krishi AI. */
  draft?: Partial<Omit<CashRecord, "id">>;
  onClose: () => void; onSaved: () => void;
}) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const isCost = kind === "cost";
  const { result, pending, submit } = useSave((data) => {
    const base = {
      title: String(data.get("title") ?? ""),
      amountTaka: Number(data.get("amountTaka")),
      recordDate: String(data.get("recordDate") ?? ""),
      note: String(data.get("note") ?? ""),
    };
    if (isCost) {
      const input = { ...base, category: String(data.get("category") ?? "") };
      return record ? updateCostAction(record.id, input, locale) : createCostAction(input, locale);
    }
    return record ? updateIncomeAction(record.id, base, locale) : createIncomeAction(base, locale);
  }, onSaved);
  const addTitle = isCost ? t("addCost") : t("addIncome");
  const start = record ?? draft;
  return (
    <FormDialog title={record ? (isCost ? t("editCost") : t("editIncome")) : addTitle} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1.5 text-sm font-medium"><span>{t("recordTitle")}</span><MicField><input name="title" required maxLength={120} defaultValue={start?.title ?? ""} className={inputClass} /></MicField></label>
        {isCost && <label className="block space-y-1.5 text-sm font-medium"><span>{t("category")}</span><MicField><input name="category" required maxLength={60} defaultValue={start?.category ?? ""} className={inputClass} /></MicField></label>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-medium"><span>{t("amount")}</span><input name="amountTaka" type="number" min={1} max={100000000} step={1} required defaultValue={start?.amountTaka} className={inputClass} /></label>
          <label className="block space-y-1.5 text-sm font-medium"><span>{t("date")}</span><input name="recordDate" type="date" required defaultValue={start?.recordDate ?? todayIso()} className={dateInputClass} /></label>
        </div>
        <label className="block space-y-1.5 text-sm font-medium"><span>{t("note")}</span><MicField multiline><textarea name="note" maxLength={300} rows={2} defaultValue={start?.note ?? ""} className="w-full rounded-xl border border-input bg-field px-3 py-2 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" /></MicField></label>
        <Feedback result={result} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t("formCancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("saving") : record ? t("save") : t("formAdd")}</Button></div>
      </form>
    </FormDialog>
  );
}

function CashflowDetails({ costs, incomes, onEdit, onClose }: {
  costs: CashRecord[];
  incomes: CashRecord[];
  onEdit: (kind: "cost" | "income", record: CashRecord) => void;
  onClose: () => void;
}) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const rows = [
    ...costs.map((row) => ({ record: row, kind: "cost" as const })),
    ...incomes.map((row) => ({ record: row, kind: "income" as const })),
  ].sort((a, b) => (a.record.recordDate < b.record.recordDate ? 1 : a.record.recordDate > b.record.recordDate ? -1 : 0));
  return (
    <FormDialog title={t("cashflowDetails")} description={t("cashflowDetailsHelp")} onClose={onClose}>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noCashflow")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map(({ record: row, kind }) => (
            <li key={`${kind}-${row.id}`} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{row.title}</p>
                <p className="text-xs text-muted-foreground">{t(kind === "cost" ? "costKind" : "incomeKind")}{row.category ? ` · ${row.category}` : ""} · {formatDate(row.recordDate, locale)}</p>
                {row.note && <p className="mt-1 text-xs text-muted-foreground">{row.note}</p>}
              </div>
              <div className="flex shrink-0 items-start gap-2">
                <p className={`font-semibold ${kind === "cost" ? "text-destructive" : "text-success"}`}>{kind === "cost" ? "−" : "+"}{formatTaka(row.amountTaka, locale)}</p>
                <Button type="button" variant="ghost" size="icon" aria-label={t("editRecord")} onClick={() => onEdit(kind, row)}><Pencil aria-hidden="true" /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </FormDialog>
  );
}
