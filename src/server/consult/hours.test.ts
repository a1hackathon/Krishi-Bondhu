import { describe, expect, it } from "vitest";

import { validWeeklyHours } from "./schedule";

describe("validWeeklyHours", () => {
  it("accepts separate ranges on one day and none at all", () => {
    expect(validWeeklyHours([{ weekday: 0, startMinute: 540, endMinute: 720 }, { weekday: 0, startMinute: 840, endMinute: 1200 }])).toBe(true);
    expect(validWeeklyHours([])).toBe(true);
  });
  it("rejects overlaps, reversed ranges, half slots and bad days", () => {
    expect(validWeeklyHours([{ weekday: 1, startMinute: 540, endMinute: 720 }, { weekday: 1, startMinute: 690, endMinute: 800 }])).toBe(false);
    expect(validWeeklyHours([{ weekday: 1, startMinute: 720, endMinute: 540 }])).toBe(false);
    expect(validWeeklyHours([{ weekday: 1, startMinute: 545, endMinute: 720 }])).toBe(false);
    expect(validWeeklyHours([{ weekday: 7, startMinute: 540, endMinute: 720 }])).toBe(false);
  });
});
