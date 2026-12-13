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

const DAY = 86_400_000;

// Buttons take the widget's indigo (see the alert card for the same rule): outline = indigo border and text,
// secondary = an indigo tint a little more saturated than the card.
const taskOutline = "border-task bg-transparent text-task hover:bg-task/10 hover:text-task dark:border-task dark:bg-transparent dark:hover:bg-task/15";
const taskSecondary = "bg-[oklch(0.86_0.1_275)] text-[oklch(0.33_0.15_270)] hover:bg-[oklch(0.82_0.12_275)] dark:bg-[oklch(0.33_0.09_274)] dark:text-task dark:hover:bg-[oklch(0.37_0.1_274)]";

/** Local calendar date as YYYY-MM-DD, comparable with task due dates. */
function isoDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** This week runs Saturday to Friday, as the Bangla calendar week does. */
function thisWeek(now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 1) % 7));
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return { start: isoDay(start), end: isoDay(end) };
}

/** Whole days from today to a due date (negative when overdue), counted on calendar dates. */
function daysUntil(dueDate: string, now: Date) {
  const [y, m, d] = dueDate.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY);
}

/** The largest whole unit that fits: years, then months, weeks, days. */
type TimeUnit = "unitYear" | "unitMonth" | "unitWeek" | "unitDay" | "unitHour" | "unitMinute";

function largestUnit(days: number): { count: number; unit: TimeUnit } {
  if (days >= 365) return { count: Math.floor(days / 365), unit: "unitYear" };
  if (days >= 30) return { count: Math.floor(days / 30), unit: "unitMonth" };
  if (days >= 7) return { count: Math.floor(days / 7), unit: "unitWeek" };
  return { count: days, unit: "unitDay" };
}

/** Time left today, as whole hours, or minutes in the last hour. */
function untilMidnight(now: Date): { count: number; unit: TimeUnit } {
  const minutes = Math.max(1, Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()) / 60_000));
  return minutes >= 60 ? { count: Math.floor(minutes / 60), unit: "unitHour" } : { count: minutes, unit: "unitMinute" };
}

/** Mobile Home tasks: this week's progress, then every task still left to do. */
export function TaskWidget() {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadTasksAction(), []);
  const { state, reload } = useSection<FarmTaskItem[]>(loader);
  const [doneIds, setDoneIds] = useState<ReadonlySet<string>>(new Set());
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [result, setResult] = useState<FarmActionState>(idle);
  const [adding, setAdding] = useState(false);
  const [, startMark] = useTransition();

  if (state.status === "loading") return <TaskWidgetSkeleton />;
  if (state.status === "error") return <SectionError onRetry={reload} />;

  const now = new Date();
  const week = thisWeek(now);
  const tasks = state.data.map((task) => (doneIds.has(task.id) ? { ...task, isCompleted: true } : task));
  const weekTasks = tasks.filter((task) => task.dueDate && task.dueDate >= week.start && task.dueDate <= week.end);
  const weekDone = weekTasks.filter((task) => task.isCompleted).length;
  const ratio = weekTasks.length === 0 ? 0 : weekDone / weekTasks.length;
  const percent = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-US", { style: "percent" }).format(ratio);
  const left = tasks.filter((task) => !task.isCompleted);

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

  function dueText(dueDate: string | null) {
    if (!dueDate) return t("noDueDate");
    const days = daysUntil(dueDate, now);
    // Due today: count down the hours (then minutes) left until midnight.
    const { count, unit } = days === 0 ? untilMidnight(now) : largestUnit(Math.abs(days));
    return t(days >= 0 ? "timeLeft" : "timeOverdue", { count, unit: t(unit) });
  }

  return (
    <section data-testid="mobile-tasks" aria-labelledby="mobile-tasks-heading" className="rounded-3xl bg-[oklch(0.935_0.06_275)] p-5 dark:bg-[oklch(0.215_0.03_275)] shadow-sm">
      <div className="flex items-center gap-4">
        <h2 id="mobile-tasks-heading" className="min-w-0 flex-1 text-task">
          <span className="block text-base font-medium">{t("weekDoneLead")}</span>
          <span className="block text-4xl font-bold tabular-nums leading-tight">{formatNumber(weekDone, locale)}/{formatNumber(weekTasks.length, locale)}</span>
          <span className="block text-base font-medium">{t("weekDoneTail")}</span>
        </h2>
        <ProgressRing ratio={ratio} label={percent} description={t("weekProgress", { percent })} />
      </div>

      <div className="mt-6">
        <h3 className="text-lg font-bold text-foreground">{t("leftToDo")}</h3>
        <Feedback result={result} />
        {left.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("nothingLeft")}</p>
        ) : (
          <ul className="mt-2 divide-y divide-task/20">
            {left.map((task) => (
              <li key={task.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-snug text-foreground">{task.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{dueText(task.dueDate)}</p>
                </div>
                <Button type="button" variant="outline" size="sm" className={taskOutline} disabled={markingId !== null} onClick={() => markDone(task)}>
                  {t("markDone")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button type="button" variant="secondary" className={`mt-3 w-full ${taskSecondary}`} onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          {t("newTask")}
        </Button>
      </div>
      {adding && <AddTaskDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); setDoneIds(new Set()); reload(); }} />}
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
    <div role="status" aria-busy="true" className="rounded-3xl bg-[oklch(0.935_0.06_275)] p-5 dark:bg-[oklch(0.215_0.03_275)]">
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
