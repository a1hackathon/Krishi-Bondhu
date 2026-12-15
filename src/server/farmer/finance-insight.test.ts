import { describe, expect, it } from "vitest";
import { buildFinanceContext } from "./finance-insight";

const shadow = {
  farmerName: "Rahim Uddin",
  location: { division: "Rajshahi", district: "Bogura", upazila: "Sariakandi", area: "Ward 4, house 12" },
  totalLandDecimals: 150,
  plots: [{ label: "Rahim's north plot", amount: 150, unit: "decimal" }],
  activeCrops: [{ cropName: "Boro Rice", variety: "BRRI dhan28", plot: "North plot", startDate: "2026-01-01", daysPassed: 20, totalDays: 120, stage: "sowing" }],
  tasksSummary: { pending: 1, completed: 0, upcomingTitles: ["Call Karim about seed"] },
  cashflowSummary: { totalCost: 1, totalIncome: 1, netProfit: 0 },
  currentSeason: "Rabi (Winter)",
};
const rec = (id: string, amountTaka: number, recordDate: string, category: string | null = "সার") =>
  ({ id, title: `t-${id}`, category, amountTaka, recordDate, note: "private note 01712345678" });

describe("buildFinanceContext", () => {
  const context = buildFinanceContext({
    shadow,
    weather: null,
    costs: [rec("c1", 500, "2026-12-13"), rec("c2", 300, "2026-12-10", "সেচ")],
    incomes: [rec("i1", 2000, "2026-12-12", null)],
    range: "month",
    today: "2026-12-14",
  });

  it("keeps farm context and the period's totals", () => {
    expect(context.location).toEqual({ division: "Rajshahi", district: "Bogura", upazila: "Sariakandi" });
    expect(context.period).toEqual({ range: "month", start: "2026-12-01", end: "2026-12-31" });
    expect(context.livestock).toEqual([]);
    expect(context.cashflow).toMatchObject({ totalCost: 800, totalIncome: 2000, costByCategory: { "সার": 500, "সেচ": 300 } });
    expect(context.cashflow.largestCosts.map((c) => c.title)).toEqual(["t-c1", "t-c2"]);
  });

  it("sends nothing that identifies the farmer", () => {
    const payload = JSON.stringify(context);
    for (const secret of ["Rahim", "Ward 4", "Karim", "private note", "01712345678", '"id"']) {
      expect(payload).not.toContain(secret);
    }
  });
});
