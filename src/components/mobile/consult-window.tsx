"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Heart, MapPin, MessageCircle, Phone, Stethoscope, createLucideIcon } from "lucide-react";
import { loadConsultAction, openThreadAction, setExpertFavoriteAction } from "@/app/[locale]/consult-actions";
import type { ConsultationItem, ExpertCard, Specialty } from "@/server/consult/consult";
import { ChatSheet, formatDhakaDay, formatDhakaTime } from "@/components/consult/consult-shared";
import { BookingDialog, CancelButton } from "@/components/farmer/farmer-consult";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { appointmentDue, splitAppointments } from "./appointments";
import { shortTimeParts } from "./short-time";
import { useReadAloud } from "@/components/voice/voice";

// shortcut: lucide-react 1.72 has no calendar-dot (added later); drop this for its CalendarDot when upgrading.
const CalendarDot = createLucideIcon("calendar-dot", [
  ["path", { d: "M16 5V2", key: "a" }],
  ["path", { d: "M21 11.675V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6.675", key: "b" }],
  ["path", { d: "M3 9h18", key: "c" }],
  ["path", { d: "M8 2v3", key: "d" }],
  ["circle", { cx: "18", cy: "18", r: "3", key: "e" }],
]);

type Data = { experts: ExpertCard[]; consultations: ConsultationItem[] };
type Filter = "all" | "active" | Specialty | "online" | "physical" | "favorites";
const filters: Filter[] = ["all", "active", "CROP_DOCTOR", "SOIL_FERTILIZER", "LIVESTOCK", "MARKET_ADVICE", "online", "physical", "favorites"];

type Cancel = { onDone: () => void; setNotice: (text: string) => void };

function useConsultData() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const load = useCallback(() => loadConsultAction().then((res) => {
    setNowMs(Date.now());
    setFailed(!res.ok);
    if (res.ok) setData(res.data);
  }), []);
  useEffect(() => { void load(); }, [load]);
  return { data, failed, nowMs, setData, reload: () => { setFailed(false); void load(); } };
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("consult");
  return (
    <div role="alert" className="rounded-2xl bg-destructive-soft p-5 text-center">
      <p className="text-sm font-medium">{t("loadFailed")}</p>
      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onRetry}>{t("retry")}</Button>
    </div>
  );
}

/** One appointment: when, the doctor, phone, place for a visit, the reason, and an Online/Physical badge. */
/** `cancel` (Appointments window only) adds Cancel booking to booked appointments that have not started. */
export function AppointmentCard({ item, nowMs, when, cancel, readable = false }: {
  item: ConsultationItem; nowMs: number; when: "countdown" | "due"; cancel?: Cancel;
  /** Double tap to hear it (the farmer app). */
  readable?: boolean;
}) {
  const read = useReadAloud();
  const t = useTranslations("consultMobile");
  const consult = useTranslations("consult");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en");
  const startMs = new Date(item.startsAt).getTime();
  let label: string;
  if (when === "countdown") {
    if (startMs <= nowMs) label = t("now");
    else {
      const [n, unit] = shortTimeParts(startMs - nowMs);
      label = t("after", { when: t(`unit_${unit}`, { count: n, n: number.format(n) }) });
    }
  } else {
    label = new Date(item.endsAt).getTime() <= nowMs ? t("done") : t("dueDate", { when: appointmentDue(item.startsAt, locale) });
  }

  return (
    <li {...(readable ? read(`appointment-${item.id}`) : {})} className="rounded-3xl bg-card p-5 shadow-[0_8px_24px_-18px_oklch(0.3_0.06_150/0.5)]">
      <p className="text-xs font-semibold text-primary">{label}</p>
      <div className="mt-1 flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-lg font-semibold">{item.counterpart?.fullName ?? consult("expertFallback")}</h3>
        <span className="shrink-0 rounded-full border border-primary px-3 py-1 text-xs font-semibold text-primary">
          {item.callType === "CALL" ? t("online") : t("physical")}
        </span>
      </div>
      {item.counterpart && (
        <p className="mt-2 flex items-center gap-2 text-sm"><Phone aria-hidden="true" className="size-4 shrink-0 text-primary" />{item.counterpart.phoneNumber}</p>
      )}
      {item.callType === "VISIT" && item.location && (
        <p className="mt-1.5 flex items-center gap-2 text-sm"><MapPin aria-hidden="true" className="size-4 shrink-0 text-primary" />{item.location}</p>
      )}
      {item.reason && (
        <blockquote className="mt-3 rounded-r-xl border-l-4 border-primary bg-primary-soft px-4 py-3">
          <p className="text-base font-bold">{t("reason")}</p>
          <p className="mt-0.5 text-sm leading-relaxed">{item.reason}</p>
        </blockquote>
      )}
      {cancel && <CancelButton consultation={item} nowMs={nowMs} onDone={cancel.onDone} setNotice={cancel.setNotice} />}
    </li>
  );
}

function TodaySection({ data, nowMs, cancel }: { data: Data | null; nowMs: number; cancel?: Cancel }) {
  const t = useTranslations("consultMobile");
  const today = data ? splitAppointments(data.consultations, nowMs).today : [];
  return (
    <section aria-labelledby="today-appointments">
      <h2 id="today-appointments" className="text-lg font-bold">{t("today")}</h2>
      {!data ? <Skeleton className="mt-3 h-36 w-full rounded-3xl" /> : today.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("noToday")}</p>
      ) : (
        <ul className="mt-3 space-y-3">{today.map((item) => <AppointmentCard key={item.id} item={item} nowMs={nowMs} when="countdown" cancel={cancel} readable />)}</ul>
      )}
    </section>
  );
}

/** The Consult tab: cover, today's appointments, and available experts to book or chat with. */
export function ConsultWindow({ onSeeAppointments }: { onSeeAppointments: () => void }) {
  const t = useTranslations("consultMobile");
  const consult = useTranslations("consult");
  const locale = useLocale();
  const { data, failed, nowMs, setData, reload } = useConsultData();
  const [filter, setFilter] = useState<Filter>("all");
  const [booking, setBooking] = useState<ExpertCard | null>(null);
  const [chat, setChat] = useState<{ threadId: string; title: string } | null>(null);
  const [chatPending, setChatPending] = useState(false);
  const read = useReadAloud();
  const [notice, setNotice] = useState("");

  const openChat = async (expert: ExpertCard) => {
    setChatPending(true);
    const res = await openThreadAction(expert.id, locale);
    setChatPending(false);
    if (res.ok) setChat({ threadId: res.data.threadId, title: expert.fullName });
    else setNotice(res.message ?? consult("chatUnavailable"));
  };
  const toggleFavorite = async (expert: ExpertCard) => {
    const next = !expert.favorite;
    const set = (favorite: boolean) => setData((d) => d && { ...d, experts: d.experts.map((e) => (e.id === expert.id ? { ...e, favorite } : e)) });
    set(next);
    const res = await setExpertFavoriteAction(expert.id, next);
    if (!res.ok) set(!next);
  };

  const experts = (data?.experts ?? []).filter((e) => {
    switch (filter) {
      case "all": return true;
      case "active": return e.availableNow;
      case "online": return e.modes.includes("CALL");
      case "physical": return e.modes.includes("VISIT");
      case "favorites": return e.favorite;
      default: return e.specialties.includes(filter);
    }
  });

  return (
    <div data-testid="mobile-consult" className="space-y-6">
      <header className="relative overflow-hidden rounded-3xl bg-primary px-6 pb-7 pt-6 text-primary-foreground">
        <Stethoscope aria-hidden="true" className="absolute -bottom-6 -right-5 size-36 rotate-[-18deg] opacity-15" />
        <span aria-hidden="true" className="grid size-11 place-items-center rounded-2xl bg-primary-foreground/15">
          <Stethoscope className="size-6" />
        </span>
        <h1 className="relative mt-4 max-w-[17rem] text-2xl font-bold leading-snug">{t("cover")}</h1>
      </header>

      {failed && !data ? <LoadError onRetry={reload} /> : (
        <>
          <div>
            <TodaySection data={data} nowMs={nowMs} />
            <Button type="button" variant="secondary" className="mt-3 w-full" onClick={onSeeAppointments}>{t("seeMore")}</Button>
          </div>

          <section aria-labelledby="available-experts">
            <h2 id="available-experts" className="text-lg font-bold">{t("availableExperts")}</h2>
            <div
              role="group"
              aria-label={consult("filterLabel")}
              className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-color:color-mix(in_oklch,var(--muted-foreground)_35%,transparent)_transparent] [scrollbar-width:thin]"
            >
              {filters.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={`h-9 shrink-0 rounded-full border px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${filter === value ? "border-primary bg-primary text-primary-foreground" : "border-primary/40 text-foreground hover:bg-primary/10"}`}
                >
                  {value === "online" || value === "physical" || value === "favorites" ? t(`filter_${value}`) : consult(`filter.${value}`)}
                </button>
              ))}
            </div>

            {notice && <p role="status" className="mt-2 text-sm text-destructive">{notice}</p>}

            {!data ? <Skeleton className="mt-3 h-44 w-full rounded-3xl" /> : experts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{data.experts.length === 0 ? consult("noExperts") : consult("noMatchingExperts")}</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {experts.map((expert) => (
                  <li key={expert.id} {...read(`expert-${expert.id}`)} className="rounded-3xl bg-card p-5 shadow-[0_8px_24px_-18px_oklch(0.3_0.06_150/0.5)]">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${expert.availableNow ? "bg-primary text-primary-foreground" : "bg-primary-soft text-primary"}`}>
                          {expert.availableNow ? consult("availableNow") : expert.slots[0] ? consult("nextSlot", { when: `${formatDhakaDay(expert.slots[0], locale)} · ${formatDhakaTime(expert.slots[0], locale)}` }) : consult("noSlots")}
                        </span>
                        <h3 className="mt-3 truncate text-lg font-semibold">{expert.fullName}</h3>
                        <p className="text-sm text-muted-foreground">{expert.title}</p>
                        <p className="mt-2 text-sm font-semibold">{expert.feeTaka === 0 ? consult("free") : consult("fee", { amount: expert.feeTaka })}</p>
                      </div>
                      <button
                        type="button"
                        aria-pressed={expert.favorite}
                        aria-label={expert.favorite ? t("unfavorite") : t("favorite")}
                        onClick={() => toggleFavorite(expert)}
                        className="-mr-2 -mt-1 grid size-11 shrink-0 place-items-center rounded-full outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Heart aria-hidden="true" className={`size-6 ${expert.favorite ? "fill-red-500 text-red-500" : "text-muted-foreground"}`} />
                      </button>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <Button type="button" variant="outline" className="h-11" disabled={chatPending} onClick={() => openChat(expert)}>
                        <MessageCircle aria-hidden="true" />{t("message")}
                      </Button>
                      <Button type="button" className="h-11" disabled={expert.slots.length === 0} onClick={() => setBooking(expert)}>
                        <CalendarDot aria-hidden="true" />{t("bookNow")}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {booking && (
        <BookingDialog
          expert={booking}
          locale={locale}
          onClose={() => setBooking(null)}
          onBooked={(message) => { setBooking(null); setNotice(message); reload(); }}
        />
      )}
      {chat && <ChatSheet threadId={chat.threadId} title={chat.title} onClose={() => setChat(null)} />}
    </div>
  );
}

/** Appointments window: today's appointments, then the others (upcoming with their date, past ones marked done). */
export function AppointmentsWindow() {
  const t = useTranslations("consultMobile");
  const { data, failed, nowMs, reload } = useConsultData();
  const [notice, setNotice] = useState<string | null>(null);
  const other = data ? splitAppointments(data.consultations, nowMs).other : [];
  if (failed && !data) return <LoadError onRetry={reload} />;
  const cancel: Cancel = { onDone: reload, setNotice };
  return (
    <div data-testid="mobile-appointments" className="space-y-6">
      {notice && <p role="status" className="rounded-2xl bg-primary-soft px-4 py-3 text-sm font-medium">{notice}</p>}
      <TodaySection data={data} nowMs={nowMs} cancel={cancel} />
      <section aria-labelledby="other-appointments">
        <h2 id="other-appointments" className="text-lg font-bold">{t("other")}</h2>
        {!data ? <Skeleton className="mt-3 h-36 w-full rounded-3xl" /> : other.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("noOther")}</p>
        ) : (
          <ul className="mt-3 space-y-3">{other.map((item) => <AppointmentCard key={item.id} item={item} nowMs={nowMs} when="due" cancel={cancel} readable />)}</ul>
        )}
      </section>
    </div>
  );
}
