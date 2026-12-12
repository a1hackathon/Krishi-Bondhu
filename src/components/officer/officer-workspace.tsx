"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, MessageCircle, Star, TriangleAlert, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { ChatSheet, dhakaDateKey, formatDhakaDay, formatDhakaTime, overlayClass } from "@/components/consult/consult-shared";
import {
  loadOfficerHomeAction, loadOfficerThreadsAction, type ConsultSectionResult,
} from "@/app/[locale]/consult-actions";
import {
  loadLocationOptionsAction, submitOfficerAlertAction, type ProfileActionState,
} from "@/app/[locale]/workspace-actions";
import type { ConsultationItem, OfficerSchedule, ThreadSummary } from "@/server/consult/consult";
import type { LocationData } from "@/server/location/types";

type SectionState<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "failed" };

/** Loads one officer section on mount; `retry` reloads it after a failure. */
function useSection<T>(load: () => Promise<ConsultSectionResult<T>>) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<SectionState<T>>({ status: "loading" });

  useEffect(() => {
    let active = true;
    load().then((res) => {
      if (!active) return;
      setState(res.ok ? { status: "ready", data: res.data } : { status: "failed" });
    });
    return () => {
      active = false;
    };
  }, [load, attempt]);

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  };
  return { state, retry };
}

function SectionError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("officer");
  return (
    <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive-soft p-5">
      <p className="font-medium">{t("loadFailed")}</p>
      <Button type="button" variant="outline" className="mt-3" onClick={onRetry}>{t("retry")}</Button>
    </div>
  );
}

function Loading() {
  const t = useTranslations("officer");
  return <p role="status" className="text-sm text-muted-foreground">{t("loading")}</p>;
}

function AppointmentRow({ item }: { item: ConsultationItem }) {
  const t = useTranslations("officer");
  const tc = useTranslations("consult");
  const locale = useLocale();
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="truncate font-medium">{item.counterpart?.fullName ?? t("farmerFallback")}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatDhakaTime(item.startsAt, locale)} · {item.callType === "CALL" ? tc("callType.CALL") : item.location}
        </p>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.reason}</p>
      </div>
      <span className="rounded-full bg-info-soft px-2.5 py-0.5 text-xs font-medium text-info">{tc("status.BOOKED")}</span>
    </li>
  );
}

const alertFieldClass =
  "h-11 w-full rounded-xl border border-input bg-field px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Submits an alert for admin confirmation. Nothing is published until an Admin confirms it. */
function IssueAlertDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("officer");
  const w = useTranslations("workspace");
  const locale = useLocale();
  const [location, setLocation] = useState<LocationData | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [upazilaId, setUpazilaId] = useState<number | null>(null);
  const [endsAt, setEndsAt] = useState("");
  const [outcome, setOutcome] = useState<ProfileActionState | null>(null);
  const [busy, startSubmit] = useTransition();

  useEffect(() => {
    let active = true;
    loadLocationOptionsAction().then((data) => { if (active) setLocation(data); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const upazilas = useMemo(
    () => (location && districtId ? location.upazilas.filter((u) => u.districtId === districtId) : []),
    [location, districtId],
  );
  const canSubmit = title.trim().length > 0 && body.trim().length > 0 && districtId !== null && !busy;

  function submit() {
    if (!districtId) return;
    const payload = {
      title: title.trim(),
      body: body.trim(),
      districtId,
      upazilaId,
      endsAt: endsAt ? new Date(endsAt).toISOString() : null,
    };
    startSubmit(async () => {
      const next = await submitOfficerAlertAction(payload, locale);
      setOutcome(next);
      if (next.ok) onClose();
    });
  }

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(92vw,30rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <DialogPrimitive.Title className="text-lg font-semibold">{t("alertTitle")}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={t("alertClose")}><X aria-hidden="true" /></Button>
            </DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Description className="mt-3 text-sm leading-6 text-muted-foreground">{t("alertHelp")}</DialogPrimitive.Description>
          <form className="mt-5 space-y-3" onSubmit={(event) => { event.preventDefault(); if (canSubmit) submit(); }}>
            <label className="block space-y-1.5 text-sm font-medium">
              {w("alertTitleLabel")}
              <input className={alertFieldClass} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} required />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              {w("alertBodyLabel")}
              <textarea className="min-h-24 w-full rounded-xl border border-input bg-field p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" maxLength={1000} value={body} onChange={(event) => setBody(event.target.value)} required />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-medium">
                {w("accountsFilterDistrict")}
                <select className={alertFieldClass} value={districtId ?? ""} required onChange={(event) => { setDistrictId(event.target.value ? Number(event.target.value) : null); setUpazilaId(null); }}>
                  <option value="">{w("chooseDistrict")}</option>
                  {location?.districts.map((district) => (
                    <option key={district.id} value={district.id}>{locale === "bn" ? district.bnName : district.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                {w("accountsFilterUpazila")}
                <select className={alertFieldClass} value={upazilaId ?? ""} disabled={!districtId} onChange={(event) => setUpazilaId(event.target.value ? Number(event.target.value) : null)}>
                  <option value="">{w("allUpazilas")}</option>
                  {upazilas.map((upazila) => (
                    <option key={upazila.id} value={upazila.id}>{locale === "bn" ? upazila.bnName : upazila.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1.5 text-sm font-medium">
              {w("alertEndsLabel")}
              <input type="datetime-local" className={alertFieldClass} value={endsAt} onChange={(event) => setEndsAt(event.target.value)} />
            </label>
            {outcome?.message && (
              <p role="status" className={`rounded-xl px-4 py-3 text-sm ${outcome.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"}`}>{outcome.message}</p>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="outline" disabled={busy}>{w("cancel")}</Button>
              </DialogPrimitive.Close>
              <Button type="submit" disabled={!canSubmit}>{busy ? w("loading") : w("alertSendForConfirmation")}</Button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Officer Home: today's count, the next 7 days, consulted farmers, rating placeholder, and today's roadmap. */
export function OfficerHome() {
  const t = useTranslations("officer");
  const { state, retry } = useSection(loadOfficerHomeAction);
  const [alertOpen, setAlertOpen] = useState(false);

  if (state.status === "loading") return <Loading />;
  if (state.status === "failed") return <SectionError onRetry={retry} />;
  const schedule: OfficerSchedule = state.data;
  const today = schedule.days[0]?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("todayCount")} value={schedule.todayCount} />
        <Stat label={t("weekCount")} value={schedule.weekCount} />
        <Stat label={t("consultedFarmers")} value={schedule.consultedFarmers} />
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <p className="text-sm text-muted-foreground">{t("rating")}</p>
          <p className="mt-2 flex items-center gap-2 text-sm font-medium"><Star aria-hidden="true" className="size-4 text-muted-foreground" />{t("noRatings")}</p>
        </div>
      </div>

      <section aria-labelledby="officer-roadmap" className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 id="officer-roadmap" className="font-semibold">{t("roadmapTitle")}</h3>
          <Button type="button" variant="outline" onClick={() => setAlertOpen(true)}>
            <TriangleAlert aria-hidden="true" className="text-warning-strong" />{t("issueAlert")}
          </Button>
        </div>
        {today.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noToday")}</p>
        ) : (
          <ul className="divide-y divide-border">{today.map((item) => <AppointmentRow key={item.id} item={item} />)}</ul>
        )}
      </section>

      {alertOpen && <IssueAlertDialog onClose={() => setAlertOpen(false)} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/** Officer Schedule: booked appointments for the next 7 days, grouped by Dhaka day. */
export function OfficerScheduleView() {
  const t = useTranslations("officer");
  const locale = useLocale();
  const { state, retry } = useSection(loadOfficerHomeAction);

  if (state.status === "loading") return <Loading />;
  if (state.status === "failed") return <SectionError onRetry={retry} />;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("scheduleSubtitle")}</p>
      {state.data.days.map((day) => (
        <section key={day.date} aria-label={formatDhakaDay(`${day.date}T12:00:00+06:00`, locale)} className="rounded-2xl border border-border bg-card shadow-sm">
          <h3 className="border-b border-border px-5 py-3 font-semibold">{formatDhakaDay(`${day.date}T12:00:00+06:00`, locale)}</h3>
          {day.items.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted-foreground">{t("noAppointments")}</p>
          ) : (
            <ul className="divide-y divide-border">{day.items.map((item) => <AppointmentRow key={item.id} item={item} />)}</ul>
          )}
        </section>
      ))}
    </div>
  );
}

/** Officer Messages: one row per farmer thread. Replies open the shared chat sheet. */
export function OfficerMessages() {
  const t = useTranslations("officer");
  const locale = useLocale();
  const { state, retry } = useSection(loadOfficerThreadsAction);
  const [chat, setChat] = useState<{ threadId: string; title: string } | null>(null);

  if (state.status === "loading") return <Loading />;
  if (state.status === "failed") return <SectionError onRetry={retry} />;
  const threads: ThreadSummary[] = state.data;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("messagesSubtitle")}</p>
      {threads.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">{t("noThreads")}</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-sm">
          {threads.map((thread) => {
            const name = thread.counterpart?.fullName ?? t("farmerFallback");
            return (
              <li key={thread.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate font-medium">{name}</p>
                  <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                    <MessageCircle aria-hidden="true" className="size-4 shrink-0" />
                    <span className="truncate">{thread.lastMessage ?? "—"}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDhakaDay(thread.lastMessageAt, locale)} · {formatDhakaTime(thread.lastMessageAt, locale)}</p>
                </div>
                <Button type="button" variant="outline" onClick={() => setChat({ threadId: thread.id, title: name })}>
                  <CalendarDays aria-hidden="true" className="hidden" />{t("reply")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {chat && <ChatSheet threadId={chat.threadId} title={chat.title} onClose={() => setChat(null)} />}
    </div>
  );
}

export { dhakaDateKey };
