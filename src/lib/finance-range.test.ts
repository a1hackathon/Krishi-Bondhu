import { describe, expect, it } from "vitest";
import { inRange, rangeBounds } from "./finance-range";

describe("rangeBounds", () => {
  it("covers the calendar year, month and the Saturday-to-Friday week", () => {
    expect(rangeBounds("year", "2026-12-14")).toEqual({ start: "2026-01-01", end: "2026-12-31" });
    expect(rangeBounds("month", "2026-02-10")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    // 14 Dec 2026 is a Monday: its week runs Sat 12 Dec to Fri 18 Dec.
    expect(rangeBounds("week", "2026-12-14")).toEqual({ start: "2026-12-12", end: "2026-12-18" });
    expect(rangeBounds("week", "2026-12-12")).toEqual({ start: "2026-12-12", end: "2026-12-18" });
    expect(rangeBounds("week", "2026-12-18")).toEqual({ start: "2026-12-12", end: "2026-12-18" });
    expect(rangeBounds("all", "2026-12-14")).toBeNull();
  });

  it("filters records to the range", () => {
    const records = [{ recordDate: "2026-12-11" }, { recordDate: "2026-12-12" }, { recordDate: "2025-12-31" }];
    expect(inRange(records, "week", "2026-12-14")).toEqual([{ recordDate: "2026-12-12" }]);
    expect(inRange(records, "year", "2026-12-14")).toHaveLength(2);
    expect(inRange(records, "all", "2026-12-14")).toHaveLength(3);
  });
});
