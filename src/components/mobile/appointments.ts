import type { ConsultationItem } from "@/server/consult/consult";

const DAY_MS = 86400_000;

/**
 * Today's appointments: booked, not over yet, and starting within a day (soonest first).
 * Other: the rest except cancelled ones — upcoming soonest first, then past ones newest first.
 */
export function splitAppointments(items: ConsultationItem[], nowMs: number): { today: ConsultationItem[]; other: ConsultationItem[] } {
  const start = (item: ConsultationItem) => new Date(item.startsAt).getTime();
  const isToday = (item: ConsultationItem) =>
    item.status === "BOOKED" && new Date(item.endsAt).getTime() > nowMs && start(item) - nowMs < DAY_MS;
  const today = items.filter(isToday).sort((a, b) => start(a) - start(b));
  const rest = items.filter((item) => item.status !== "CANCELLED" && !isToday(item));
  const upcoming = rest.filter((item) => start(item) > nowMs).sort((a, b) => start(a) - start(b));
  const past = rest.filter((item) => start(item) <= nowMs).sort((a, b) => start(b) - start(a));
  return { today, other: [...upcoming, ...past] };
}

/** "24/12/2026 · 01:39 PM" in Bangladesh time; Bangla digits for bn, AM/PM always in English. */
export function appointmentDue(iso: string, locale: string): string {
  const at = new Date(iso);
  const timeZone = "Asia/Dhaka";
  const date = at.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone });
  const time = at.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone });
  const text = `${date} · ${time}`;
  return locale === "bn" ? text.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]) : text;
}
