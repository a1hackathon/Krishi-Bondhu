export const DECIMALS_PER_ACRE = 100;
export const CROP_STAGES = ["sowing", "growing", "flowering", "harvest"] as const;
export type CropStage = (typeof CROP_STAGES)[number];

export type LandUnit = "decimal" | "acre";

export function landInDecimals(amount: number, unit: LandUnit): number {
  return unit === "acre" ? amount * DECIMALS_PER_ACRE : amount;
}

export function totalLandDecimals(plots: { amount: number; unit: LandUnit }[]): number {
  return plots.reduce((sum, plot) => sum + landInDecimals(plot.amount, plot.unit), 0);
}

export function sumAmounts(records: { amountTaka: number }[]): number {
  return records.reduce((sum, record) => sum + record.amountTaka, 0);
}

export function netProfit(totalIncome: number, totalCost: number): number {
  return totalIncome - totalCost;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days elapsed since the start date (UTC calendar days), capped to [0, totalDays]. */
export function daysPassed(startDate: Date, totalDays: number, today: Date): number {
  const start = Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate());
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const elapsed = Math.floor((now - start) / DAY_MS);
  return Math.min(Math.max(elapsed, 0), totalDays);
}

/** Four equal stages across the plan; the last day of the plan stays in Harvest. */
export function currentCropStage(passed: number, totalDays: number): CropStage {
  const index = Math.min(CROP_STAGES.length - 1, Math.floor((passed * CROP_STAGES.length) / totalDays));
  return CROP_STAGES[index];
}
