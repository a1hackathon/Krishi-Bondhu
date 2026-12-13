"use client";

import { useRef, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FarmTaskItem } from "@/server/farmer/records";
import { daysUntil, largestUnit, untilMidnight } from "./task-order";

// Buttons take the task widget's indigo (see the alert card for the same rule): outline = indigo border and text,
// secondary = an indigo tint a little more saturated than the card.
export const taskOutline = "border-task bg-transparent text-task hover:bg-task/10 hover:text-task dark:border-task dark:bg-transparent dark:hover:bg-task/15";
export const taskSecondary = "bg-[oklch(0.86_0.1_275)] text-[oklch(0.33_0.15_270)] hover:bg-[oklch(0.82_0.12_275)] dark:bg-[oklch(0.33_0.09_274)] dark:text-task dark:hover:bg-[oklch(0.37_0.1_274)]";
// The Tasks window uses the app brand green instead (same rules: outline = green border and text).
export const brandOutline = "border-primary bg-transparent text-primary hover:bg-primary/10 hover:text-primary dark:border-primary dark:bg-transparent dark:hover:bg-primary/15";
export const brandCard = "rounded-3xl bg-[oklch(0.935_0.06_150)] dark:bg-[oklch(0.215_0.035_150)] shadow-[0_10px_28px_-12px_oklch(0.4_0.12_150/0.45)] dark:shadow-[0_10px_28px_-12px_oklch(0_0_0/0.7)]";
export const taskCard = "rounded-3xl bg-[oklch(0.935_0.06_275)] dark:bg-[oklch(0.215_0.03_275)] shadow-[0_10px_28px_-12px_oklch(0.4_0.14_270/0.45)] dark:shadow-[0_10px_28px_-12px_oklch(0_0_0/0.7)]";

/** "3 days remaining" / "আর ৩ দিন বাকি"; a task due today counts hours, then minutes, to midnight. */
export function useDueText() {
  const t = useTranslations("farmer");
  return (dueDate: string, now: Date) => {
    const days = daysUntil(dueDate, now);
    const { count, unit } = days === 0 ? untilMidnight(now) : largestUnit(Math.abs(days));
    return t(days >= 0 ? "timeLeft" : "timeOverdue", { count, unit: t(unit) });
  };
}

const HOLD_MS = 500;

type Selection = { selecting: boolean; selected: boolean; onToggle: () => void };

/** Colours for a row: the Home widget's indigo, or the brand green in the Tasks window. */
const tones = {
  task: { outline: taskOutline, selected: "bg-task/15", check: "border-task bg-task text-card", unchecked: "border-task/50", ring: "focus-visible:ring-task" },
  brand: { outline: brandOutline, selected: "bg-primary/15", check: "border-primary bg-primary text-primary-foreground", unchecked: "border-primary/50", ring: "focus-visible:ring-primary" },
};

/**
 * One task: bold title with its deadline under it (an undated title sits centred), and an optional Mark as done.
 * With `selection`, holding the row selects it; while anything is selected, a tap toggles it.
 * Keyboard users press Enter or Space on the row to toggle.
 */
export function TaskRow({ task, now, onMarkDone, marking, selection, tone = "task" }: { task: FarmTaskItem; now: Date; onMarkDone?: () => void; marking?: boolean; selection?: Selection; tone?: keyof typeof tones }) {
  const colors = tones[tone];
  const t = useTranslations("farmer");
  const dueText = useDueText();
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const held = useRef(false);

  const cancelHold = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  const onPointerDown = (event: PointerEvent) => {
    if (!selection || event.button !== 0) return;
    held.current = false;
    start.current = { x: event.clientX, y: event.clientY };
    timer.current = window.setTimeout(() => {
      held.current = true;
      timer.current = null;
      if (!selection.selected) selection.onToggle();
    }, HOLD_MS);
  };
  const onPointerMove = (event: PointerEvent) => {
    // Scrolling is not a hold.
    if (start.current && Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 10) cancelHold();
  };

  const body = (
    <>
      <p className="font-bold leading-snug text-foreground">{task.title}</p>
      {task.dueDate && !task.isCompleted && <p className="mt-0.5 text-sm text-muted-foreground">{dueText(task.dueDate, now)}</p>}
    </>
  );

  return (
    <li className={`-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors ${selection?.selected ? colors.selected : ""}`}>
      {selection?.selecting && (
        <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${selection.selected ? colors.check : colors.unchecked}`}>
          {selection.selected && <Check className="size-4" strokeWidth={3} />}
        </span>
      )}
      {selection ? (
        <button
          type="button"
          aria-pressed={selection.selected}
          className={`min-w-0 flex-1 select-none rounded-md text-left outline-none [-webkit-touch-callout:none] focus-visible:ring-2 ${colors.ring}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onPointerCancel={cancelHold}
          onContextMenu={(event) => event.preventDefault()}
          onClick={(event) => {
            if (held.current) { held.current = false; return; }
            // A pointer tap toggles only while selecting; Enter or Space (detail 0) always toggles.
            if (selection.selecting || event.detail === 0) selection.onToggle();
          }}
        >
          {body}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{body}</div>
      )}
      {onMarkDone && (
        <Button type="button" variant="outline" size="sm" className={colors.outline} disabled={marking} onClick={onMarkDone}>
          {t("markDone")}
        </Button>
      )}
    </li>
  );
}
