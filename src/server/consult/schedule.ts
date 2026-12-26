// Pure scheduling rules for consultations. Asia/Dhaka is a fixed UTC+6 offset with no daylight saving,
// so local dates are computed by shifting the epoch rather than relying on the host time zone.

export const SLOT_MINUTES = 30;
export const SLOT_MS = SLOT_MINUTES * 60_000;
export const HORIZON_DAYS = 7;
const DHAKA_OFFSET_MS = 6 * 60 * 60_000;
const DAY_MS = 86_400_000;

export type WeeklyWindow = { weekday: number; startMinute: number; endMinute: number };

/** Local Dhaka wall-clock fields for an instant, shifted so UTC getters read Dhaka time. */
function dhakaFields(ms: number) {
  const local = new Date(ms + DHAKA_OFFSET_MS);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth(), day: local.getUTCDate() };
}

/** Epoch ms of Dhaka midnight on the given Dhaka calendar date (day may overflow into later days). */
function dhakaMidnight(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - DHAKA_OFFSET_MS;
}

/** Dhaka calendar date (YYYY-MM-DD) for an instant. */
export function dhakaDateKey(ms: number): string {
  const { year, month, day } = dhakaFields(ms);
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}

/** Epoch ms of the start of today in Dhaka. */
export function dhakaTodayStart(nowMs: number): number {
  const { year, month, day } = dhakaFields(nowMs);
  return dhakaMidnight(year, month, day);
}

/** Dhaka weekday (0 = Sunday … 6 = Saturday). */
export function dhakaWeekday(ms: number): number {
  const { year, month, day } = dhakaFields(ms);
  return new Date(Date.UTC(year, month, day)).getUTCDay();
}

/**
 * Bookable 30-minute slot starts (epoch ms) for the next HORIZON_DAYS days. A slot must start
 * strictly after now, lie inside a weekly window, and not already be booked.
 */
export function generateSlotStarts(windows: WeeklyWindow[], nowMs: number, bookedStartsMs: ReadonlySet<number>): number[] {
  const { year, month, day } = dhakaFields(nowMs);
  const horizonEnd = nowMs + HORIZON_DAYS * DAY_MS;
  const starts = new Set<number>();
  for (let offset = 0; offset <= HORIZON_DAYS; offset += 1) {
    const weekday = (dhakaWeekday(nowMs) + offset) % 7;
    const midnight = dhakaMidnight(year, month, day + offset);
    for (const window of windows) {
      if (window.weekday !== weekday) continue;
      for (let minute = window.startMinute; minute + SLOT_MINUTES <= window.endMinute; minute += SLOT_MINUTES) {
        const start = midnight + minute * 60_000;
        if (start > nowMs && start < horizonEnd && !bookedStartsMs.has(start)) starts.add(start);
      }
    }
  }
  return [...starts].sort((a, b) => a - b);
}

/** True when a requested start is one of the currently bookable slots. */
export function isBookableSlot(windows: WeeklyWindow[], startMs: number, nowMs: number, bookedStartsMs: ReadonlySet<number>): boolean {
  return generateSlotStarts(windows, nowMs, bookedStartsMs).includes(startMs);
}

/** Whether a booking's time has passed. Completion is derived, not stored. */
export function isCompleted(endsAtMs: number, nowMs: number): boolean {
  return endsAtMs <= nowMs;
}

/** True when every window is a whole-slot range inside one day and no two on the same weekday overlap. */
export function validWeeklyHours(windows: WeeklyWindow[]): boolean {
  const ok = windows.every((w) => Number.isInteger(w.weekday) && w.weekday >= 0 && w.weekday <= 6
    && Number.isInteger(w.startMinute) && Number.isInteger(w.endMinute)
    && w.startMinute >= 0 && w.endMinute <= 1440 && w.startMinute < w.endMinute
    && w.startMinute % SLOT_MINUTES === 0 && w.endMinute % SLOT_MINUTES === 0);
  const sorted = [...windows].sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute);
  return ok && sorted.every((w, i) => i === 0 || sorted[i - 1].weekday !== w.weekday || sorted[i - 1].endMinute <= w.startMinute);
}
