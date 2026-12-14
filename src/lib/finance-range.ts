/** Time ranges of the Finance window's chips. */
export const financeRanges = ["all", "year", "month", "week"] as const;
export type FinanceRange = (typeof financeRanges)[number];

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Inclusive YYYY-MM-DD bounds of a range containing `today` (YYYY-MM-DD, the farmer's local date):
 * the calendar year, the calendar month, or the Saturday-to-Friday week used across the app.
 * `all` has no bounds.
 */
export function rangeBounds(range: FinanceRange, today: string): { start: string; end: string } | null {
  const [y, m, d] = today.split("-").map(Number);
  switch (range) {
    case "all":
      return null;
    case "year":
      return { start: `${y}-01-01`, end: `${y}-12-31` };
    case "month":
      return { start: iso(Date.UTC(y, m - 1, 1)), end: iso(Date.UTC(y, m, 0)) };
    case "week": {
      const day = Date.UTC(y, m - 1, d);
      const sinceSaturday = (new Date(day).getUTCDay() + 1) % 7;
      return { start: iso(day - sinceSaturday * DAY), end: iso(day + (6 - sinceSaturday) * DAY) };
    }
  }
}

/** Records whose date falls in the range. */
export function inRange<T extends { recordDate: string }>(records: readonly T[], range: FinanceRange, today: string): T[] {
  const bounds = rangeBounds(range, today);
  return bounds ? records.filter((r) => r.recordDate >= bounds.start && r.recordDate <= bounds.end) : [...records];
}
