import { describe, expect, it } from "vitest";
import { cropStatus, deckSegment, elapsedDays, milestoneDays, rankCrops } from "./crop-deck";
import { currentCropStage } from "@/server/farmer/calculations";

describe("milestoneDays", () => {
  it("starts each stage on the day currentCropStage changes", () => {
    for (const total of [1, 3, 7, 90, 101, 120, 365]) {
      const [, growing, flowering, harvest, harvested] = milestoneDays(total);
      const stageOn = (day: number) => currentCropStage(Math.min(day, total), total);
      if (growing > 0 && growing < total) {
        expect(stageOn(growing)).toBe("growing");
        expect(stageOn(growing - 1)).toBe("sowing");
      }
      if (flowering < total) expect(stageOn(flowering)).toBe("flowering");
      if (harvest < total) expect(stageOn(harvest)).toBe("harvest");
      expect(harvested).toBe(total);
    }
  });
});

describe("cropStatus", () => {
  it("talks about the coming milestone when it is nearer", () => {
    // 120 days: flowering on day 60; day 56 is 4 days before it.
    expect(cropStatus("2026-01-01", 120, "2026-02-26")).toMatchObject({ focus: "flowering", offset: 4, closeness: 4, last: "growing", next: "flowering", passed: 56 });
  });

  it("talks about the milestone just passed when it is nearer", () => {
    expect(cropStatus("2026-01-01", 120, "2026-03-03")).toMatchObject({ focus: "flowering", offset: -1, closeness: 1, last: "flowering", next: "harvest" });
  });

  it("keeps a harvested crop for a week, then drops it", () => {
    expect(cropStatus("2026-01-01", 120, "2026-05-03")).toMatchObject({ focus: "harvested", offset: -2, last: "harvested", next: null, passed: 120 });
    expect(cropStatus("2026-01-01", 120, "2026-05-08")).toMatchObject({ offset: -7 });
    expect(cropStatus("2026-01-01", 120, "2026-05-09")).toBeNull();
  });

  it("leaves out crops not sown yet", () => {
    expect(cropStatus("2026-03-01", 90, "2026-02-28")).toBeNull();
    expect(cropStatus("2026-03-01", 90, "2026-03-01")).toMatchObject({ focus: "sowing", offset: 0, last: "sowing" });
  });
});

describe("rankCrops", () => {
  it("puts the crop nearest any milestone first and skips inactive ones", () => {
    const today = "2026-03-01";
    const ranked = rankCrops([
      { cropName: "Jute", startDate: "2026-01-15", totalDays: 120 }, // day 45: growing 15 ago, flowering in 15
      { cropName: "Rice", startDate: "2026-01-01", totalDays: 60 }, // day 59: harvested in 1
      { cropName: "Potato", startDate: "2026-02-27", totalDays: 90 }, // day 2: sown 2 ago
      { cropName: "Onion", startDate: "2026-04-01", totalDays: 90 }, // not sown
    ], today);
    expect(ranked.map((crop) => crop.cropName)).toEqual(["Rice", "Potato", "Jute"]);
    expect(elapsedDays("2026-01-01", today)).toBe(59);
  });
});

describe("deckSegment", () => {
  it("covers the stretch between the last and next milestone", () => {
    const status = cropStatus("2026-01-01", 120, "2026-02-15")!; // day 45, growing 30..60
    expect(deckSegment(120, status)).toEqual({ from: "growing", to: "flowering", fraction: 0.5, stagesBefore: true, stagesAfter: true });
  });

  it("keeps the final stretch, full, once harvested", () => {
    const status = cropStatus("2026-01-01", 120, "2026-05-03")!;
    expect(deckSegment(120, status)).toEqual({ from: "harvest", to: "harvested", fraction: 1, stagesBefore: true, stagesAfter: false });
  });

  it("starts at sowing on day zero", () => {
    expect(deckSegment(90, cropStatus("2026-03-01", 90, "2026-03-01")!)).toMatchObject({ from: "sowing", to: "growing", fraction: 0, stagesBefore: false });
  });
});
