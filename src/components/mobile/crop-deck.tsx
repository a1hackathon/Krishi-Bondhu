"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image, { type StaticImageData } from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { loadCropDeckAction, type CropDeckItem } from "@/app/[locale]/farmer-actions";
import { SectionError, formatNumber, useSection } from "@/components/farmer/farmer-shared";
import { Skeleton } from "@/components/ui/skeleton";
import { deckSegment, type CropMilestone } from "@/lib/crop-deck";
import { isoDay } from "./task-order";

import sowing1 from "@/app/images/sowing/1.jpg";
import sowing2 from "@/app/images/sowing/2.jpg";
import sowing3 from "@/app/images/sowing/3.jpg";
import growing1 from "@/app/images/growing/1.jpg";
import growing2 from "@/app/images/growing/2.jpg";
import growing3 from "@/app/images/growing/3.jpg";
import growing4 from "@/app/images/growing/4.jpg";
import flowering1 from "@/app/images/flowering/1.jpg";
import flowering2 from "@/app/images/flowering/2.jpg";
import harvest1 from "@/app/images/harvest/1.jpg";
import harvest3 from "@/app/images/harvest/3.jpg";
import harvest4 from "@/app/images/harvest/4.jpg";

const stageImages: Record<Exclude<CropMilestone, "harvested">, StaticImageData[]> = {
  sowing: [sowing1, sowing2, sowing3],
  growing: [growing1, growing2, growing3, growing4],
  flowering: [flowering1, flowering2],
  harvest: [harvest1, harvest3, harvest4],
};

/** How long each crop stays up before the deck moves on. */
const SLIDE_MS = 6000;

/** The picture of the stage the crop is in, the same one every time for the same crop. */
function imageFor(crop: CropDeckItem) {
  const pool = stageImages[crop.status.last === "harvested" ? "harvest" : crop.status.last];
  let hash = 0;
  for (const char of crop.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return pool[hash % pool.length];
}

/** Mobile Home crop tracker: one slide per crop in the field, most urgent first, turning on its own. */
export function CropDeck() {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadCropDeckAction(isoDay(new Date()), locale), [locale]);
  const { state, reload } = useSection<CropDeckItem[]>(loader);

  if (state.status === "loading") return <CropDeckSkeleton />;
  if (state.status === "error") return <SectionError onRetry={reload} />;
  if (state.data.length === 0) return null;
  return <Deck crops={state.data} label={t("cropDeck")} />;
}

function Deck({ crops, label }: { crops: CropDeckItem[]; label: string }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = crops.length;
  const current = Math.min(active, count - 1);

  // Turns on its own like a streaming hero, but holds still while touched, hovered or focused,
  // in a background tab, and for people who asked for reduced motion.
  useEffect(() => {
    if (count < 2 || held || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setActive((index) => (index + 1) % count);
    }, SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [count, held, current]);

  const go = (step: number) => setActive((current + step + count) % count);

  return (
    <section
      data-testid="mobile-crop-deck"
      aria-roledescription="carousel"
      aria-label={label}
      // Always dark: the overlay and text sit on a photo, so both themes look the same,
      // and the dark tokens give the brighter primary for the knob.
      className="dark relative aspect-[3/2] overflow-hidden rounded-3xl bg-black text-white shadow-[0_10px_28px_-12px_oklch(0_0_0/0.55)]"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false); }}
      onTouchStart={(event) => { touchX.current = event.touches[0].clientX; setHeld(true); }}
      onTouchEnd={(event) => {
        const start = touchX.current;
        touchX.current = null;
        setHeld(false);
        if (start === null || count < 2) return;
        const moved = event.changedTouches[0].clientX - start;
        if (Math.abs(moved) > 40) go(moved < 0 ? 1 : -1);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(1);
        if (event.key === "ArrowLeft") go(-1);
      }}
      tabIndex={count > 1 ? 0 : undefined}
    >
      {crops.map((crop, index) => (
        <Slide
          key={crop.id}
          crop={crop}
          rank={index + 1}
          shown={index === current}
          position={t("cropDeckSlide", { index: formatNumber(index + 1, locale), count: formatNumber(count, locale) })}
          priority={index === 0}
        />
      ))}
    </section>
  );
}

function Slide({ crop, rank, shown, position, priority }: { crop: CropDeckItem; rank: number; shown: boolean; position: string; priority: boolean }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const { status } = crop;
  const segment = deckSegment(crop.totalDays, status);
  const comment = status.offset > 0
    ? t(`deckSoon_${status.focus as Exclude<CropMilestone, "sowing">}`, { days: status.offset })
    : t(`deckAgo_${status.focus}`, { days: -status.offset });

  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={position}
      aria-hidden={!shown}
      className={`absolute inset-0 transition-opacity duration-700 ease-out motion-reduce:transition-none ${shown ? "opacity-100" : "pointer-events-none opacity-0"}`}
    >
      <Image src={imageFor(crop)} alt="" fill priority={priority} placeholder="blur" sizes="(max-width: 640px) 100vw, 480px" className="object-cover object-right" />
      {/* Black from the left, fading out so the picture shows on the right. */}
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 via-45% to-transparent" />

      <div className="absolute inset-0 flex flex-col p-5">
        <p className="text-xl font-extrabold tabular-nums">#{formatNumber(rank, locale)}</p>

        <div className="mt-auto max-w-[72%]">
          <p className="text-xs font-medium text-white/65">{comment}</p>
          <h3 className="mt-0.5 truncate text-3xl font-bold leading-tight text-white">{crop.cropName}</h3>
        </div>

        <div className="mt-4 flex items-start gap-3">
          <StretchBar
            fraction={segment.fraction}
            before={segment.stagesBefore}
            after={segment.stagesAfter}
            fromLabel={t(`stage.${segment.from}`)}
            toLabel={t(`stage.${segment.to}`)}
          />
          <p
            aria-label={t("cropDeckDays", { passed: formatNumber(status.passed, locale), total: formatNumber(crop.totalDays, locale) })}
            className="-mt-[0.3rem] shrink-0 text-xs font-medium tabular-nums text-white"
          >
            {formatNumber(status.passed, locale)}/{formatNumber(crop.totalDays, locale)}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Only the stretch between the last milestone and the next is drawn bright, with a knob in the app's
 * primary colour at today; the stages before and after are short faded stubs.
 */
function StretchBar({ fraction, before, after, fromLabel, toLabel }: { fraction: number; before: boolean; after: boolean; fromLabel: string; toLabel: string }) {
  return (
    <div className="min-w-0 flex-1" aria-hidden="true">
      <div className="flex h-1.5 items-center gap-1">
        {before && <span className="h-1 w-5 shrink-0 rounded-full bg-white/25" />}
        <span className="relative h-1.5 flex-1 rounded-full bg-white/85">
          <span
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-white"
            style={{ left: `${fraction * 100}%` }}
          />
        </span>
        {after && <span className="h-1 w-5 shrink-0 rounded-full bg-white/25" />}
      </div>
      <div className={`mt-1.5 flex justify-between text-[0.65rem] font-medium text-white/70 ${before ? "pl-6" : ""} ${after ? "pr-6" : ""}`}>
        <span>{fromLabel}</span>
        <span>{toLabel}</span>
      </div>
    </div>
  );
}

export function CropDeckSkeleton() {
  return <Skeleton data-testid="mobile-crop-deck-skeleton" className="aspect-[3/2] w-full rounded-3xl" />;
}
