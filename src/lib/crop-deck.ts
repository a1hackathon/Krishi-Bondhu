/**
 * Crop tracker deck: where each crop stands against its milestones and which crops need attention first.
 * Stages match currentCropStage in server/farmer/calculations: four equal parts of the plan.
 */

export const CROP_MILESTONES = ["sowing", "growing", "flowering", "harvest", "harvested"] as const;
export type CropMilestone = (typeof CROP_MILESTONES)[number];

/** A crop stays on the deck for this many days after its harvest is done. */
export const HARVESTED_VISIBLE_DAYS = 7;

const DAY_MS = 86_400_000;

/** Whole calendar days from start to today (both YYYY-MM-DD); negative before the start. */
export function elapsedDays(startDate: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / DAY_MS);
}

/** Day on which each milestone is reached: stage k starts on the first day with floor(day * 4 / total) = k. */
export function milestoneDays(totalDays: number): number[] {
  return CROP_MILESTONES.map((_, k) => (k === 4 ? totalDays : Math.ceil((k * totalDays) / 4)));
}

export type CropStatus = {
  /** Milestone the comment talks about: the nearer of the last one reached and the next one. */
  focus: CropMilestone;
  /** Days until the focus milestone (positive) or since it (zero or negative). */
  offset: number;
  /** Days to the nearest milestone either way; lower ranks first. */
  closeness: number;
  /** Last milestone reached and the next one (null once harvested). */
  last: CropMilestone;
  next: CropMilestone | null;
  /** Days passed, capped to the plan length. */
  passed: number;
};

/** Null when the crop is not in the field: not sown yet, or harvested more than a week ago. */
export function cropStatus(startDate: string, totalDays: number, today: string): CropStatus | null {
  const elapsed = elapsedDays(startDate, today);
  if (elapsed < 0 || elapsed > totalDays + HARVESTED_VISIBLE_DAYS) return null;
  const days = milestoneDays(totalDays);
  let lastIndex = 0;
  days.forEach((day, k) => { if (day <= elapsed) lastIndex = k; });
  const since = elapsed - days[lastIndex];
  const nextIndex = lastIndex + 1 < days.length ? lastIndex + 1 : null;
  const until = nextIndex === null ? Number.POSITIVE_INFINITY : days[nextIndex] - elapsed;
  // On a tie the coming milestone wins: it is the one the farmer can still prepare for.
  const upcoming = until <= since;
  return {
    focus: CROP_MILESTONES[upcoming ? nextIndex! : lastIndex],
    offset: upcoming ? until : 0 - since,
    closeness: Math.min(since, until),
    last: CROP_MILESTONES[lastIndex],
    next: nextIndex === null ? null : CROP_MILESTONES[nextIndex],
    passed: Math.min(elapsed, totalDays),
  };
}

/** Crops in the field, the one closest to a milestone first. */
export function rankCrops<T extends { cropName: string; startDate: string; totalDays: number }>(plans: T[], today: string) {
  return plans
    .flatMap((plan) => {
      const status = cropStatus(plan.startDate, plan.totalDays, today);
      return status ? [{ ...plan, status }] : [];
    })
    .sort((a, b) => a.status.closeness - b.status.closeness || a.cropName.localeCompare(b.cropName));
}

export type DeckSegment = {
  /** The two milestones the progress bar shows; the rest of the plan is drawn faded either side. */
  from: CropMilestone;
  to: CropMilestone;
  /** Knob position inside the segment, 0..1. */
  fraction: number;
  stagesBefore: boolean;
  stagesAfter: boolean;
};

/** The stretch of the plan a crop is in now: from its last milestone to the next (the final stretch once harvested). */
export function deckSegment(totalDays: number, status: CropStatus): DeckSegment {
  const days = milestoneDays(totalDays);
  const end = status.next === null ? CROP_MILESTONES.length - 1 : CROP_MILESTONES.indexOf(status.next);
  const start = end - 1;
  const span = days[end] - days[start];
  const fraction = span > 0 ? Math.min(1, Math.max(0, (status.passed - days[start]) / span)) : 1;
  return { from: CROP_MILESTONES[start], to: CROP_MILESTONES[end], fraction, stagesBefore: start > 0, stagesAfter: end < CROP_MILESTONES.length - 1 };
}
