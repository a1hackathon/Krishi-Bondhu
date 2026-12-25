import type { FarmTaskItem } from "@/server/farmer/records";

const DAY = 86_400_000;

export type TimeUnit = "unitYear" | "unitMonth" | "unitWeek" | "unitDay" | "unitHour" | "unitMinute";

/** Local calendar date as YYYY-MM-DD, comparable with task due dates. */
export function isoDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** This week runs Saturday to Friday, as the Bangla calendar week does. */
export function thisWeek(now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 1) % 7));
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return { start: isoDay(start), end: isoDay(end) };
}

/**
 * Tasks counted in the Home widget's "done this week" ratio: those due this week, plus older ones whose deadline
 * passed unfinished. An overdue one finished this week stays counted, so marking it done raises the ratio.
 */
export function weekTasks(tasks: FarmTaskItem[], now: Date) {
  const week = thisWeek(now);
  return tasks.filter((task) => {
    if (!task.dueDate || task.dueDate > week.end) return false;
    if (task.dueDate >= week.start) return true;
    return !task.isCompleted || (task.completedAt !== null && isoDay(new Date(task.completedAt)) >= week.start);
  });
}

/** Whole days from today to a due date (negative when overdue), counted on calendar dates. */
export function daysUntil(dueDate: string, now: Date) {
  const [y, m, d] = dueDate.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY);
}

/** The largest whole unit that fits: years, then months, weeks, days. */
export function largestUnit(days: number): { count: number; unit: TimeUnit } {
  if (days >= 365) return { count: Math.floor(days / 365), unit: "unitYear" };
  if (days >= 30) return { count: Math.floor(days / 30), unit: "unitMonth" };
  if (days >= 7) return { count: Math.floor(days / 7), unit: "unitWeek" };
  return { count: days, unit: "unitDay" };
}

/** Time left today, as whole hours, or minutes in the last hour. */
export function untilMidnight(now: Date): { count: number; unit: TimeUnit } {
  const minutes = Math.max(1, Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()) / 60_000));
  return minutes >= 60 ? { count: Math.floor(minutes / 60), unit: "unitHour" } : { count: minutes, unit: "unitMinute" };
}

const byDueDate = (a: FarmTaskItem, b: FarmTaskItem) => a.dueDate!.localeCompare(b.dueDate!) || b.createdAt.localeCompare(a.createdAt);
const newestFirst = (a: FarmTaskItem, b: FarmTaskItem) => b.createdAt.localeCompare(a.createdAt);

/**
 * Unfinished tasks, least time left first (overdue ones lead, having the least),
 * then tasks without a due date, most recently added first.
 */
export function remainingTasks(tasks: FarmTaskItem[]): FarmTaskItem[] {
  const open = tasks.filter((task) => !task.isCompleted);
  return [...open.filter((task) => task.dueDate).sort(byDueDate), ...open.filter((task) => !task.dueDate).sort(newestFirst)];
}

/** The Tasks window's four sections, each in its own order. */
export function groupTasks(tasks: FarmTaskItem[], now: Date) {
  const today = isoDay(now);
  const open = tasks.filter((task) => !task.isCompleted);
  return {
    // Due today or later: least time left first.
    timeRemaining: open.filter((task) => task.dueDate && task.dueDate >= today).sort(byDueDate),
    // Past due and unfinished: the oldest deadline first.
    timedOut: open.filter((task) => task.dueDate && task.dueDate < today).sort(byDueDate),
    // No due date: most recently added first.
    others: open.filter((task) => !task.dueDate).sort(newestFirst),
    // Most recently finished first.
    completed: tasks.filter((task) => task.isCompleted).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")),
  };
}
