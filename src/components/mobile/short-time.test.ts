import { describe, expect, it } from "vitest";
import { messageTime, shortTimeParts } from "./short-time";

describe("shortTimeParts", () => {
  it("uses the largest whole unit", () => {
    expect(shortTimeParts(0)).toEqual([1, "s"]);
    expect(shortTimeParts(59_999)).toEqual([59, "s"]);
    expect(shortTimeParts(90_000)).toEqual([1, "min"]);
    expect(shortTimeParts(2 * 3600_000 + 5)).toEqual([2, "hr"]);
    expect(shortTimeParts(3 * 86400_000)).toEqual([3, "d"]);
    expect(shortTimeParts(40 * 86400_000)).toEqual([1, "mo"]);
    expect(shortTimeParts(800 * 86400_000)).toEqual([2, "y"]);
  });
  it("treats clock skew (a future time) as just posted", () => {
    expect(shortTimeParts(-5000)).toEqual([1, "s"]);
  });
});

describe("messageTime", () => {
  // Thursday 24 Dec 2026, 13:39 in Dhaka (UTC+6).
  const at = "2026-12-24T07:39:00Z";
  const base = new Date(at).getTime();
  it("shows the time within a day", () => {
    expect(messageTime(at, base + 3600_000, "en")).toBe("1:39 PM");
  });
  it("shows the weekday within a week", () => {
    expect(messageTime(at, base + 3 * 86400_000, "en")).toBe("Thu");
  });
  it("shows the date after a week", () => {
    expect(messageTime(at, base + 9 * 86400_000, "en")).toBe("24/12/2026");
    expect(messageTime(at, base + 9 * 86400_000, "bn")).toBe("২৪/১২/২০২৬");
  });
});
