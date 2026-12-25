"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarClock, CalendarDays, Siren, Stethoscope, Users, X } from "lucide-react";
import { AppointmentCard } from "@/components/mobile/consult-window";
import { fabClass } from "@/components/mobile/window-toolbar";
import { Skeleton } from "@/components/ui/skeleton";
import { SeverityPicker, type AlertSeverity } from "@/components/alert-severity";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { ChatSheet, dhakaDateKey, formatDhakaDay, formatDhakaTime, overlayClass } from "@/components/consult/consult-shared";
import {
  loadOfficerHomeAction, loadOfficerThreadsAction, type ConsultSectionResult,
} from "@/app/[locale]/consult-actions";
import {
  loadLocationOptionsAction, submitOfficerAlertAction, type ProfileActionState,
} from "@/app/[locale]/workspace-actions";
import type { OfficerSchedule, ThreadSummary } from "@/server/consult/consult";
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
  const [severity, setSeverity] = useState<AlertSeverity>("MEDIUM");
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
      severity,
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
            <SeverityPicker value={severity} onChange={setSeverity} />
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

const tileTones = {
  info: "bg-info-soft text-info",
  task: "bg-[oklch(0.935_0.06_275)] text-task dark:bg-[oklch(0.25_0.035_275)]",
  money: "bg-success-soft text-success",
} as const;

/** One number on Krishi Doctor Home: icon, value, label, in the soft tint of its feature. */
function Tile({ icon: Icon, value, label, tone }: { icon: typeof Users; value: number; label: string; tone: keyof typeof tileTones }) {
  const locale = useLocale();
  return (
    <div className={`rounded-3xl p-4 ${tileTones[tone]}`}>
      <Icon aria-hidden="true" className="size-5" />
      <dd className="mt-3 text-3xl font-bold leading-none tabular-nums">{value.toLocaleString(locale === "bn" ? "bn-BD" : "en-GB")}</dd>
      <dt className="mt-1.5 text-xs font-semibold leading-snug text-foreground/80">{label}</dt>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <Skeleton className="h-36 w-full rounded-3xl" />
      <div className="grid grid-cols-3 gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}</div>
      <Skeleton className="h-48 w-full rounded-3xl" />
    </div>
  );
}

/**
 * Krishi Doctor Home: a greeting cover with today's count, three numbers, today's appointments as cards, and the
 * Issue alert button as the FAB.
 */
export function OfficerHome({ name, onSeeSchedule }: { name: string; onSeeSchedule: () => void }) {
  const t = useTranslations("officer");
  const { state, retry } = useSection(loadOfficerHomeAction);
  const [alertOpen, setAlertOpen] = useState(false);
  const nowMs = useNow();

  if (state.status === "loading") return <HomeSkeleton />;
  if (state.status === "failed") return <SectionError onRetry={retry} />;
  const schedule: OfficerSchedule = state.data;
  const today = schedule.days[0]?.items ?? [];

  return (
    <div data-testid="officer-home" className="space-y-6">
      <header className="relative overflow-hidden rounded-3xl bg-primary px-6 pb-7 pt-6 text-primary-foreground">
        <Stethoscope aria-hidden="true" className="absolute -bottom-6 -right-5 size-36 rotate-[-18deg] opacity-15" />
        <p className="relative text-sm font-medium opacity-85">{t("hello", { name })}</p>
        <h2 className="relative mt-2 max-w-[17rem] text-2xl font-bold leading-snug">{t("todaySummary", { count: schedule.todayCount })}</h2>
      </header>

      <dl className="grid grid-cols-3 gap-3">
        <Tile icon={CalendarClock} value={schedule.todayCount} label={t("todayCount")} tone="info" />
        <Tile icon={CalendarDays} value={schedule.weekCount} label={t("weekCount")} tone="task" />
        <Tile icon={Users} value={schedule.consultedFarmers} label={t("consultedFarmers")} tone="money" />
      </dl>

      <section aria-labelledby="officer-today">
        <h2 id="officer-today" className="text-lg font-bold">{t("roadmapTitle")}</h2>
        {today.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("noToday")}</p>
        ) : (
          <ul className="mt-3 space-y-3">{today.map((item) => <AppointmentCard key={item.id} item={item} nowMs={nowMs} when="countdown" />)}</ul>
        )}
        <Button type="button" variant="secondary" className="mt-3 w-full" onClick={onSeeSchedule}>{t("seeSchedule")}</Button>
      </section>

      <button type="button" aria-label={t("issueAlert")} className={fabClass} onClick={() => setAlertOpen(true)}>
        <Siren aria-hidden="true" className="size-6" />
      </button>
      {alertOpen && <IssueAlertDialog onClose={() => setAlertOpen(false)} />}
    </div>
  );
}

/** Now, refreshed every minute so countdowns stay right. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function ListSkeleton() {
  return <div aria-hidden="true" className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 w-full rounded-3xl" />)}</div>;
}

/** Krishi Doctor Schedule: the next 7 days, each day a heading with its appointment cards; empty days stay short. */
export function OfficerScheduleView() {
  const t = useTranslations("officer");
  const locale = useLocale();
  const { state, retry } = useSection(loadOfficerHomeAction);
  const nowMs = useNow();

  if (state.status === "loading") return <ListSkeleton />;
  if (state.status === "failed") return <SectionError onRetry={retry} />;
  return (
    <div className="space-y-6">
      {state.data.days.map((day, index) => {
        const title = formatDhakaDay(`${day.date}T12:00:00+06:00`, locale);
        return (
          <section key={day.date} aria-label={title}>
            <h2 className="text-lg font-bold">{title}</h2>
            {day.items.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">{t("noAppointments")}</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {day.items.map((item) => <AppointmentCard key={item.id} item={item} nowMs={nowMs} when={index === 0 ? "countdown" : "due"} />)}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Krishi Doctor Messages: one card row per farmer, like the farmer app's Messages; tapping opens the chat. */
export function OfficerMessages() {
  const t = useTranslations("officer");
  const locale = useLocale();
  const { state, retry } = useSection(loadOfficerThreadsAction);
  const [chat, setChat] = useState<{ threadId: string; title: string } | null>(null);

  if (state.status === "loading") return <ListSkeleton />;
  if (state.status === "failed") return <SectionError onRetry={retry} />;
  const threads: ThreadSummary[] = state.data;

  return (
    <div className="space-y-4">
      {threads.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{t("noThreads")}</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-3xl bg-card shadow-[0_8px_24px_-18px_oklch(0.3_0.06_150/0.5)]">
          {threads.map((thread) => {
            const name = thread.counterpart?.fullName ?? t("farmerFallback");
            return (
              <li key={thread.id}>
                <button
                  type="button"
                  onClick={() => setChat({ threadId: thread.id, title: name })}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left outline-none transition-colors hover:bg-muted focus-visible:bg-muted"
                >
                  <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-lg font-bold text-primary-foreground">{name.trim().charAt(0)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-semibold">{name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{formatDhakaTime(thread.lastMessageAt, locale)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">{thread.lastMessage ?? "—"}</span>
                  </span>
                </button>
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
