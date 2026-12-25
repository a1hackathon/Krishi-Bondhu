import { describe, expect, it } from "vitest";
import type { ConsultationItem } from "@/server/consult/consult";
import { appointmentDue, splitAppointments } from "./appointments";

const now = Date.parse("2026-12-24T06:00:00Z");
const item = (id: string, startHours: number, status: ConsultationItem["status"] = "BOOKED"): ConsultationItem => ({
  id, status, callType: "CALL", location: null, reason: "", counterpart: null,
  startsAt: new Date(now + startHours * 3600_000).toISOString(),
  endsAt: new Date(now + startHours * 3600_000 + 1800_000).toISOString(),
});

describe("splitAppointments", () => {
  it("puts booked appointments starting within a day (and in progress) in today", () => {
    const { today, other } = splitAppointments(
      [item("tomorrow", 30), item("soon", 3), item("now", -0.2), item("past", -50), item("cancelled", 2, "CANCELLED"), item("later", 26)],
      now,
    );
    expect(today.map((i) => i.id)).toEqual(["now", "soon"]);
    expect(other.map((i) => i.id)).toEqual(["later", "tomorrow", "past"]);
  });
});

describe("appointmentDue", () => {
  it("formats date and time in Dhaka time with English AM/PM", () => {
    expect(appointmentDue("2026-12-24T07:39:00Z", "en")).toBe("24/12/2026 · 01:39 PM");
    expect(appointmentDue("2026-12-24T07:39:00Z", "bn")).toBe("২৪/১২/২০২৬ · ০১:৩৯ PM");
  });
});
