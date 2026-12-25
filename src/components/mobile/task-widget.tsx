"use client";

import { useCallback, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { loadTasksAction, setTaskCompletedAction, type FarmActionState } from "@/app/[locale]/farmer-actions";
import { AddTaskDialog } from "@/components/farmer/task-and-cashflow-cards";
import { Feedback, SectionError, formatNumber, idle, useSection } from "@/components/farmer/farmer-shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { FarmTaskItem } from "@/server/farmer/records";
import { isoDay, remainingTasks, weekTasks } from "./task-order";
import { TaskRow, taskCard, taskSecondary } from "./task-row";
import { useReadAloud } from "@/components/voice/voice";

const HOME_LIMIT = 3;

/** Mobile Home tasks: this week's progress, then the three tasks with the least time left. */
export function TaskWidget({ onSeeAll }: { onSeeAll: () => void }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadTasksAction(isoDay(new Date())), []);
  const { state, reload } = useSection<FarmTaskItem[]>(loader);
  const [doneIds, setDoneIds] = useState<ReadonlySet<string>>(new Set());
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [result, setResult] = useState<FarmActionState>(idle);
  const [adding, setAdding] = useState(false);
  const [, startMark] = useTransition();
  const read = useReadAloud();

  if (state.status === "loading") return <TaskWidgetSkeleton />;
  if (state.status === "error") return <SectionError onRetry={reload} />;

  const now = new Date();
  const tasks = state.data.map((task) => (doneIds.has(task.id) ? { ...task, isCompleted: true, completedAt: now.toISOString() } : task));
  const counted = weekTasks(tasks, now);
  const weekDone = counted.filter((task) => task.isCompleted).length;
  const ratio = counted.length === 0 ? 0 : weekDone / counted.length;
  const percent = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-US", { style: "percent" }).format(ratio);
  const left = remainingTasks(tasks);

  function markDone(task: FarmTaskItem) {
    setMarkingId(task.id);
    setResult(idle);
    startMark(async () => {
      const outcome = await setTaskCompletedAction(task.id, true, locale);
      setMarkingId(null);
      if (outcome.ok) setDoneIds((ids) => new Set(ids).add(task.id));
      else setResult(outcome);
    });
  }

  const dialog = adding && <AddTaskDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); setDoneIds(new Set()); reload(); }} />;

  // Nothing left to do: only a short note and an Add Task button, centred.
  if (left.length === 0) {
    return (
      <section data-testid="mobile-tasks" aria-labelledby="mobile-tasks-heading" {...read("home-tasks")} className={`${taskCard} flex flex-col items-center gap-4 px-5 py-10 text-center`}>
        <h2 id="mobile-tasks-heading" className="text-lg font-semibold text-task">{t("noTaskAdded")}</h2>
        <Feedback result={result} />
        <Button type="button" variant="secondary" className={taskSecondary} onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          {t("addTaskCta")}
        </Button>
        {dialog}
      </section>
    );
  }

  return (
    <section data-testid="mobile-tasks" aria-labelledby="mobile-tasks-heading" {...read("home-tasks")} className={`${taskCard} p-5`}>
      <div className="flex items-center gap-4">
        <h2 id="mobile-tasks-heading" className="min-w-0 flex-1 text-task">
          <span className="block text-base font-medium">{t("weekDoneLead")}</span>
          <span className="block text-4xl font-bold tabular-nums leading-tight">{formatNumber(weekDone, locale)}/{formatNumber(counted.length, locale)}</span>
          <span className="block text-base font-medium">{t("weekDoneTail")}</span>
        </h2>
        <ProgressRing ratio={ratio} label={percent} description={t("weekProgress", { percent })} />
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">{t("leftToDo")}</h3>
          <Button type="button" variant="secondary" size="sm" className={taskSecondary} onClick={onSeeAll}>{t("seeAllTasks")}</Button>
        </div>
        <Feedback result={result} />
        <ul className="mt-2 divide-y divide-task/20">
          {left.slice(0, HOME_LIMIT).map((task) => (
            <TaskRow key={task.id} task={task} now={now} marking={markingId !== null} onMarkDone={() => markDone(task)} />
          ))}
        </ul>
        <Button type="button" variant="secondary" className={`mt-3 w-full ${taskSecondary}`} onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          {t("newTask")}
        </Button>
      </div>
      {dialog}
    </section>
  );
}

/** Circular progress with the percentage in its centre. */
function ProgressRing({ ratio, label, description }: { ratio: number; label: string; description: string }) {
  const r = 34;
  const circumference = 2 * Math.PI * r;
  return (
    <div role="img" aria-label={description} className="relative grid size-24 shrink-0 place-items-center">
      <svg viewBox="0 0 80 80" aria-hidden="true" className="absolute inset-0 size-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" className="stroke-task/20" />
        <circle
          cx="40" cy="40" r={r} fill="none" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - ratio)}
          className="stroke-task transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
        />
      </svg>
      <span aria-hidden="true" className="text-lg font-bold tabular-nums text-task">{label}</span>
    </div>
  );
}

/** Loading placeholder shaped like the task widget. */
function TaskWidgetSkeleton() {
  const nav = useTranslations("mobileNav");
  return (
    <div role="status" aria-busy="true" className={`${taskCard} p-5`}>
      <span className="sr-only">{nav("loading")}</span>
      <div className="flex items-center gap-4">
        <div className="flex-1 space-y-2"><Skeleton className="h-4 w-36" /><Skeleton className="h-9 w-20" /><Skeleton className="h-4 w-28" /></div>
        <Skeleton className="size-24 rounded-full" />
      </div>
      <div className="mt-6 space-y-4">
        <Skeleton className="h-5 w-24" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-3 w-2/5" /></div>
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        ))}
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
    </div>
  );
}
