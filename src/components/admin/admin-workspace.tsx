"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import {
  confirmAlertAction,
  completeAlertAction,
  issueAlertAction,
  loadAccountListAction,
  loadAdminHomeAction,
  loadAlertListAction,
  loadLocationOptionsAction,
  loadOpenReportCountAction,
  loadPendingAlertCountAction,
  loadReportListAction,
  loadReportPreviewAction,
  moderateAccountAction,
  resolveReportAction,
  type ProfileActionState,
  type ReportPreviewPayload,
} from "@/app/[locale]/workspace-actions";
import type { ReportListPage, ReportRow } from "@/server/admin-reports";

type ModerationAction = "WARN" | "BAN" | "UNBAN";
type PendingModeration = { userId: string; name: string; action: ModerationAction };
import type { AccountListPage, AccountListRole, AccountListRow, AdminHomeMetrics, AdminActivityItem } from "@/server/admin-workspace";
import type { AlertListPage, AlertRow, AlertScope } from "@/server/admin-alerts";
import type { LocationData } from "@/server/location/types";
import { Activity, Flag, Hourglass, ShieldCheck, Users } from "lucide-react";
import { FeatureCard, StatTile, type FeatureTone } from "@/components/feature-card";
import { SeverityBadge, SeverityPicker, type AlertSeverity } from "@/components/alert-severity";

type HomeData = { metrics: AdminHomeMetrics; activity: AdminActivityItem[] };

type Translator = (key: string, values?: Record<string, string>) => string;

function moderationTitle(action: ModerationAction, name: string, t: Translator) {
  if (action === "WARN") return t("warnTitle", { name });
  if (action === "BAN") return t("banTitle", { name });
  return t("restoreTitle", { name });
}

function moderationConfirmLabel(action: ModerationAction, t: Translator) {
  if (action === "WARN") return t("actionWarn");
  if (action === "BAN") return t("actionBan");
  return t("actionRestore");
}

const selectClass =
  "h-11 w-full rounded-xl border border-input bg-field px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function AdminHome() {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const [data, setData] = useState<HomeData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadAdminHomeAction()
      .then((result) => { if (active) { if (result) setData(result); else setFailed(true); } })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  if (failed) return <p role="alert" className="rounded-xl bg-destructive-soft px-4 py-3 text-sm text-destructive">{t("adminHomeLoadFailed")}</p>;
  if (!data) return <p className="text-sm text-muted-foreground">{t("loading")}</p>;

  const metrics = [
    { label: t("metricFarmers"), value: data.metrics.farmerCount, icon: Users, tone: "primary" },
    { label: t("metricVerifiedOfficers"), value: data.metrics.verifiedOfficerCount, icon: ShieldCheck, tone: "info" },
    // Queues that need the admin turn amber while anything is waiting.
    { label: t("metricPendingOfficers"), value: data.metrics.pendingOfficerCount, icon: Hourglass, tone: data.metrics.pendingOfficerCount > 0 ? "warning" : "task" },
    { label: t("metricOpenReports"), value: data.metrics.openReportCount, icon: Flag, tone: data.metrics.openReportCount > 0 ? "warning" : "money" },
  ] satisfies { label: string; value: number; icon: typeof Users; tone: FeatureTone }[];

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map((metric) => (
          <StatTile key={metric.label} label={metric.label} value={metric.value.toLocaleString(locale === "bn" ? "bn-BD" : "en-GB")} icon={metric.icon} tone={metric.tone} />
        ))}
      </dl>
      <FeatureCard title={t("recentActivity")} icon={Activity} tone="info" headingId="admin-activity-heading">
        {data.activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noActivity")}</p>
        ) : (
          <ul className="-mx-5 -my-5 divide-y divide-border sm:-mx-6 sm:-my-6">
            {data.activity.map((item, index) => (
              <li key={`${item.kind}-${item.occurredAt}-${index}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 sm:px-6 text-sm">
                <span>{item.kind === "ACCOUNT_CREATED" ? t("activityAccountCreated") : t("activityReportOpened")}{item.subjectName ? `: ${item.subjectName}` : ""}</span>
                <time dateTime={item.occurredAt} className="text-muted-foreground">{new Date(item.occurredAt).toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB")}</time>
              </li>
            ))}
          </ul>
        )}
      </FeatureCard>
    </div>
  );
}

export function AccountDirectory({ role }: { role: AccountListRole }) {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const [location, setLocation] = useState<LocationData | null>(null);
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [upazilaId, setUpazilaId] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<AccountListPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState<PendingModeration | null>(null);
  const [note, setNote] = useState("");
  const [moderationResult, setModerationResult] = useState<ProfileActionState | null>(null);
  const [moderating, startModeration] = useTransition();

  useEffect(() => {
    let active = true;
    loadLocationOptionsAction().then((data) => { if (active) setLocation(data); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    loadAccountListAction({ role, districtId, upazilaId, page })
      .then((list) => {
        if (!active) return;
        if (list) {
          setResult(list);
          setFailed(false);
        } else {
          setFailed(true);
        }
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [role, districtId, upazilaId, page, reloadKey]);

  function openModeration(account: AccountListRow, action: ModerationAction) {
    setPending({ userId: account.id, name: account.fullName, action });
    setNote("");
    setModerationResult(null);
  }

  function confirmModeration() {
    if (!pending) return;
    const trimmed = note.trim();
    const current = pending;
    startModeration(async () => {
      const outcome = await moderateAccountAction({ userId: current.userId, action: current.action, note: trimmed }, locale);
      setModerationResult(outcome);
      if (outcome.ok) {
        setPending(null);
        setNote("");
        setReloadKey((key) => key + 1);
      }
    });
  }

  const upazilas = useMemo(
    () => (location && districtId ? location.upazilas.filter((u) => u.districtId === districtId) : []),
    [location, districtId],
  );
  const pageSize = result?.pageSize ?? 20;
  const pageCount = result ? Math.max(1, Math.ceil(result.total / pageSize)) : 1;
  const numberLocale = locale === "bn" ? "bn-BD" : "en-GB";

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium">
          {t("accountsFilterDistrict")}
          <select
            className={selectClass}
            value={districtId ?? ""}
            onChange={(event) => { setDistrictId(event.target.value ? Number(event.target.value) : null); setUpazilaId(null); setPage(0); }}
          >
            <option value="">{t("allDistricts")}</option>
            {location?.districts.map((district) => (
              <option key={district.id} value={district.id}>{locale === "bn" ? district.bnName : district.name}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          {t("accountsFilterUpazila")}
          <select
            className={selectClass}
            value={upazilaId ?? ""}
            disabled={!districtId}
            onChange={(event) => { setUpazilaId(event.target.value ? Number(event.target.value) : null); setPage(0); }}
          >
            <option value="">{t("allUpazilas")}</option>
            {upazilas.map((upazila) => (
              <option key={upazila.id} value={upazila.id}>{locale === "bn" ? upazila.bnName : upazila.name}</option>
            ))}
          </select>
        </label>
      </div>

      {moderationResult?.message && (
        <p role="status" className={`rounded-xl px-4 py-3 text-sm ${moderationResult.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"}`}>{moderationResult.message}</p>
      )}
      {failed && <p role="alert" className="rounded-xl bg-destructive-soft px-4 py-3 text-sm text-destructive">{t("accountsLoadFailed")}</p>}
      {!failed && result === null && <p className="text-sm text-muted-foreground">{t("loading")}</p>}

      {result && !failed && (
        result.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noAccounts")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border">
            {result.rows.map((account) => {
              const isPending = pending?.userId === account.id;
              return (
                <li key={account.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{account.fullName}</p>
                      <p className="text-sm text-muted-foreground">
                        {account.phoneNumber}
                        {account.upazilaName ? ` · ${account.upazilaName}` : ""}
                        {account.districtName ? `, ${account.districtName}` : ""}
                      </p>
                      <p className={`text-xs ${account.warningCount > 0 ? "font-medium text-warning-strong" : "text-muted-foreground"}`}>{t("warningCount", { count: account.warningCount.toLocaleString(numberLocale) })}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {account.role === "OFFICER" && (
                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${account.verified ? "bg-success-soft text-success" : "bg-warning-soft text-warning-strong"}`}>
                          {account.verified ? t("badgeVerified") : t("badgePending")}
                        </span>
                      )}
                      {account.banned && (
                        <span className="rounded-full bg-destructive-soft px-3 py-1 text-xs font-medium text-destructive">{t("badgeBanned")}</span>
                      )}
                      <Button type="button" variant="outline" size="sm" disabled={moderating} onClick={() => openModeration(account, "WARN")}>{t("actionWarn")}</Button>
                      {account.banned ? (
                        <Button type="button" variant="outline" size="sm" disabled={moderating} onClick={() => openModeration(account, "UNBAN")}>{t("actionRestore")}</Button>
                      ) : (
                        <Button type="button" variant="destructive" size="sm" disabled={moderating} onClick={() => openModeration(account, "BAN")}>{t("actionBan")}</Button>
                      )}
                    </div>
                  </div>
                  {isPending && pending && (
                    <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4">
                      <p className="text-sm font-medium">{moderationTitle(pending.action, pending.name, t)}</p>
                      <label className="block space-y-1.5 text-sm font-medium">
                        {t("moderationNoteLabel")}
                        <textarea
                          className="min-h-20 w-full rounded-xl border border-input bg-field p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          maxLength={300}
                          value={note}
                          onChange={(event) => setNote(event.target.value)}
                          required
                        />
                      </label>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button type="button" variant="outline" disabled={moderating} onClick={() => setPending(null)}>{t("cancel")}</Button>
                        <Button
                          type="button"
                          variant={pending.action === "BAN" ? "destructive" : "default"}
                          disabled={moderating || note.trim().length === 0}
                          onClick={confirmModeration}
                        >
                          {moderating ? t("loading") : moderationConfirmLabel(pending.action, t)}
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )
      )}

      {result && !failed && result.total > pageSize && (
        <nav className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>{t("previousPage")}</Button>
          <p className="text-sm text-muted-foreground">{t("pageOf", { page: (page + 1).toLocaleString(numberLocale), pages: pageCount.toLocaleString(numberLocale) })}</p>
          <Button type="button" variant="outline" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => current + 1)}>{t("nextPage")}</Button>
        </nav>
      )}
    </div>
  );
}

type AlertDraft = { title: string; body: string; districtId: number | null; upazilaId: number | null; endsAt: string; severity: AlertSeverity };
const emptyDraft: AlertDraft = { title: "", body: "", districtId: null, upazilaId: null, endsAt: "", severity: "MEDIUM" };

export function AlertDirectory() {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const numberLocale = locale === "bn" ? "bn-BD" : "en-GB";
  const [location, setLocation] = useState<LocationData | null>(null);
  const [scope, setScope] = useState<AlertScope>("ONGOING");
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [upazilaId, setUpazilaId] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<AlertListPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [composing, setComposing] = useState(false);
  const [doneTarget, setDoneTarget] = useState<string | null>(null);
  const [draft, setDraft] = useState<AlertDraft>(emptyDraft);
  const [outcome, setOutcome] = useState<ProfileActionState | null>(null);
  const [busy, startAction] = useTransition();

  useEffect(() => {
    let active = true;
    loadLocationOptionsAction().then((data) => { if (active) setLocation(data); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    loadPendingAlertCountAction()
      .then((count) => { if (active) setPendingCount(count); })
      .catch(() => {});
    return () => { active = false; };
  }, [reloadKey]);

  useEffect(() => {
    let active = true;
    loadAlertListAction({ scope, districtId, upazilaId, page })
      .then((list) => {
        if (!active) return;
        if (list) { setResult(list); setFailed(false); } else { setFailed(true); }
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [scope, districtId, upazilaId, page, reloadKey]);

  const upazilas = useMemo(
    () => (location && draft.districtId ? location.upazilas.filter((u) => u.districtId === draft.districtId) : []),
    [location, draft.districtId],
  );
  const filterUpazilas = useMemo(
    () => (location && districtId ? location.upazilas.filter((u) => u.districtId === districtId) : []),
    [location, districtId],
  );
  const pageSize = result?.pageSize ?? 20;
  const pageCount = result ? Math.max(1, Math.ceil(result.total / pageSize)) : 1;

  function refresh() { setReloadKey((key) => key + 1); }

  function runAction(run: () => Promise<ProfileActionState>, after?: () => void) {
    startAction(async () => {
      const next = await run();
      setOutcome(next);
      if (next.ok) { after?.(); refresh(); }
    });
  }

  function submitDraft() {
    if (!draft.districtId) return;
    const payload = {
      title: draft.title.trim(),
      body: draft.body.trim(),
      districtId: draft.districtId,
      upazilaId: draft.upazilaId,
      endsAt: draft.endsAt ? new Date(draft.endsAt).toISOString() : null,
      severity: draft.severity,
    };
    runAction(() => issueAlertAction(payload, locale), () => { setComposing(false); setDraft(emptyDraft); });
  }

  const canSubmit = draft.title.trim().length > 0 && draft.body.trim().length > 0 && draft.districtId !== null && !busy;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm font-medium">
          {pendingCount === null ? "" : t("alertsNeedConfirmation", { count: pendingCount.toLocaleString(numberLocale) })}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={scope === "ONGOING" ? "default" : "outline"} size="sm" onClick={() => { setScope("ONGOING"); setPage(0); }}>{t("ongoingAlerts")}</Button>
          <Button type="button" variant={scope === "PAST" ? "default" : "outline"} size="sm" onClick={() => { setScope("PAST"); setPage(0); }}>{t("previousAlerts")}</Button>
          <Button type="button" size="sm" onClick={() => { setComposing((open) => !open); setOutcome(null); }}>{t("newAlert")}</Button>
        </div>
      </div>

      {composing && (
        <form
          className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4"
          onSubmit={(event) => { event.preventDefault(); if (canSubmit) submitDraft(); }}
        >
          <label className="block space-y-1.5 text-sm font-medium">
            {t("alertTitleLabel")}
            <input className={selectClass} maxLength={120} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} required />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            {t("alertBodyLabel")}
            <textarea className="min-h-24 w-full rounded-xl border border-input bg-field p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" maxLength={1000} value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} required />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium">
              {t("accountsFilterDistrict")}
              <select className={selectClass} value={draft.districtId ?? ""} required onChange={(event) => setDraft({ ...draft, districtId: event.target.value ? Number(event.target.value) : null, upazilaId: null })}>
                <option value="">{t("chooseDistrict")}</option>
                {location?.districts.map((district) => (
                  <option key={district.id} value={district.id}>{locale === "bn" ? district.bnName : district.name}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              {t("accountsFilterUpazila")}
              <select className={selectClass} value={draft.upazilaId ?? ""} disabled={!draft.districtId} onChange={(event) => setDraft({ ...draft, upazilaId: event.target.value ? Number(event.target.value) : null })}>
                <option value="">{t("allUpazilas")}</option>
                {upazilas.map((upazila) => (
                  <option key={upazila.id} value={upazila.id}>{locale === "bn" ? upazila.bnName : upazila.name}</option>
                ))}
              </select>
            </label>
          </div>
          <SeverityPicker value={draft.severity} onChange={(severity) => setDraft({ ...draft, severity })} />
          <label className="block space-y-1.5 text-sm font-medium">
            {t("alertEndsLabel")}
            <input type="datetime-local" className={selectClass} value={draft.endsAt} onChange={(event) => setDraft({ ...draft, endsAt: event.target.value })} />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setComposing(false); setDraft(emptyDraft); }}>{t("cancel")}</Button>
            <Button type="submit" disabled={!canSubmit}>{busy ? t("loading") : t("alertIssue")}</Button>
          </div>
        </form>
      )}

      {outcome?.message && (
        <p role="status" className={`rounded-xl px-4 py-3 text-sm ${outcome.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"}`}>{outcome.message}</p>
      )}
      {failed && <p role="alert" className="rounded-xl bg-destructive-soft px-4 py-3 text-sm text-destructive">{t("alertsLoadFailed")}</p>}
      {!failed && result === null && <p className="text-sm text-muted-foreground">{t("loading")}</p>}

      {result && !failed && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium">
              {t("accountsFilterDistrict")}
              <select className={selectClass} value={districtId ?? ""} onChange={(event) => { setDistrictId(event.target.value ? Number(event.target.value) : null); setUpazilaId(null); setPage(0); }}>
                <option value="">{t("allDistricts")}</option>
                {location?.districts.map((district) => (
                  <option key={district.id} value={district.id}>{locale === "bn" ? district.bnName : district.name}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              {t("accountsFilterUpazila")}
              <select className={selectClass} value={upazilaId ?? ""} disabled={!districtId} onChange={(event) => { setUpazilaId(event.target.value ? Number(event.target.value) : null); setPage(0); }}>
                <option value="">{t("allUpazilas")}</option>
                {filterUpazilas.map((upazila) => (
                  <option key={upazila.id} value={upazila.id}>{locale === "bn" ? upazila.bnName : upazila.name}</option>
                ))}
              </select>
            </label>
          </div>

          {result.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noAlerts")}</p>
          ) : (
            <ul className="divide-y divide-border rounded-2xl border border-border">
              {result.rows.map((alert: AlertRow) => (
                <li key={alert.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium">{alert.title}</p>
                    <p className="text-sm text-muted-foreground">{alert.body}</p>
                    <p className="text-xs text-muted-foreground">
                      {[alert.upazilaName, alert.districtName].filter(Boolean).join(", ")}
                      {alert.submittedByName ? ` · ${t("alertSubmittedBy", { name: alert.submittedByName })}` : ""}
                      {alert.endsAt ? ` · ${t("alertEndsOn", { date: new Date(alert.endsAt).toLocaleString(numberLocale) })}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={alert.severity} />
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${alert.status === "PENDING" ? "bg-warning-soft text-warning-strong" : alert.status === "ACTIVE" ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}>
                      {alert.status === "PENDING" ? t("statusPending") : alert.status === "ACTIVE" ? t("statusActive") : t("statusCompleted")}
                    </span>
                    {scope === "ONGOING" && alert.status === "PENDING" && (
                      <Button type="button" size="sm" disabled={busy} onClick={() => runAction(() => confirmAlertAction({ alertId: alert.id }, locale))}>{t("alertConfirm")}</Button>
                    )}
                    {scope === "ONGOING" && alert.status === "ACTIVE" && doneTarget === alert.id && (
                      <>
                        <p className="w-full text-right text-xs text-muted-foreground">{t("alertDoneHelp")}</p>
                        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setDoneTarget(null)}>{t("cancel")}</Button>
                        <Button type="button" size="sm" disabled={busy} onClick={() => { setDoneTarget(null); runAction(() => completeAlertAction({ alertId: alert.id }, locale)); }}>{t("alertDoneConfirm")}</Button>
                      </>
                    )}
                    {scope === "ONGOING" && alert.status === "ACTIVE" && doneTarget !== alert.id && (
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setDoneTarget(alert.id)}>{t("alertDone")}</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {result.total > pageSize && (
            <nav className="flex items-center justify-between gap-3">
              <Button type="button" variant="outline" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>{t("previousPage")}</Button>
              <p className="text-sm text-muted-foreground">{t("pageOf", { page: (page + 1).toLocaleString(numberLocale), pages: pageCount.toLocaleString(numberLocale) })}</p>
              <Button type="button" variant="outline" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => current + 1)}>{t("nextPage")}</Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

// Reported posts that still have OPEN reports. The location filter applies only after the Admin changes it.
export function ReportDirectory({ onCountChange }: { onCountChange?: (count: number) => void }) {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const numberLocale = locale === "bn" ? "bn-BD" : "en-GB";
  const [location, setLocation] = useState<LocationData | null>(null);
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [upazilaId, setUpazilaId] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<ReportListPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [previewPostId, setPreviewPostId] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<ReportPreviewPayload | undefined>(undefined);
  const [doneTarget, setDoneTarget] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ProfileActionState | null>(null);
  const [busy, startAction] = useTransition();

  useEffect(() => {
    let active = true;
    loadLocationOptionsAction().then((data) => { if (active) setLocation(data); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    loadOpenReportCountAction()
      .then((count) => { if (active && count !== null) onCountChange?.(count); })
      .catch(() => {});
    return () => { active = false; };
  }, [reloadKey, onCountChange]);

  useEffect(() => {
    let active = true;
    loadReportListAction({ districtId, upazilaId, page })
      .then((list) => {
        if (!active) return;
        if (list) { setResult(list); setFailed(false); } else { setFailed(true); }
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [districtId, upazilaId, page, reloadKey]);

  useEffect(() => {
    if (!previewPostId) return;
    let active = true;
    loadReportPreviewAction({ postId: previewPostId })
      .then((payload) => { if (active) setPreviewData(payload); })
      .catch(() => { if (active) setPreviewData(null); });
    return () => { active = false; };
  }, [previewPostId]);

  const filterUpazilas = useMemo(
    () => (location && districtId ? location.upazilas.filter((u) => u.districtId === districtId) : []),
    [location, districtId],
  );
  const pageSize = result?.pageSize ?? 20;
  const pageCount = result ? Math.max(1, Math.ceil(result.total / pageSize)) : 1;

  function openCheck(postId: string) {
    setOutcome(null);
    setPreviewData(undefined);
    setPreviewPostId(postId);
  }

  function closeCheck() {
    setPreviewPostId(null);
    setPreviewData(undefined);
  }

  function markDone(postId: string) {
    startAction(async () => {
      const next = await resolveReportAction({ postId }, locale);
      setOutcome(next);
      if (next.ok) setReloadKey((key) => key + 1);
    });
  }

  const dateFormat = (value: string) => new Date(value).toLocaleString(numberLocale);

  return (
    <div className="space-y-4">
      <p role="status" className="text-sm font-medium">
        {result === null ? "" : t("reportsNeedReview", { count: result.total.toLocaleString(numberLocale) })}
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium">
          {t("accountsFilterDistrict")}
          <select className={selectClass} value={districtId ?? ""} onChange={(event) => { setDistrictId(event.target.value ? Number(event.target.value) : null); setUpazilaId(null); setPage(0); }}>
            <option value="">{t("allDistricts")}</option>
            {location?.districts.map((district) => (
              <option key={district.id} value={district.id}>{locale === "bn" ? district.bnName : district.name}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          {t("accountsFilterUpazila")}
          <select className={selectClass} value={upazilaId ?? ""} disabled={!districtId} onChange={(event) => { setUpazilaId(event.target.value ? Number(event.target.value) : null); setPage(0); }}>
            <option value="">{t("allUpazilas")}</option>
            {filterUpazilas.map((upazila) => (
              <option key={upazila.id} value={upazila.id}>{locale === "bn" ? upazila.bnName : upazila.name}</option>
            ))}
          </select>
        </label>
      </div>

      {outcome?.message && (
        <p role="status" className={`rounded-xl px-4 py-3 text-sm ${outcome.ok ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"}`}>{outcome.message}</p>
      )}
      {failed && <p role="alert" className="rounded-xl bg-destructive-soft px-4 py-3 text-sm text-destructive">{t("reportsLoadFailed")}</p>}
      {!failed && result === null && <p className="text-sm text-muted-foreground">{t("loading")}</p>}

      {result && !failed && (
        result.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noReports")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border">
            {result.rows.map((report: ReportRow) => (
              <li key={report.postId} className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0 space-y-1">
                  <p className="font-medium">{t("reportPostAuthor", { name: report.authorName })}</p>
                  <p className="break-all font-mono text-xs text-muted-foreground">{t("reportPostId", { id: report.postId })}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("reportCount", { count: report.reportCount.toLocaleString(numberLocale) })}
                    {` · ${t("reportFirstAt", { date: dateFormat(report.firstReportedAt) })}`}
                    {[report.upazilaName, report.districtName].filter(Boolean).length > 0 ? ` · ${[report.upazilaName, report.districtName].filter(Boolean).join(", ")}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {doneTarget === report.postId ? (
                    <>
                      <p className="w-full text-right text-xs text-muted-foreground">{t("reportDoneHelp")}</p>
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setDoneTarget(null)}>{t("cancel")}</Button>
                      <Button type="button" size="sm" disabled={busy} onClick={() => { setDoneTarget(null); markDone(report.postId); }}>{t("reportDoneConfirm")}</Button>
                    </>
                  ) : (
                    <>
                      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => openCheck(report.postId)}>{t("reportCheck")}</Button>
                      <Button type="button" size="sm" disabled={busy} onClick={() => setDoneTarget(report.postId)}>{t("reportDone")}</Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )
      )}

      {result && !failed && result.total > pageSize && (
        <nav className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>{t("previousPage")}</Button>
          <p className="text-sm text-muted-foreground">{t("pageOf", { page: (page + 1).toLocaleString(numberLocale), pages: pageCount.toLocaleString(numberLocale) })}</p>
          <Button type="button" variant="outline" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => current + 1)}>{t("nextPage")}</Button>
        </nav>
      )}

      {previewPostId && (
        <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) closeCheck(); }}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
            <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[min(90vh,52rem)] w-[min(94vw,40rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-xl focus-visible:outline-none">
              <div className="space-y-1 border-b border-border p-5">
                <DialogPrimitive.Title className="text-lg font-semibold">{t("reportCheckTitle")}</DialogPrimitive.Title>
                <DialogPrimitive.Description className="text-xs text-muted-foreground">{t("reportCheckHelp")}</DialogPrimitive.Description>
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
                {previewData === undefined && <p className="text-muted-foreground">{t("loading")}</p>}
                {previewData === null && <p role="alert" className="rounded-xl bg-destructive-soft px-4 py-3 text-destructive">{t("reportPreviewFailed")}</p>}
                {previewData && (
                  <>
                    <div className="space-y-2">
                      <p className="font-medium">{t("reportPostAuthor", { name: previewData.preview.authorName })}</p>
                      <p className="text-xs text-muted-foreground">
                        {dateFormat(previewData.preview.createdAt)}
                        {` · ${t("reportCount", { count: previewData.preview.reportCount.toLocaleString(numberLocale) })}`}
                      </p>
                      <p className="whitespace-pre-wrap rounded-xl bg-muted p-3">{previewData.preview.body}</p>
                      {previewData.preview.hasImage && <p className="text-xs text-muted-foreground">{t("reportHasImage")}</p>}
                    </div>
                    <div className="space-y-2">
                      <h3 className="font-semibold">{t("reportComments")}</h3>
                      {previewData.comments.length === 0 ? (
                        <p className="text-muted-foreground">{t("reportNoComments")}</p>
                      ) : (
                        <ul className="space-y-2">
                          {previewData.comments.map((comment) => (
                            <li key={comment.id} className="rounded-xl border border-border p-3">
                              <p className="text-xs font-medium">{comment.authorName} <span className="font-normal text-muted-foreground">· {dateFormat(comment.createdAt)}</span></p>
                              <p className="whitespace-pre-wrap">{comment.body}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                )}
              </div>
              <div className="flex justify-end gap-2 border-t border-border p-4">
                <DialogPrimitive.Close asChild>
                  <Button type="button" variant="outline">{t("close")}</Button>
                </DialogPrimitive.Close>
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      )}
    </div>
  );
}
