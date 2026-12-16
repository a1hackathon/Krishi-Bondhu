import { describe, expect, it } from "vitest";
import { tipOfTheDay } from "./daily-tips";

describe("tipOfTheDay", () => {
  it("keeps one tip for the day and moves on the next day", () => {
    expect(tipOfTheDay("2026-12-15", "en")).toBe(tipOfTheDay("2026-12-15", "en"));
    expect(tipOfTheDay("2026-12-16", "en")).not.toBe(tipOfTheDay("2026-12-15", "en"));
  });

  it("speaks the app language", () => {
    expect(tipOfTheDay("2026-12-15", "bn")).toMatch(/[ঀ-৿]/);
    expect(tipOfTheDay("2026-12-15", "en")).not.toMatch(/[ঀ-৿]/);
  });
});
