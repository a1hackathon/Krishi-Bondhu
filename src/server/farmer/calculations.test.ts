import { describe, expect, it } from "vitest";
import { currentCropStage, daysPassed, landInDecimals, netProfit, sumAmounts, totalLandDecimals } from "./calculations";

describe("farmer record calculations", () => {
  it("converts acres to decimals at 100 per acre and sums mixed plots", () => {
    expect(landInDecimals(1.5, "acre")).toBe(150);
    expect(totalLandDecimals([{ amount: 50, unit: "decimal" }, { amount: 0.5, unit: "acre" }])).toBe(100);
  });

  it("sums amounts and computes net profit as income minus cost", () => {
    expect(sumAmounts([{ amountTaka: 1200 }, { amountTaka: 300 }])).toBe(1500);
    expect(netProfit(5000, 6500)).toBe(-1500);
    expect(netProfit(6500, 5000)).toBe(1500);
  });

  it("caps days passed between zero and the total", () => {
    const start = new Date("2026-01-10T00:00:00Z");
    expect(daysPassed(start, 90, new Date("2026-01-01T12:00:00Z"))).toBe(0);
    expect(daysPassed(start, 90, new Date("2026-01-20T23:00:00Z"))).toBe(10);
    expect(daysPassed(start, 90, new Date("2030-01-01T00:00:00Z"))).toBe(90);
  });

  it("splits the plan into four equal stages and keeps the final day in Harvest", () => {
    expect(currentCropStage(0, 100)).toBe("sowing");
    expect(currentCropStage(24, 100)).toBe("sowing");
    expect(currentCropStage(25, 100)).toBe("growing");
    expect(currentCropStage(50, 100)).toBe("flowering");
    expect(currentCropStage(75, 100)).toBe("harvest");
    expect(currentCropStage(100, 100)).toBe("harvest");
  });
});
