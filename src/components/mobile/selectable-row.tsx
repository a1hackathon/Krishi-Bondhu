"use client";

import type { ReadAloudProps } from "@/components/voice/voice";
import { useRef, type PointerEvent, type ReactNode } from "react";
import { Check } from "lucide-react";

const HOLD_MS = 500;

export type Selection = { selecting: boolean; selected: boolean; onToggle: () => void };

/** Selection colours: the Home widget's indigo, or the brand green used by the Tasks and Finance windows. */
export const rowTones = {
  task: { selected: "bg-task/15", check: "border-task bg-task text-card", unchecked: "border-task/50", ring: "focus-visible:ring-task" },
  brand: { selected: "bg-primary/15", check: "border-primary bg-primary text-primary-foreground", unchecked: "border-primary/50", ring: "focus-visible:ring-primary" },
};

/**
 * A list row whose body can be selected: holding it selects it; while anything is selected, a tap toggles it.
 * Keyboard users press Enter or Space on the row to toggle. `trailing` sits outside the selectable body.
 */
export function SelectableRow({ selection, tone = "brand", trailing, as: Row = "li", read, children }: {
  selection?: Selection;
  /** Double tap to hear the row (from useReadAloud); off while selecting. */
  read?: ReadAloudProps;
  /** "div" when the row sits inside a list item of its own (a row with content under it). */
  as?: "li" | "div";
  tone?: keyof typeof rowTones;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  const colors = rowTones[tone];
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

  return (
    <Row data-selectable-row {...(selection?.selecting ? {} : read)} className={`-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors ${selection?.selected ? colors.selected : ""}`}>
      {selection?.selecting && (
        <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${selection.selected ? colors.check : colors.unchecked}`}>
          {selection.selected && <Check className="size-4" strokeWidth={3} />}
        </span>
      )}
      {selection ? (
        <button
          type="button"
          aria-pressed={selection.selected}
          data-read-through=""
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
          {children}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{children}</div>
      )}
      {trailing}
    </Row>
  );
}
