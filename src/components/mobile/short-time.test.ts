import { describe, expect, it } from "vitest";
import { shortTimeParts } from "./short-time";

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
