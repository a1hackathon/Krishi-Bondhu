"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { loadFarmerAlertHistoryAction } from "@/app/[locale]/farmer-actions";
import { Loading, SectionError, useSection } from "@/components/farmer/farmer-shared";
import type { FarmerAlertHistoryItem } from "@/server/farmer/records";
import { AlertCard } from "./alert-card";

/** "All Alerts" window: alerts active now, then ones that have finished (those have no AI Help). */
export function AllAlerts({ onAiHelp }: { onAiHelp: (prompt: string) => void }) {
  const nav = useTranslations("mobileNav");
  const loader = useCallback(() => loadFarmerAlertHistoryAction(), []);
  const { state, reload } = useSection<FarmerAlertHistoryItem[]>(loader);
  if (state.status === "loading") return <Loading />;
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
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
        {title}
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">{alerts.length}</span>
      </h2>
      {alerts.length === 0
        ? <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{empty}</p>
        : alerts.map((alert) => <AlertCard key={alert.id} alert={alert} level={alert.severity === "FATAL" ? "fatal" : "medium"} onAiHelp={onAiHelp} />)}
    </section>
  );
}
