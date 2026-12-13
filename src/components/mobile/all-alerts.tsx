"use client";

import { useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import { loadFarmerAlertHistoryAction } from "@/app/[locale]/farmer-actions";
import { SectionError, formatNumber, useSection } from "@/components/farmer/farmer-shared";
import type { FarmerAlertHistoryItem } from "@/server/farmer/records";
import { AlertCard, AlertSkeleton } from "./alert-card";
import { Skeleton } from "@/components/ui/skeleton";

/** "Alerts" window: alerts active now, then ones that have finished (those have no AI Help). */
export function AllAlerts({ onAiHelp }: { onAiHelp: (prompt: string) => void }) {
  const nav = useTranslations("mobileNav");
  const loader = useCallback(() => loadFarmerAlertHistoryAction(), []);
  const { state, reload } = useSection<FarmerAlertHistoryItem[]>(loader);
  if (state.status === "loading") {
    return (
      <div className="space-y-8">
        {[2, 1].map((count, group) => (
          <div key={group} className="space-y-3">
            <Skeleton className="h-6 w-32" />
            {Array.from({ length: count }, (_, i) => <AlertSkeleton key={i} />)}
          </div>
        ))}
      </div>
    );
  }
  if (state.status === "error") return <SectionError onRetry={reload} />;

  const active = state.data.filter((alert) => !alert.finished);
  const finished = state.data.filter((alert) => alert.finished);
  return (
    <div className="space-y-8">
      <AlertGroup id="alerts-active" title={nav("activeNow")} empty={nav("noActiveAlerts")} alerts={active} onAiHelp={onAiHelp} />
      <AlertGroup id="alerts-finished" title={nav("hasFinished")} empty={nav("noFinishedAlerts")} alerts={finished} />
    </div>
  );
}

function AlertGroup({ id, title, empty, alerts, onAiHelp }: { id: string; title: string; empty: string; alerts: FarmerAlertHistoryItem[]; onAiHelp?: (prompt: string) => void }) {
  const locale = useLocale();
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        {title}
        <span className="grid h-6 min-w-6 place-items-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground">{formatNumber(alerts.length, locale)}</span>
      </h2>
      {alerts.length === 0
        ? <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{empty}</p>
        : alerts.map((alert) => <AlertCard key={alert.id} alert={alert} level={alert.severity === "FATAL" ? "fatal" : "medium"} onAiHelp={onAiHelp} />)}
    </section>
  );
}
