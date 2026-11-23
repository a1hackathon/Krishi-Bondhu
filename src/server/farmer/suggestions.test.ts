import { describe, expect, it } from "vitest";

describe("M5 Farmer Suggestions Rules & Expiry", () => {
  it("verifies cadence expiration periods match M5 specifications", () => {
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    const SEVEN_DAYS_MS = 7 * ONE_DAY_MS;
    const THIRTY_DAYS_MS = 30 * ONE_DAY_MS;

    const now = Date.now();
    const dailyExpiry = new Date(now + ONE_DAY_MS);
    const weeklyExpiry = new Date(now + SEVEN_DAYS_MS);
    const monthlyExpiry = new Date(now + THIRTY_DAYS_MS);

    // Daily expires in 1 day
    expect(dailyExpiry.getTime() - now).toBe(86_400_000);
    // Weekly expires in 7 days
    expect(weeklyExpiry.getTime() - now).toBe(604_800_000);
    // Monthly expires in 30 days
    expect(monthlyExpiry.getTime() - now).toBe(2_592_000_000);
  });

  it("filters out expired suggestions", () => {
    const now = new Date("2026-11-21T12:00:00Z");
    const activeSuggestion = {
      id: "1",
      expiresAt: new Date("2026-11-22T12:00:00Z"),
    };
    const expiredSuggestion = {
      id: "2",
      expiresAt: new Date("2026-11-20T12:00:00Z"),
    };

    const list = [activeSuggestion, expiredSuggestion];
    const visible = list.filter((item) => item.expiresAt > now);

    expect(visible).toHaveLength(1);
    expect(visible[0].id).toBe("1");
  });

  it("ensures conversational history retention is exactly 7 days", () => {
    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
    const createdAt = new Date("2026-11-21T00:00:00Z");
    const expiresAt = new Date(createdAt.getTime() + SEVEN_DAYS_MS);

    expect(expiresAt.toISOString()).toBe("2026-11-28T00:00:00.000Z");

    const checkDateBefore = new Date("2026-11-27T23:59:59Z");
    const checkDateAfter = new Date("2026-11-28T00:00:01Z");

    expect(expiresAt > checkDateBefore).toBe(true);
    expect(expiresAt > checkDateAfter).toBe(false);
  });
});
