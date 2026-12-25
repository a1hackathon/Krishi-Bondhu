"use client";

import { useCallback, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Bookmark, BookmarkOff, ChevronRight, Play, Sparkles } from "lucide-react";
import { loadSavedItemsAction, removeSavedItemAction } from "@/app/[locale]/farmer-actions";
import { AuthorAvatar } from "@/components/farmer/author-avatar";
import { SectionError, useSection } from "@/components/farmer/farmer-shared";
import { Skeleton } from "@/components/ui/skeleton";
import type { SavedItem } from "@/server/farmer/saved";

/** The "Me" tab: the farmer's own options as a list; Saved is the first. */
export function ProfileWindow({ onOpenSaved }: { onOpenSaved: () => void }) {
  const t = useTranslations("profileMobile");
  return (
    <ul data-testid="mobile-profile" className="overflow-hidden rounded-3xl bg-card shadow-sm">
      <li>
        <button type="button" onClick={onOpenSaved} className="flex min-h-14 w-full items-center gap-3 px-5 text-left text-base font-medium outline-none transition-colors hover:bg-muted focus-visible:bg-muted">
          <Bookmark aria-hidden="true" className="size-5 text-primary" />
          <span className="flex-1">{t("saved")}</span>
          <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
        </button>
      </li>
    </ul>
  );
}

const kinds = ["all", "post", "suggestion"] as const;
type Kind = (typeof kinds)[number];

/** Saved posts and suggestions in two columns, filtered by chips; with postsOnly, just the saved posts and no chips. */
export function SavedWindow({ onOpen, postsOnly = false }: { onOpen: (item: SavedItem) => void; postsOnly?: boolean }) {
  const t = useTranslations("profileMobile");
  const locale = useLocale();
  const loader = useCallback(() => loadSavedItemsAction(locale), [locale]);
  const { state, reload } = useSection<SavedItem[]>(loader);
  const [chosen, setKind] = useState<Kind>("all");
  const kind: Kind = postsOnly ? "post" : chosen;
  const items = state.status === "ready" ? state.data.filter((item) => kind === "all" || item.kind === kind) : [];

  return (
    <div data-testid="mobile-saved" className="space-y-4">
      <div role="group" aria-label={t("savedItems")} hidden={postsOnly} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {kinds.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={`h-9 shrink-0 rounded-full border px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${kind === value ? "border-primary bg-primary text-primary-foreground" : "border-primary/40 text-foreground hover:bg-primary/10"}`}
          >
            {t(`kind_${value}`)}
          </button>
        ))}
      </div>

      {state.status === "error" && <SectionError onRetry={reload} />}
      {state.status === "ready" && items.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t("savedEmpty")}</p>}
      <ul className="grid grid-cols-2 gap-3">
        {state.status === "loading" && [0, 1, 2, 3].map((i) => <li key={i}><Skeleton className="aspect-[4/5] w-full rounded-2xl" /></li>)}
        {items.map((item) => <SavedTile key={item.id} item={item} aiName={t("krishiAi")} videoLabel={t("video")} onOpen={() => onOpen(item)} />)}
      </ul>
    </div>
  );
}

function SavedTile({ item, aiName, videoLabel, onOpen }: { item: SavedItem; aiName: string; videoLabel: string; onOpen: () => void }) {
  const name = item.authorName ?? aiName;
  return (
    <li className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-card shadow-sm">
      <button type="button" onClick={onOpen} className="absolute inset-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {item.imageUrl && item.mediaType === "video" && (
          <>
            {/* The browser draws the first frame as the thumbnail; "#t=0.1" skips a blank opening frame. */}
            <video src={`${item.imageUrl}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} className="pointer-events-none absolute inset-0 size-full bg-black object-cover" />
            <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white">
              <Play aria-hidden="true" className="ml-0.5 size-5 fill-current" />
              <span className="sr-only">{videoLabel}</span>
            </span>
          </>
        )}
        {item.imageUrl && item.mediaType !== "video" && (
          // Served by our authenticated route, so next/image optimisation does not apply.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
        )}
        {!item.imageUrl && (
          <p className="absolute inset-0 overflow-hidden whitespace-pre-line px-3 pb-3 pt-12 text-sm leading-snug [mask-image:linear-gradient(to_bottom,black_75%,transparent)]">{item.text}</p>
        )}
        {/* A light shade from the top so the name stands apart from the text or picture. */}
        <span aria-hidden="true" className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/45 to-transparent" />
        <span className="absolute inset-x-0 top-0 flex items-center gap-2 p-2.5 text-white">
          <AuthorAvatar
            url={item.authorAvatarUrl}
            fallback={item.authorName ? item.authorName.trim().charAt(0) : <Sparkles className="size-3.5" />}
            className="size-7 shrink-0 rounded-full bg-primary text-xs font-bold text-primary-foreground ring-2 ring-white/70"
          />
          <span className="min-w-0 truncate text-sm font-semibold drop-shadow">{name}</span>
        </span>
        {item.imageUrl && <span className="sr-only">{item.text}</span>}
      </button>
    </li>
  );
}

/** One saved item opened from Saved: a sub top bar (back, "<name>'s post", unsave) over the post preview. */
export function SavedItemWindow({ item, onBack }: { item: SavedItem; onBack: () => void }) {
  const t = useTranslations("profileMobile");
  const locale = useLocale();
  const [removing, startRemove] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const title = item.kind === "post" ? t("postBy", { name: item.authorName ?? "" }) : t("tipBy");

  const unsave = () =>
    startRemove(async () => {
      const res = await removeSavedItemAction(item.id, locale);
      if (res.ok) onBack();
      else setError(res.message);
    });

  return (
    <div data-testid="mobile-saved-item">
      <div className="sticky top-[calc(4rem+1px+env(safe-area-inset-top))] z-20 -mx-4 -mt-4 flex h-12 items-center border-b border-border bg-background px-1">
        <button type="button" aria-label={t("back")} onClick={onBack} className={subBarButton}>
          <ArrowLeft aria-hidden="true" className="size-5" />
        </button>
        <h2 className="min-w-0 flex-1 truncate px-2 text-center text-sm font-semibold">{title}</h2>
        <button type="button" aria-label={t("unsave")} onClick={unsave} disabled={removing} className={subBarButton}>
          <BookmarkOff aria-hidden="true" className="size-5" />
        </button>
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {/* The post preview goes here; its design is still to come. */}
    </div>
  );
}

const subBarButton = "grid size-11 shrink-0 place-items-center rounded-full text-primary outline-none transition-colors hover:bg-primary/10 focus-visible:bg-primary/10 disabled:opacity-50";
