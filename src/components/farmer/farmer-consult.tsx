"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, ChevronRight, Clock, MapPin, MessageCircle, Phone, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import {
  bookConsultationAction, cancelConsultationAction, loadConsultAction, openThreadAction,
} from "@/app/[locale]/consult-actions";
import {
  ChatSheet, dhakaDateKey, formatDhakaDay, formatDhakaTime, overlayClass,
} from "@/components/consult/consult-shared";
import type { ConsultationItem, ExpertCard, Specialty } from "@/server/consult/consult";
import { MicField } from "@/components/voice/voice";

const SPECIALTY_FILTERS: Specialty[] = ["CROP_DOCTOR", "SOIL_FERTILIZER", "LIVESTOCK", "MARKET_ADVICE"];
const REASON_MIN = 10;
const REASON_MAX = 300;

type Filter = "all" | "active" | Specialty;
type Data = { experts: ExpertCard[]; consultations: ConsultationItem[] };

function slotLabel(iso: string, locale: string) {
  return `${formatDhakaDay(iso, locale)} · ${formatDhakaTime(iso, locale)}`;
}

/** The next booking that has not ended yet, soonest first. */
function nextBooking(items: ConsultationItem[], nowMs: number): ConsultationItem | null {
  return items
    .filter((item) => item.status === "BOOKED" && new Date(item.endsAt).getTime() > nowMs)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0] ?? null;
}

function StatusBadge({ status }: { status: ConsultationItem["status"] }) {
  const t = useTranslations("consult");
  const tone = status === "BOOKED" ? "bg-info-soft text-info" : status === "COMPLETED" ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive";
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{t(`status.${status}`)}</span>;
}

export function FarmerConsult() {
  const t = useTranslations("consult");
  const locale = useLocale();
  const [data, setData] = useState<Data | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [nowMs, setNowMs] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [booking, setBooking] = useState<ExpertCard | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [chat, setChat] = useState<{ threadId: string; title: string } | null>(null);
  const [chatPendingId, setChatPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  async function load() {
    const res = await loadConsultAction();
    setNowMs(Date.now());
    if (res.ok) {
      setData(res.data);
      setLoadFailed(false);
    } else {
      setLoadFailed(true);
    }
  }

  useEffect(() => {
    let active = true;
    loadConsultAction().then((res) => {
      if (!active) return;
      setNowMs(Date.now());
      if (res.ok) setData(res.data);
      else setLoadFailed(true);
    });
    return () => {
      active = false;
    };
  }, []);

  async function openChat(expert: ExpertCard) {
    setChatPendingId(expert.id);
    setNotice("");
    const res = await openThreadAction(expert.id, locale);
    setChatPendingId(null);
    if (res.ok) setChat({ threadId: res.data.threadId, title: expert.fullName });
    else setNotice(res.message ?? t("chatUnavailable"));
  }

  if (loadFailed && !data) {
    return <SectionError onRetry={() => { setLoadFailed(false); load(); }} />;
  }
  if (!data) return <p className="text-sm text-muted-foreground" role="status">{t("loading")}</p>;

  const experts = data.experts.filter((expert) => {
    if (filter === "all") return true;
    if (filter === "active") return expert.availableNow;
    return expert.specialties.includes(filter);
  });
  const reminder = nextBooking(data.consultations, nowMs);
  const todayKey = dhakaDateKey(nowMs);

  return (
    <section data-testid="farmer-consult" className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">{t("title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

      <div role="group" aria-label={t("filterLabel")} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {(["all", "active", ...SPECIALTY_FILTERS] as Filter[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition ${filter === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}
          >
            {t(`filter.${value}`)}
          </button>
        ))}
      </div>

      {notice && <p role="status" className="text-sm text-destructive">{notice}</p>}

      {reminder && (
        <section aria-labelledby="consult-reminder" className="rounded-3xl border border-primary/30 bg-primary-soft p-5 shadow-sm">
          <p id="consult-reminder" className="text-sm font-semibold text-primary">
            {t("reminder")}
            {dhakaDateKey(reminder.startsAt) === todayKey && <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{t("today")}</span>}
          </p>
          <p className="mt-2 text-lg font-semibold">{reminder.counterpart?.fullName ?? t("expertFallback")}</p>
          <p className="text-sm text-muted-foreground">{slotLabel(reminder.startsAt, locale)} · {formatDhakaTime(reminder.endsAt, locale)}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm">
            {reminder.callType === "CALL" ? t("callType.CALL") : `${t("callType.VISIT")}: ${reminder.location ?? ""}`}
          </p>
          {reminder.counterpart && (
            <p className="mt-1 flex items-center gap-1.5 text-sm"><Phone aria-hidden="true" className="size-4" />{reminder.counterpart.phoneNumber}</p>
          )}
          <p className="mt-2 text-sm">{reminder.reason}</p>
          <CancelButton consultation={reminder} nowMs={nowMs} onDone={load} setNotice={setNotice} />
        </section>
      )}

      <div>
        <h3 className="mb-3 text-base font-semibold">{t("availableExperts")}</h3>
        {data.experts.length === 0 ? (
          <EmptyCard text={t("noExperts")} />
        ) : experts.length === 0 ? (
          <EmptyCard text={t("noMatchingExperts")} />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {experts.map((expert) => (
              <li key={expert.id} className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary-soft font-semibold text-primary">{expert.fullName.charAt(0)}</span>
                  <div className="min-w-0 flex-1">
                    <h4 className="truncate font-semibold">{expert.fullName}</h4>
                    <p className="text-sm text-muted-foreground">{expert.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{expert.specialties.map((code) => t(`specialty.${code}`)).join(" · ")}</p>
                  </div>
                  <div className="shrink-0 text-right text-sm">
                    <p className="font-semibold">{expert.feeTaka === 0 ? t("free") : t("fee", { amount: expert.feeTaka })}</p>
                    <p className={expert.availableNow ? "text-xs font-medium text-success" : "text-xs text-muted-foreground"}>
                      {expert.availableNow ? t("availableNow") : expert.slots[0] ? t("nextSlot", { when: slotLabel(expert.slots[0], locale) }) : t("noSlots")}
                    </p>
                  </div>
                </div>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => openChat(expert)} disabled={chatPendingId !== null}>
                    <MessageCircle aria-hidden="true" />{t("chat")}
                  </Button>
                  <Button type="button" onClick={() => setBooking(expert)} disabled={expert.slots.length === 0}>
                    <CalendarDays aria-hidden="true" />{t("bookCall")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <button
        type="button"
        onClick={() => setHistoryOpen(true)}
        className="flex min-h-12 w-full items-center justify-between rounded-2xl border border-border bg-card px-5 text-left text-sm font-medium transition hover:bg-muted"
      >
        {t("pastConsultations")}
        <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
      </button>

      {booking && (
        <BookingDialog
          expert={booking}
          locale={locale}
          onClose={() => setBooking(null)}
          onBooked={async (message) => {
            setBooking(null);
            setNotice(message);
            await load();
          }}
        />
      )}
      {historyOpen && (
        <HistoryDialog
          items={data.consultations}
          nowMs={nowMs}
          locale={locale}
          onClose={() => setHistoryOpen(false)}
          onChanged={load}
          setNotice={setNotice}
        />
      )}
      {chat && <ChatSheet threadId={chat.threadId} title={chat.title} onClose={() => setChat(null)} />}
    </section>
  );
}

function SectionError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("consult");
  return (
    <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive-soft p-5">
      <p className="font-medium">{t("loadFailed")}</p>
      <Button type="button" variant="outline" className="mt-3" onClick={onRetry}>{t("retry")}</Button>
    </div>
  );
}

function EmptyCard({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">{text}</p>;
}

export function CancelButton({ consultation, nowMs, onDone, setNotice }: { consultation: ConsultationItem; nowMs: number; onDone: () => void; setNotice: (text: string) => void }) {
  const t = useTranslations("consult");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  if (consultation.status !== "BOOKED" || new Date(consultation.startsAt).getTime() <= nowMs) return null;
  return (
    <Button
      type="button"
      variant="outline"
      className="mt-4"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(t("cancelConfirm"))) return;
        startTransition(async () => {
          const res = await cancelConsultationAction(consultation.id, locale);
          setNotice(res.message);
          await onDone();
        });
      }}
    >
      {pending ? t("cancelling") : t("cancelMeeting")}
    </Button>
  );
}

function BookingDialog({
  expert,
  locale,
  onClose,
  onBooked,
}: {
  expert: ExpertCard;
  locale: string;
  onClose: () => void;
  onBooked: (message: string) => void | Promise<void>;
}) {
  const t = useTranslations("consult");
  const callId = useId();
  const reasonId = useId();
  const [slot, setSlot] = useState(expert.slots[0] ?? "");
  const [callType, setCallType] = useState<"CALL" | "VISIT">(expert.modes[0] ?? "CALL");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const reasonLength = reason.trim().length;
  const valid = Boolean(slot) && reasonLength >= REASON_MIN && reasonLength <= REASON_MAX;

  function submit() {
    if (!valid) return setError(t("invalidBooking"));
    setError("");
    startTransition(async () => {
      const res = await bookConsultationAction({
        officerId: expert.id,
        startsAt: slot,
        callType,
        reason: reason.trim(),
      }, locale);
      if (res.ok) await onBooked(res.message);
      else setError(res.message);
    });
  }

  // Group the bookable slots by Dhaka day so long lists stay readable.
  const groups = new Map<string, string[]>();
  for (const iso of expert.slots) {
    const key = dhakaDateKey(iso);
    groups.set(key, [...(groups.get(key) ?? []), iso]);
  }
  const [day, setDay] = useState(() => (expert.slots[0] ? dhakaDateKey(expert.slots[0]) : ""));
  const daySlots = groups.get(day) ?? [];

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[90vh] overflow-y-auto rounded-t-3xl border-t border-border bg-card p-6 shadow-2xl focus:outline-none sm:inset-x-auto sm:left-1/2 sm:w-[min(92vw,32rem)] sm:-translate-x-1/2 sm:rounded-3xl sm:border">
          <div className="flex items-start justify-between gap-3">
            <div>
              <DialogPrimitive.Title className="text-lg font-semibold">{t("bookingTitle", { name: expert.fullName })}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">{t("bookingHelp")}</DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={t("close")}><X aria-hidden="true" /></Button>
            </DialogPrimitive.Close>
          </div>

          <div className="mt-5 space-y-5">
            <section aria-label={t("availability")} className="rounded-2xl bg-primary-soft/60 p-4">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-primary"><Clock aria-hidden="true" className="size-4" />{t("availability")}</p>
              <ul className="mt-1.5 space-y-0.5 text-sm">
                {availabilityLines(expert.hours, locale).map((line) => <li key={line}>{line}</li>)}
              </ul>
            </section>

            {groups.size === 0 ? (
              <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{t("noSlots")}</p>
            ) : (
              <>
                <fieldset>
                  <legend className="text-sm font-medium">{t("chooseDay")}</legend>
                  <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
                    {Array.from(groups.entries()).map(([key, starts]) => (
                      <button key={key} type="button" aria-pressed={day === key}
                        onClick={() => { setDay(key); setSlot(starts[0]); }}
                        className={`shrink-0 rounded-2xl border px-3 py-2 text-center text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${day === key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}>
                        <span className="block font-semibold">{formatDhakaDay(starts[0], locale)}</span>
                        <span className="block text-xs opacity-80">{t("slotCount", { count: starts.length })}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="text-sm font-medium">{t("chooseSlot")}</legend>
                  <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {daySlots.map((iso) => (
                      <button key={iso} type="button" aria-pressed={slot === iso} onClick={() => setSlot(iso)}
                        className={`min-h-11 rounded-xl border text-sm font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring ${slot === iso ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}>
                        {formatDhakaTime(iso, locale)}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{t("timeZoneNote")}</p>
                </fieldset>
              </>
            )}

            <fieldset>
              <legend className="text-sm font-medium">{t("callTypeLabel")}</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {expert.modes.map((value) => (
                  <label key={value} className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium ${callType === value ? "border-primary bg-primary-soft text-primary" : "border-border"}`}>
                    <input type="radio" name={callId} value={value} checked={callType === value} onChange={() => setCallType(value)} className="sr-only" />
                    {value === "CALL" ? <Phone aria-hidden="true" className="size-4" /> : <MapPin aria-hidden="true" className="size-4" />}
                    {t(`callType.${value}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            {callType === "VISIT" && expert.office && (
              <div className="flex items-start gap-2 rounded-2xl bg-muted p-3 text-sm">
                <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                <p><span className="font-semibold">{t("visitAt")}</span> {expert.office}</p>
              </div>
            )}

            <div>
              <label htmlFor={reasonId} className="text-sm font-medium">{t("reasonLabel")}</label>
              <MicField multiline className="mt-1"><textarea id={reasonId} value={reason} maxLength={REASON_MAX} rows={3} onChange={(event) => setReason(event.target.value)} className="w-full rounded-xl border border-input bg-field p-3 text-sm" /></MicField>
              <p className="mt-1 text-xs text-muted-foreground">{t("reasonHelp", { min: REASON_MIN, max: REASON_MAX, count: reasonLength })}</p>
            </div>

            {expert.feeTaka > 0 && <p className="text-sm text-muted-foreground">{t("feeNotice", { amount: expert.feeTaka })}</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>{t("close")}</Button>
              <Button type="button" onClick={submit} disabled={pending || !valid}>{pending ? t("booking") : t("confirmBooking")}</Button>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function HistoryDialog({
  items,
  nowMs,
  locale,
  onClose,
  onChanged,
  setNotice,
}: {
  items: ConsultationItem[];
  nowMs: number;
  locale: string;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
  setNotice: (text: string) => void;
}) {
  const t = useTranslations("consult");
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col rounded-t-3xl border-t border-border bg-card p-5 shadow-2xl focus:outline-none sm:inset-x-auto sm:left-1/2 sm:w-[min(92vw,36rem)] sm:-translate-x-1/2 sm:rounded-3xl sm:border">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
            <DialogPrimitive.Title className="text-lg font-semibold">{t("historyTitle")}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={t("close")}><X aria-hidden="true" /></Button>
            </DialogPrimitive.Close>
          </div>
          <div className="mt-3 flex-1 overflow-y-auto">
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("historyEmpty")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {items.map((item) => {
                  const status: ConsultationItem["status"] = item.status === "BOOKED" && new Date(item.endsAt).getTime() <= nowMs ? "COMPLETED" : item.status;
                  return (
                    <li key={item.id} className="space-y-1 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium">{item.counterpart?.fullName ?? t("expertFallback")}</p>
                        <StatusBadge status={status} />
                      </div>
                      <p className="text-sm text-muted-foreground">{slotLabel(item.startsAt, locale)} · {item.callType === "CALL" ? t("callType.CALL") : item.location}</p>
                      <p className="text-sm">{item.reason}</p>
                      <CancelButton consultation={item} nowMs={nowMs} onDone={onChanged} setNotice={setNotice} />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export { BookingDialog, StatusBadge, EmptyCard, SectionError };

/** "Sun – Thu: 9:00 AM – 1:00 PM" lines from weekly windows; days with the same hours are joined. */
export function availabilityLines(hours: { weekday: number; startMinute: number; endMinute: number }[], locale: string): string[] {
  const dayName = (weekday: number) => new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 4 + weekday)));
  const time = (minute: number) => new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 1, 0, minute)));
  const byHours = new Map<string, number[]>();
  for (const window of hours) {
    const key = `${time(window.startMinute)} – ${time(window.endMinute)}`;
    byHours.set(key, [...(byHours.get(key) ?? []), window.weekday]);
  }
  return Array.from(byHours.entries()).map(([range, days]) => {
    const sorted = [...new Set(days)].sort((a, b) => a - b);
    const consecutive = sorted.length > 2 && sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
    const names = consecutive ? `${dayName(sorted[0])} – ${dayName(sorted[sorted.length - 1])}` : sorted.map(dayName).join(", ");
    return `${names}: ${range}`;
  });
}
