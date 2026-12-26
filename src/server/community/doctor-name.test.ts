import { describe, expect, it } from "vitest";

import { doctorName, summarize } from "./community";

describe("Krishi Doctor names in Community", () => {
  it("adds Dr. or ডা. once", () => {
    expect(doctorName("Sabrina Haque")).toBe("Dr. Sabrina Haque");
    expect(doctorName("সাবরিনা হক")).toBe("ডা. সাবরিনা হক");
    expect(doctorName("ডা. সাবরিনা হক")).toBe("ডা. সাবরিনা হক");
    expect(doctorName("dr Rahim")).toBe("dr Rahim");
  });

  it("leaves farmers' names alone", () => {
    expect(summarize({ id: "a", fullName: "আব্দুল মালেক", isExpert: false }).fullName).toBe("আব্দুল মালেক");
    expect(summarize({ id: "b", fullName: "তানভীর আহমেদ", isExpert: true }).fullName).toBe("ডা. তানভীর আহমেদ");
  });
});
