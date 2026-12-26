import { describe, expect, it } from "vitest";

import { seasonalGuides } from "./crop-guides";

const ids = (date: string) => seasonalGuides(new Date(`${date}T06:00:00Z`)).map(({ guide, startsInDays }) => `${guide.title.en.split(" ")[0]}:${startsInDays}`);

describe("seasonal crop guides", () => {
  it("shows Boro, potato and onion in late December, and jute as coming up", () => {
    expect(ids("2026-12-26")).toEqual(["Boro:0", "Potato:0", "Onion:0", "Jute:79"]);
  });
  it("handles windows that wrap past December (Boro in early February)", () => {
    expect(ids("2027-02-10")).toEqual(["Boro:0", "Jute:33"]);
  });
  it("shows jute as in season in April", () => {
    expect(ids("2027-04-01")[0]).toBe("Jute:0");
  });
});
