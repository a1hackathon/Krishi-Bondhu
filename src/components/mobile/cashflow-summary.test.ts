import { describe, expect, it } from "vitest";
import type { CashRecord } from "@/server/farmer/records";
import { pastMonthSummary, previousMonth } from "./cashflow-summary";

const rec = (id: string, amountTaka: number, recordDate: string): CashRecord => ({ id, title: id, category: null, amountTaka, recordDate, note: null });
const now = new Date(2026, 2, 15); // 15 March 2026

describe("pastMonthSummary", () => {
  it("uses the whole previous calendar month, including a short February", () => {
    expect(previousMonth(now)).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(previousMonth(new Date(2026, 0, 3))).toEqual({ start: "2025-12-01", end: "2025-12-31" });
  });

  it("returns profit as a share of cost and the three largest incomes of that month", () => {
    const costs = [rec("c1", 1000, "2026-02-01"), rec("c2", 1000, "2026-02-28"), rec("old", 9999, "2026-01-31")];
    const incomes = [rec("a", 500, "2026-02-03"), rec("b", 2000, "2026-02-10"), rec("c", 300, "2026-02-20"), rec("d", 700, "2026-02-27"), rec("now", 5000, "2026-03-01")];
    const s = pastMonthSummary(costs, incomes, now);
    expect(s.net).toBe(1500);
    expect(s.percent).toBe(75);
    expect(s.topIncomes.map((r) => r.id)).toEqual(["b", "d", "a"]);
  });

  it("reports a loss with a positive percent and no percent when nothing was spent", () => {
    expect(pastMonthSummary([rec("c", 400, "2026-02-05")], [rec("i", 100, "2026-02-06")], now)).toMatchObject({ net: -300, percent: 75 });
    expect(pastMonthSummary([], [rec("i", 100, "2026-02-06")], now)).toMatchObject({ net: 100, percent: null });
  });
});
