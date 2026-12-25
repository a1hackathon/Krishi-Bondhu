"use client";

import { useCallback, useEffect, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import type { FarmActionState, SectionResult } from "@/app/[locale]/farmer-actions";

export const idle: FarmActionState = { ok: false, message: "" };
export const inputClass = "h-11 w-full rounded-xl border border-input bg-field px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10";
// Native date fields have an intrinsic width (iOS Safari, Android Chrome) that can push them past a phone dialog.
export const dateInputClass = `${inputClass} min-w-0 appearance-none text-left [&::-webkit-date-and-time-value]:text-left`;

export function todayIso() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function formatNumber(value: number, locale: string) {
  return new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-US", { maximumFractionDigits: 2 }).format(value);
}

export function formatTaka(value: number, locale: string) {
  return `৳ ${formatNumber(value, locale)}`;
}

export function formatDate(iso: string, locale: string) {
  return new Date(`${iso}T00:00:00.000Z`).toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

/** Calendar date to show under a list item, e.g. "12 September 2025" / "১২ সেপ্টেম্বর ২০২৫". A plain YYYY-MM-DD
 * is read as that day; a timestamp is shown in Bangladesh time. `withYear: false` gives "12 September". */
export function formatLongDate(iso: string, locale: string, withYear = true) {
  const dateOnly = iso.length === 10;
  const format = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { timeZone: dateOnly ? "UTC" : "Asia/Dhaka", day: "numeric", month: "long", year: "numeric" });
  const parts = format.formatToParts(new Date(dateOnly ? `${iso}T00:00:00.000Z` : iso));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return withYear ? `${part("day")} ${part("month")} ${part("year")}` : `${part("day")} ${part("month")}`;
}

/** Loads one dashboard section; a failure stays inside that card and offers Retry. */
export function useSection<T>(loader: () => Promise<SectionResult<T>>) {
  type State = { status: "loading" } | { status: "error" } | { status: "ready"; data: T };
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    loader()
      .then((result) => { if (active) setState(result.ok ? { status: "ready", data: result.data } : { status: "error" }); })
      .catch(() => { if (active) setState({ status: "error" }); });
    return () => { active = false; };
  }, [loader, attempt]);
  // Called from event handlers only: marks the card loading and asks the effect to fetch again.
  const reload = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);
  return { state, reload };
}

export function SectionError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("farmer");
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive-soft px-4 py-3 text-sm text-destructive">
      <span>{t("sectionError")}</span>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>{t("retry")}</Button>
    </div>
  );
}

export function Loading() {
  const t = useTranslations("farmer");
  return <p aria-live="polite" className="animate-pulse text-sm text-muted-foreground">{t("loading")}</p>;
}

export function Feedback({ result }: { result: FarmActionState }) {
  if (!result.message) return null;
  return <p role="status" className={`rounded-xl px-4 py-3 text-sm ${result.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"}`}>{result.message}</p>;
}

export function FormDialog({ title, description, onClose, children }: { title: string; description?: string; onClose: () => void; children: ReactNode }) {
  const t = useTranslations("farmer");
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[min(90vh,52rem)] w-[min(94vw,36rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-lg font-semibold">{title}</DialogPrimitive.Title>
              {description && <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">{description}</DialogPrimitive.Description>}
            </div>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label={t("close")}><X aria-hidden="true" /></Button>
            </DialogPrimitive.Close>
          </div>
          <div className="overflow-y-auto p-5 sm:p-6">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Runs a save action with the submitted form data; reports the result and calls onSaved on success. */
export function useSave(save: (data: FormData) => Promise<FarmActionState>, onSaved: () => void) {
  const [result, setResult] = useState<FarmActionState>(idle);
  const [pending, startTransition] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      const outcome = await save(data);
      setResult(outcome);
      if (outcome.ok) onSaved();
    });
  }
  return { result, pending, submit };
}
