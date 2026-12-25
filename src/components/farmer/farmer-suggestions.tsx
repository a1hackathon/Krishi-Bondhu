"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bot, Calendar, Clock, RefreshCw, Sparkles, SquarePlus } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import {
  createTaskAction,
  loadSuggestionsAction,
  refreshSuggestionsAction,
} from "@/app/[locale]/farmer-actions";
import type { SuggestionItem } from "@/server/farmer/ai-types";
import { MicField } from "@/components/voice/voice";

type CadenceFilter = "ALL" | "DAILY" | "WEEKLY" | "MONTHLY";

function formatDate(iso: string, locale: string) {
  try {
    return new Date(iso).toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB", {
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function calculateDueIso(daysAhead: number | null): string {
  const target = new Date();
  target.setDate(target.getDate() + (daysAhead ?? 1));
  return target.toISOString().slice(0, 10);
}

export function FarmerSuggestions() {
  const t = useTranslations("suggestions");
  const common = useTranslations("farmer");
  const locale = useLocale();

  const [suggestions, setSuggestions] = useState<SuggestionItem[] | null>(null);
  const [filter, setFilter] = useState<CadenceFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  // Task creation dialog state
  const [activeSuggestion, setActiveSuggestion] = useState<SuggestionItem | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [savingTask, startTaskSave] = useTransition();
  const [taskMessage, setTaskMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const titleId = useId();
  const dateId = useId();

  useEffect(() => {
    let active = true;
    loadSuggestionsAction(locale)
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setSuggestions(res.data);
          setError(false);
        } else {
          setError(true);
        }
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [locale]);

  const handleRefresh = () => {
    startRefresh(async () => {
      const res = await refreshSuggestionsAction(locale);
      if (res.ok) {
        setSuggestions(res.data);
        setError(false);
      }
    });
  };

  const handleRetry = () => {
    setLoading(true);
    setError(false);
    loadSuggestionsAction(locale)
      .then((res) => {
        if (res.ok) {
          setSuggestions(res.data);
        } else {
          setError(true);
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  const handleOpenTaskDialog = (s: SuggestionItem) => {
    setActiveSuggestion(s);
    setTaskTitle(s.suggestedTaskTitle || s.title);
    setTaskDueDate(calculateDueIso(s.suggestedTaskDueDays));
    setTaskMessage(null);
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;

    startTaskSave(async () => {
      const outcome = await createTaskAction(
        { title: taskTitle.trim(), dueDate: taskDueDate || null },
        locale
      );
      if (outcome.ok) {
        setTaskMessage({ ok: true, text: t("taskAdded") });
        setTimeout(() => {
          setActiveSuggestion(null);
        }, 1200);
      } else {
        setTaskMessage({ ok: false, text: outcome.message });
      }
    });
  };

  const filteredList = suggestions
    ? filter === "ALL"
      ? suggestions
      : suggestions.filter((s) => s.cadence === filter)
    : [];

  return (
    <div className="space-y-6" data-testid="farmer-suggestions">
      {/* Header bar */}
      <div className="flex flex-col gap-3 rounded-3xl border border-primary/25 bg-primary-soft p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex items-center gap-2 text-primary font-semibold text-sm">
            <Sparkles className="size-4.5" aria-hidden="true" />
            <span>{t("title")}</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={refreshing || loading}
          className="self-start sm:self-auto shrink-0"
        >
          <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
          {t("refresh")}
        </Button>
      </div>

      {/* Cadence Segmented Filter Buttons */}
      <div className="flex flex-wrap gap-2">
        {(["ALL", "DAILY", "WEEKLY", "MONTHLY"] as const).map((key) => {
          const active = filter === key;
          const label =
            key === "ALL"
              ? t("all")
              : key === "DAILY"
              ? t("daily")
              : key === "WEEKLY"
              ? t("weekly")
              : t("monthly");
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                active
                  ? "border border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-4 animate-pulse">
          <div className="h-28 rounded-2xl bg-muted" />
          <div className="h-28 rounded-2xl bg-muted" />
          <div className="h-28 rounded-2xl bg-muted" />
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div className="rounded-2xl border border-destructive/20 bg-destructive-soft p-6 text-center">
          <p className="text-sm text-destructive">{common("sectionError")}</p>
          <Button type="button" variant="outline" size="sm" onClick={handleRetry} className="mt-3">
            {common("retry")}
          </Button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && filteredList.length === 0 && (
        <div className="rounded-3xl border border-dashed border-border p-8 text-center">
          <Bot className="mx-auto size-10 text-primary" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
          <Button type="button" variant="outline" size="sm" onClick={handleRefresh} className="mt-4">
            <RefreshCw className="size-4" aria-hidden="true" />
            {t("refresh")}
          </Button>
        </div>
      )}

      {/* List of Suggestions */}
      {!loading && !error && filteredList.length > 0 && (
        <div className="grid gap-4">
          {filteredList.map((suggestion) => {
            const isDaily = suggestion.cadence === "DAILY";
            const isWeekly = suggestion.cadence === "WEEKLY";
            const badgeLabel = isDaily ? t("daily") : isWeekly ? t("weekly") : t("monthly");
            const badgeColor = isDaily
              ? "border-transparent bg-warning-soft text-warning-strong"
              : isWeekly
              ? "border-transparent bg-primary-soft text-primary"
              : "border-transparent bg-info-soft text-info";

            return (
              <div
                key={suggestion.id}
                className="group relative rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:border-primary/40 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.7rem] font-semibold tracking-wide ${badgeColor}`}>
                        {badgeLabel}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {suggestion.isActionable ? t("actionable") : t("lesson")}
                      </span>
                      <span className="flex items-center gap-1 text-[0.7rem] text-muted-foreground">
                        <Clock className="size-3" aria-hidden="true" />
                        {t("expires", { date: formatDate(suggestion.expiresAt, locale) })}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-foreground tracking-tight">
                      {suggestion.title}
                    </h3>

                    {suggestion.description && (
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {suggestion.description}
                      </p>
                    )}
                  </div>

                  {/* Add task button for actionable suggestions */}
                  {suggestion.isActionable && (
                    <button
                      type="button"
                      aria-label={t("addToTasks")}
                      title={t("addToTasks")}
                      onClick={() => handleOpenTaskDialog(suggestion)}
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/40 bg-primary-soft text-primary transition hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <SquarePlus className="size-5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Task Creation Dialog */}
      {activeSuggestion && (
        <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) setActiveSuggestion(null); }}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
            <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,30rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-border bg-card p-6 shadow-2xl focus:outline-none">
              <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <DialogPrimitive.Title className="text-lg font-semibold">
                    {t("createTaskTitle")}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="mt-1 text-xs text-muted-foreground">
                    {t("createTaskHelp")}
                  </DialogPrimitive.Description>
                </div>
                <DialogPrimitive.Close asChild>
                  <Button variant="ghost" size="icon" aria-label={common("close")}>
                    ✕
                  </Button>
                </DialogPrimitive.Close>
              </div>

              <form onSubmit={handleSaveTask} className="mt-4 space-y-4">
                <div>
                  <label htmlFor={titleId} className="block text-xs font-medium text-foreground">
                    {t("taskTitle")}
                  </label>
                  <MicField className="mt-1.5"><input
                    id={titleId}
                    type="text"
                    required
                    minLength={3}
                    maxLength={120}
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="h-11 w-full rounded-xl border border-input bg-field px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                  /></MicField>
                </div>

                <div>
                  <label htmlFor={dateId} className="block text-xs font-medium text-foreground">
                    {t("dueDate")}
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id={dateId}
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="h-11 w-full min-w-0 appearance-none rounded-xl border border-input bg-field px-3 text-left text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 [&::-webkit-date-and-time-value]:text-left"
                    />
                    <Calendar className="pointer-events-none absolute right-3 top-3 size-5 text-muted-foreground" aria-hidden="true" />
                  </div>
                </div>

                {taskMessage && (
                  <p
                    role="status"
                    className={`rounded-xl px-4 py-2.5 text-xs font-medium ${
                      taskMessage.ok
                        ? "bg-success-soft text-success"
                        : "bg-destructive-soft text-destructive"
                    }`}
                  >
                    {taskMessage.text}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setActiveSuggestion(null)}
                    disabled={savingTask}
                  >
                    {common("cancel")}
                  </Button>
                  <Button type="submit" disabled={savingTask || !taskTitle.trim()}>
                    {savingTask ? common("saving") : t("createTaskTitle")}
                  </Button>
                </div>
              </form>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      )}
    </div>
  );
}
