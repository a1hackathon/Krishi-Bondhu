"use client";

import { useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, CloudSun, MapPin } from "lucide-react";
import { loadFarmerAlertsAction } from "@/app/[locale]/farmer-actions";
import type { FarmerAlertItem } from "@/server/farmer/records";
import { CashflowCard, TaskCard } from "./task-and-cashflow-cards";
import { CropCard, LandCard } from "./land-and-crop-cards";
import { FarmCard } from "./farmer-card";
import { formatDate, useSection } from "./farmer-shared";

/**
 * Farmer Home dashboard (M4 + M9). No weather provider is configured, so the weather card
 * states that it is unavailable and shows only the account's location name.
 * Active local alerts appear when confirmed by an admin for the farmer's district/upazila.
 */
export function FarmerHome({ locationName }: { locationName: string | null }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const alertLoader = useCallback(() => loadFarmerAlertsAction(), []);
  const { state: alertState } = useSection<FarmerAlertItem[]>(alertLoader);
  const alerts = alertState.status === "ready" ? alertState.data : [];

  return (
    <div className="space-y-5">
      {alerts.length > 0 && (
        <FarmCard testId="farmer-alerts" title={t("alerts")} icon={AlertTriangle}>
          <ul className="space-y-3" role="region" aria-label={t("alerts")}>
            {alerts.map((alert) => (
              <li key={alert.id} className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm">
                <p className="font-semibold text-foreground">{alert.title}</p>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{alert.body}</p>
                <p className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>{alert.upazilaName ? `${alert.upazilaName}, ${alert.districtName}` : alert.districtName}</span>
                  {alert.endsAt && <span>{t("alertEndsOn", { date: formatDate(alert.endsAt.slice(0, 10), locale) })}</span>}
                </p>
              </li>
            ))}
          </ul>
        </FarmCard>
      )}
      <FarmCard testId="farmer-weather" title={t("weather")} icon={CloudSun}>
        <p className="font-medium">{t("weatherUnavailable")}</p>
        {locationName && <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin aria-hidden="true" className="size-4" />{locationName}</p>}
      </FarmCard>
      <div className="grid gap-5 lg:grid-cols-2">
        <TaskCard />
        <CashflowCard />
        <LandCard />
        <CropCard />
      </div>
    </div>
  );
}
