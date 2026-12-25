"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatLongDate } from "@/components/farmer/farmer-shared";
import { Button } from "@/components/ui/button";
import type { FarmTaskItem } from "@/server/farmer/records";
import { SelectableRow, type Selection } from "./selectable-row";
import { daysUntil, largestUnit, untilMidnight } from "./task-order";
import { useReadAloud } from "@/components/voice/voice";

// Buttons take the task widget's indigo (see the alert card for the same rule): outline = indigo border and text,
// secondary = an indigo tint a little more saturated than the card.
export const taskOutline = "border-task bg-transparent text-task hover:bg-task/10 hover:text-task dark:border-task dark:bg-transparent dark:hover:bg-task/15";
export const taskSecondary = "bg-[oklch(0.86_0.1_275)] text-[oklch(0.33_0.15_270)] hover:bg-[oklch(0.82_0.12_275)] dark:bg-[oklch(0.33_0.09_274)] dark:text-task dark:hover:bg-[oklch(0.37_0.1_274)]";
// The Tasks window uses the app brand green instead (same rules: outline = green border and text).
export const brandOutline = "border-primary bg-transparent text-primary hover:bg-primary/10 hover:text-primary dark:border-primary dark:bg-transparent dark:hover:bg-primary/15";
export const brandCard = "rounded-3xl bg-[oklch(0.94_0.04_150)] dark:bg-[oklch(0.25_0.04_150)] shadow-[0_10px_28px_-12px_oklch(0.4_0.12_150/0.45)] dark:shadow-[0_10px_28px_-12px_oklch(0_0_0/0.7)]";
export const taskCard = "rounded-3xl bg-[oklch(0.935_0.06_275)] dark:bg-[oklch(0.25_0.035_275)] shadow-[0_10px_28px_-12px_oklch(0.4_0.14_270/0.45)] dark:shadow-[0_10px_28px_-12px_oklch(0_0_0/0.7)]";

/** "3 days remaining" / "আর ৩ দিন বাকি"; a task due today counts hours, then minutes, to midnight. */
export function useDueText() {
  const t = useTranslations("farmer");
  return (dueDate: string, now: Date) => {
    const days = daysUntil(dueDate, now);
    const { count, unit } = days === 0 ? untilMidnight(now) : largestUnit(Math.abs(days));
    return t(days >= 0 ? "timeLeft" : "timeOverdue", { count, unit: t(unit) });
  };
}

/** Mark-as-done outline per tone: the Home widget's indigo, or the brand green in the Tasks window. */
const outlines = { task: taskOutline, brand: brandOutline };

/**
 * One task: bold title with its deadline under it (an undated title sits centred), and an optional Mark as done.
 * With `selection`, the row can be held to select it (see SelectableRow).
 */
export function TaskRow({ task, now, onMarkDone, marking, selection, tone = "task", readable = false }: { task: FarmTaskItem; now: Date; onMarkDone?: () => void; marking?: boolean; selection?: Selection; tone?: keyof typeof outlines; readable?: boolean }) {
  const read = useReadAloud();
  const t = useTranslations("farmer");
  const locale = useLocale();
  const dueText = useDueText();
  return (
    <SelectableRow
      selection={selection}
      tone={tone}
      read={readable ? read(`task-${task.id}`) : undefined}
      trailing={onMarkDone && (
        <Button type="button" variant="outline" size="sm" className={outlines[tone]} disabled={marking} onClick={onMarkDone}>
          {t("markDone")}
        </Button>
      )}
    >
      <p className="font-bold leading-snug text-foreground">{task.title}</p>
      {task.dueDate && !task.isCompleted && <p className="mt-0.5 text-sm text-muted-foreground">{dueText(task.dueDate, now)}</p>}
      {task.isCompleted && task.completedAt && <p className="mt-0.5 text-sm text-muted-foreground">{t("completedOn", { date: formatLongDate(task.completedAt, locale) })}</p>}
    </SelectableRow>
  );
}
