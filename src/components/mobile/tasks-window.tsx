"use client";

import { useCallback, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { CheckCheck, Pencil, Trash2 } from "lucide-react";
import { deleteTasksAction, loadTasksAction, setTaskCompletedAction, type FarmActionState } from "@/app/[locale]/farmer-actions";
import { AddTaskDialog } from "@/components/farmer/task-and-cashflow-cards";
import { Feedback, FormDialog, SectionError, formatNumber, idle, useSection } from "@/components/farmer/farmer-shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { FarmTaskItem } from "@/server/farmer/records";
import { groupTasks } from "./task-order";
import { TaskRow, taskCard } from "./task-row";

const toolbarButton = "grid size-11 shrink-0 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted active:bg-muted disabled:opacity-40";

/**
 * The Tasks window: Time remaining, Timed out but unfinished, Others, Completed.
 * Holding a task selects it; Select all, Edit and Delete then appear in the top bar (`toolbar`).
 */
export function TasksWindow({ toolbar }: { toolbar: HTMLElement | null }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadTasksAction(), []);
  const { state, reload } = useSection<FarmTaskItem[]>(loader);
  const [done, setDone] = useState<ReadonlyMap<string, string>>(new Map());
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [result, setResult] = useState<FarmActionState>(idle);
  const [dialog, setDialog] = useState<"add" | "edit" | "delete" | null>(null);
  const [pending, startTransition] = useTransition();

  if (state.status === "loading") return <TasksSkeleton />;
  if (state.status === "error") return <SectionError onRetry={reload} />;

  const now = new Date();
  // Tasks marked done here move to Completed at once, without a reload.
  const tasks = state.data.map((task) => (done.has(task.id) ? { ...task, isCompleted: true, completedAt: done.get(task.id)! } : task));
  const groups = groupTasks(tasks, now);
  const selecting = selected.size > 0;
  const editing = selected.size === 1 ? tasks.find((task) => selected.has(task.id)) : undefined;

  const refresh = () => { setSelected(new Set()); setDone(new Map()); setDialog(null); reload(); };
  const toggle = (id: string) => setSelected((ids) => {
    const next = new Set(ids);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  function markDone(task: FarmTaskItem) {
    setMarkingId(task.id);
    setResult(idle);
    startTransition(async () => {
      const outcome = await setTaskCompletedAction(task.id, true, locale);
      setMarkingId(null);
      if (outcome.ok) setDone((map) => new Map(map).set(task.id, new Date().toISOString()));
      else setResult(outcome);
    });
  }

  function deleteSelected() {
    startTransition(async () => {
      const outcome = await deleteTasksAction([...selected], locale);
      if (outcome.ok) refresh();
      else { setDialog(null); setResult(outcome); }
    });
  }

  const sections = [
    { id: "time-remaining", title: t("sectionTimeRemaining"), items: groups.timeRemaining, canMark: true },
    { id: "timed-out", title: t("sectionTimedOut"), items: groups.timedOut, canMark: true },
    { id: "others", title: t("sectionOthers"), items: groups.others, canMark: true },
    { id: "completed", title: t("sectionCompleted"), items: groups.completed, canMark: false },
  ];

  return (
    <div className="space-y-7">
      {toolbar && selecting && createPortal(
        <>
          <span role="status" className="sr-only">{t("selectedCount", { count: selected.size })}</span>
          <button type="button" aria-label={t("selectAll")} className={toolbarButton} onClick={() => setSelected(new Set(tasks.map((task) => task.id)))}>
            <CheckCheck aria-hidden="true" className="size-[1.35rem]" />
          </button>
          <button type="button" aria-label={t("editTask")} disabled={!editing} className={toolbarButton} onClick={() => setDialog("edit")}>
            <Pencil aria-hidden="true" className="size-[1.2rem]" />
          </button>
          <button type="button" aria-label={t("deleteSelected")} className={`${toolbarButton} text-destructive`} onClick={() => setDialog("delete")}>
            <Trash2 aria-hidden="true" className="size-[1.3rem]" />
          </button>
        </>,
        toolbar,
      )}
      <Feedback result={result} />

      {sections.map((section) => (
        <section key={section.id} aria-labelledby={`tasks-${section.id}`} data-testid={`tasks-${section.id}`}>
          <div className="mb-3 flex items-center gap-2">
            <h2 id={`tasks-${section.id}`} className="text-base font-semibold">{section.title}</h2>
            <span className="grid h-6 min-w-6 place-items-center rounded-full bg-task px-1.5 text-xs font-semibold tabular-nums text-card">{formatNumber(section.items.length, locale)}</span>
          </div>
          {section.items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">{t("sectionEmpty")}</p>
          ) : (
            <ul className={`${taskCard} divide-y divide-task/20 px-5 py-1`}>
              {section.items.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  now={now}
                  marking={markingId !== null || pending}
                  onMarkDone={section.canMark ? () => markDone(task) : undefined}
                  selection={{ selecting, selected: selected.has(task.id), onToggle: () => toggle(task.id) }}
                />
              ))}
            </ul>
          )}
        </section>
      ))}

      {dialog === "edit" && editing && <AddTaskDialog task={editing} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog === "delete" && (
        <FormDialog title={t("deleteTasksTitle", { count: selected.size })} description={t("deleteTasksBody")} onClose={() => setDialog(null)}>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>{t("cancel")}</Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={deleteSelected}>{t("deleteConfirm")}</Button>
          </div>
        </FormDialog>
      )}
    </div>
  );
}

/** Loading placeholder shaped like the Tasks window's sections. */
function TasksSkeleton() {
  const nav = useTranslations("mobileNav");
  return (
    <div role="status" aria-busy="true" className="space-y-7">
      <span className="sr-only">{nav("loading")}</span>
      {[3, 2, 1].map((rows, index) => (
        <div key={index}>
          <Skeleton className="mb-3 h-6 w-36" />
          <div className={`${taskCard} space-y-4 px-5 py-4`}>
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-3 w-2/5" /></div>
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
