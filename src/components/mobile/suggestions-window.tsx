"use client";

import { useCallback, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bookmark, Clapperboard, Lightbulb, Plus, RefreshCw } from "lucide-react";
import { loadSuggestionsAction, refreshSuggestionsAction, setSavedAction } from "@/app/[locale]/farmer-actions";
import { AddTaskDialog } from "@/components/farmer/task-and-cashflow-cards";
import { SectionError, useSection } from "@/components/farmer/farmer-shared";
import { Skeleton } from "@/components/ui/skeleton";
import { tipOfTheDay } from "@/lib/daily-tips";
import type { SuggestionItem } from "@/server/farmer/ai-types";
import { isoDay } from "./task-order";
import { fabClass } from "./window-toolbar";

// shortcut: the same two demo videos for everyone; pick by the farmer's crops once there is a video library.
const videoTips = [
  { id: "paddy", src: "/videos/suggestion_paddy.mp4" },
  { id: "tomato", src: "/videos/suggestion_tomato.mp4" },
] as const;

const cadences = ["ALL", "DAILY", "WEEKLY", "MONTHLY"] as const;
type Cadence = (typeof cadences)[number];
const chipLabel = { ALL: "all", DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly" } as const;

/** Suggestions' own hue (amber), shaded like the other feature cards. */
const tipStyle = {
  card: "rounded-3xl bg-[oklch(0.95_0.06_85)] dark:bg-[oklch(0.27_0.05_75)] shadow-[0_8px_24px_-16px_oklch(0.4_0.08_75/0.45)]",
  accent: "text-[oklch(0.46_0.12_65)] dark:text-[oklch(0.86_0.13_80)]",
  today: "rounded-3xl border border-[oklch(0.72_0.15_75)] bg-[oklch(0.9_0.1_85)] dark:border-[oklch(0.7_0.14_75)] dark:bg-[oklch(0.33_0.08_70)]",
  secondary: "bg-[oklch(0.88_0.1_80)] text-[oklch(0.38_0.1_65)] hover:bg-[oklch(0.84_0.12_80)] dark:bg-[oklch(0.38_0.09_72)] dark:text-[oklch(0.9_0.11_82)] dark:hover:bg-[oklch(0.42_0.1_72)]",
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

      <section aria-labelledby="tip-of-day" className={`p-5 ${tipStyle.today}`}>
        <h2 id="tip-of-day" className={`flex items-center gap-2 text-base font-bold ${tipStyle.accent}`}>
          <Lightbulb aria-hidden="true" className="size-5" />{t("tipOfTheDay")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed">{tipOfTheDay(isoDay(new Date()), locale)}</p>
      </section>

      {filter === "ALL" && (
        <section aria-labelledby="video-tips" className="space-y-3">
          <h2 id="video-tips" className={`flex items-center gap-2 px-1 text-base font-bold ${tipStyle.accent}`}>
            <Clapperboard aria-hidden="true" className="size-5" />{t("videoTips")}
          </h2>
          {videoTips.map((video) => (
            <article key={video.id} className={`overflow-hidden ${tipStyle.card}`}>
              <video src={video.src} controls playsInline preload="metadata" aria-label={t(`video_${video.id}`)} className="aspect-video w-full bg-black" />
              <p className="p-4 text-sm leading-relaxed">{t(`video_${video.id}`)}</p>
            </article>
          ))}
        </section>
      )}

      {state.status === "error" && <SectionError onRetry={reload} />}
      {state.status === "loading" && [0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full rounded-3xl" />)}
      {state.status === "ready" && items.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>}

      {items.map((item) => {
        const saved = savedIds.get(item.id) ?? item.saved;
        return (
          <article key={item.id} className={`p-5 ${tipStyle.card}`}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h3 className={`text-base font-bold leading-snug ${tipStyle.accent}`}>{item.title}</h3>
                {item.description && <p className="mt-1.5 text-sm leading-relaxed">{item.description}</p>}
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
