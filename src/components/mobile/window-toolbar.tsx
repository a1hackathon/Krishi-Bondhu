"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { CheckCheck, Pencil, Search, Trash2, X } from "lucide-react";
import { MicField } from "@/components/voice/voice";

const toolbarButton = "grid size-11 shrink-0 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted active:bg-muted disabled:opacity-40";

/** The screen's floating action button: above the bottom app bar, clear of the home indicator. */
export const fabClass = "fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 lg:bottom-8 lg:right-8 z-30 grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_6px_16px_-4px_oklch(0.3_0.08_150/0.45)] outline-none transition-transform duration-150 hover:bg-primary/90 focus-visible:ring-4 focus-visible:ring-ring/40 active:scale-95";

/**
 * Top-bar actions of a list window, portaled into the shell's `toolbar` slot beside notifications:
 * Search unless selecting; Select all, Edit (exactly one selected) and Delete while selecting.
 */
export function WindowToolbar({ toolbar, selecting, selectedCount, selectedLabel, editLabel, canEdit, onSearch, onSelectAll, onEdit, onDelete }: {
  toolbar: HTMLElement | null;
  selecting: boolean;
  selectedCount: number;
  selectedLabel: string;
  editLabel: string;
  canEdit: boolean;
  onSearch: () => void;
  onSelectAll: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("farmer");
  if (!toolbar) return null;
  return createPortal(
    selecting ? (
      <>
        <span role="status" className="sr-only">{selectedLabel}</span>
        <button type="button" aria-label={t("selectAll")} className={toolbarButton} onClick={onSelectAll}>
          <CheckCheck aria-hidden="true" className="size-[1.35rem]" />
        </button>
        <button type="button" aria-label={editLabel} disabled={!canEdit} className={toolbarButton} onClick={onEdit}>
          <Pencil aria-hidden="true" className="size-[1.2rem]" />
        </button>
        <button type="button" aria-label={t("deleteSelected")} disabled={selectedCount === 0} className={`${toolbarButton} text-destructive`} onClick={onDelete}>
          <Trash2 aria-hidden="true" className="size-[1.3rem]" />
        </button>
      </>
    ) : (
      <button type="button" aria-label={t("search")} className={toolbarButton} onClick={onSearch}>
        <Search aria-hidden="true" className="size-[1.3rem]" />
      </button>
    ),
    toolbar,
  );
}

/**
 * Hold-to-select state of a list window. Select all toggles: everything, then nothing (still selecting, so
 * the next press selects everything again). Deselecting the last row by tapping it ends selecting.
 */
export function useListSelection() {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [keep, setKeep] = useState(false);
  const toggle = (id: string) => {
    setKeep(false);
    setSelected((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const toggleAll = (ids: readonly string[]) => {
    const all = ids.length > 0 && ids.every((id) => selected.has(id));
    setSelected(new Set(all ? [] : ids));
    setKeep(all);
  };
  const clear = () => { setSelected(new Set()); setKeep(false); };
  const selecting = selected.size > 0 || keep;
  // A touch in the window's content outside every row ends selecting; the app bars and dialogs sit outside <main>.
  useEffect(() => {
    if (!selecting) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (target.closest("main") && !target.closest("[data-selectable-row]")) { setSelected(new Set()); setKeep(false); }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [selecting]);
  return { selected, selecting, toggle, toggleAll, clear };
}

/** Search box at the top of a list window; closing it clears the query. */
export function SearchField({ value, placeholder, onChange, onClose }: { value: string; placeholder: string; onChange: (value: string) => void; onClose: () => void }) {
  const t = useTranslations("farmer");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <div role="search" className="flex h-12 items-center gap-2 rounded-full border border-border bg-card pl-4 pr-1 shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
      <Search aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      <MicField className="min-w-0 flex-1"><input
        ref={input}
        type="search"
        value={value}
        aria-label={placeholder}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
        className="bg-transparent text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      /></MicField>
      <button type="button" aria-label={t("closeSearch")} onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full outline-none hover:bg-muted focus-visible:bg-muted">
        <X aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}

/** Case-insensitive match of a query against any of the given texts; an empty query matches everything. */
export function matchesQuery(query: string, ...texts: (string | null | undefined)[]) {
  const needle = query.trim().toLocaleLowerCase();
  return needle === "" || texts.some((text) => text?.toLocaleLowerCase().includes(needle));
}
