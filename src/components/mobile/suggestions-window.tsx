"use client";

import { useCallback, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bookmark, Lightbulb, Plus, RefreshCw, CalendarDays, FlaskConical, Sprout, Store } from "lucide-react";
import { loadSuggestionsAction, refreshSuggestionsAction, setSavedAction } from "@/app/[locale]/farmer-actions";
import { AddTaskDialog } from "@/components/farmer/task-and-cashflow-cards";
import { SectionError, useSection } from "@/components/farmer/farmer-shared";
import { Skeleton } from "@/components/ui/skeleton";
import { tipOfTheDay } from "@/lib/daily-tips";
import type { SuggestionItem } from "@/server/farmer/ai-types";
import { isoDay } from "./task-order";
import { fabClass } from "./window-toolbar";
import { useReadAloud } from "@/components/voice/voice";
import { LazyVideo } from "@/components/lazy-video";

const cadences = ["ALL", "DAILY", "WEEKLY", "MONTHLY"] as const;
type Cadence = (typeof cadences)[number];
const chipLabel = { ALL: "all", DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly" } as const;

/** Suggestions use the app's primary colour, shaded like the other cards. */
const tipStyle = {
  card: "rounded-3xl bg-primary-soft shadow-[0_8px_24px_-16px_oklch(0.3_0.08_150/0.45)]",
  accent: "text-primary",
  today: "rounded-3xl border border-primary/50 bg-primary/15",
  secondary: "bg-primary/15 text-primary hover:bg-primary/25",
};

/** Mobile Suggestions window: cadence chips, the tip of the day, and suggestions to save or turn into tasks. */
export function SuggestionsWindow() {
  const t = useTranslations("suggestions");
  const locale = useLocale();
  const loader = useCallback(() => loadSuggestionsAction(locale), [locale]);
  const { state, reload } = useSection<SuggestionItem[]>(loader);
  const [filter, setFilter] = useState<Cadence>("ALL");
  const [savedIds, setSavedIds] = useState<Map<string, boolean>>(new Map());
  const [draft, setDraft] = useState<{ title: string; dueDate: string } | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const [, startSave] = useTransition();
  const read = useReadAloud();

  function refresh() {
    startRefresh(async () => {
      await refreshSuggestionsAction(locale);
      setSavedIds(new Map());
      reload();
    });
  }

  function toggleSaved(item: SuggestionItem, saved: boolean) {
    setSavedIds((ids) => new Map(ids).set(item.id, !saved));
    startSave(async () => {
      const outcome = await setSavedAction("suggestion", { id: item.id, saved: !saved }, locale);
      if (!outcome.ok) setSavedIds((ids) => new Map(ids).set(item.id, saved));
    });
  }

  const items = state.status === "ready" ? state.data.filter((item) => filter === "ALL" || item.cadence === filter) : [];

  return (
    <div data-testid="mobile-suggestions" className="space-y-4">
      <div role="group" aria-label={t("title")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {cadences.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`h-9 shrink-0 rounded-full border px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${filter === value ? "border-primary bg-primary text-primary-foreground" : "border-primary/40 text-foreground hover:bg-primary/10"}`}
          >
            {t(chipLabel[value])}
          </button>
        ))}
      </div>

      <section aria-labelledby="tip-of-day" {...read("tip-of-day")} className={`p-5 ${tipStyle.today}`}>
        <h2 id="tip-of-day" className={`flex items-center gap-2 text-base font-bold ${tipStyle.accent}`}>
          <Lightbulb aria-hidden="true" className="size-5" />{t("tipOfTheDay")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed">{tipOfTheDay(isoDay(new Date()), locale)}</p>
      </section>

      {state.status === "error" && <SectionError onRetry={reload} />}
      {state.status === "loading" && [0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full rounded-3xl" />)}
      {state.status === "ready" && items.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}

      {items.map((item) => {
        const saved = savedIds.get(item.id) ?? item.saved;
        return (
          <article key={item.id} {...read(`tip-${item.id}`)} className={`overflow-hidden ${item.videoUrl ? "pt-5" : "p-5"} ${tipStyle.card}`}>
            <div className={`flex items-start gap-3 ${item.videoUrl ? "px-5 pb-4" : ""}`}>
              <div className="min-w-0 flex-1">
                {item.guide && (
                  <p className={`mb-1 inline-flex items-center gap-1 rounded-full bg-black/5 px-2.5 py-0.5 text-xs font-semibold dark:bg-white/10 ${tipStyle.accent}`}>
                    <CalendarDays aria-hidden="true" className="size-3.5" />
                    {item.guide.startsInDays === 0 ? t("guideNow") : t("guideSoon", { days: item.guide.startsInDays })}
                  </p>
                )}
                <h3 className={`text-base font-bold leading-snug ${tipStyle.accent}`}>{item.title}</h3>
                {item.description && <p className="mt-1.5 text-sm leading-relaxed">{item.description}</p>}
                {item.guide && (
                  <dl className="mt-3 space-y-3 text-sm leading-relaxed">
                    {([["guideFertilizer", item.guide.fertilizer, FlaskConical], ["guideSteps", item.guide.steps, Sprout], ["guideWhere", item.guide.where, Store]] as const).map(([label, text, Icon]) => (
                      <div key={label} className="rounded-2xl bg-black/[0.035] p-3 dark:bg-white/5">
                        <dt className={`flex items-center gap-1.5 font-semibold ${tipStyle.accent}`}><Icon aria-hidden="true" className="size-4" />{t(label)}</dt>
                        <dd className="mt-1">{text}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
              <button
                type="button"
                aria-label={t(saved ? "unsave" : "save")}
                aria-pressed={saved}
                onClick={() => toggleSaved(item, saved)}
                className={`-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full outline-none transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10 ${tipStyle.accent}`}
              >
                <Bookmark aria-hidden="true" className={`size-5 ${saved ? "fill-current" : ""}`} />
              </button>
            </div>
            {item.videoUrl && (
              <LazyVideo src={item.videoUrl} controls playsInline preload="metadata" aria-label={item.title} className="aspect-video w-full bg-black" />
            )}
            {item.isActionable && (
              <button
                type="button"
                onClick={() => setDraft({ title: item.suggestedTaskTitle || item.title, dueDate: dueIso(item.suggestedTaskDueDays) })}
                className={`mt-3 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${tipStyle.secondary}`}
              >
                <Plus aria-hidden="true" className="size-4" />{t("addTaskShort")}
              </button>
            )}
          </article>
        );
      })}

      {draft && <AddTaskDialog draft={draft} onClose={() => setDraft(null)} onSaved={() => setDraft(null)} />}

      <button type="button" aria-label={t("refresh")} disabled={refreshing} className={fabClass} onClick={refresh}>
        <RefreshCw aria-hidden="true" className={`size-6 ${refreshing ? "animate-spin" : ""}`} />
      </button>
    </div>
  );
}

function dueIso(daysAhead: number | null) {
  const due = new Date();
  due.setDate(due.getDate() + (daysAhead ?? 1));
  return isoDay(due);
}
