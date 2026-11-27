"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, CloudRain, CloudSun, Droplets, MapPin, Wind } from "lucide-react";
import { loadFarmerAlertsAction } from "@/app/[locale]/farmer-actions";
import type { FarmerAlertItem } from "@/server/farmer/records";
import type { FarmerWeather } from "@/server/farmer/weather";
import { CashflowCard, TaskCard } from "./task-and-cashflow-cards";
import { CropCard, LandCard } from "./land-and-crop-cards";
import { FarmCard } from "./farmer-card";
import { Loading, formatDate, formatNumber, useSection } from "./farmer-shared";

function useWeather() {
  const [weather, setWeather] = useState<FarmerWeather | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/weather", { cache: "no-store", headers: { "x-forwarded-proto": "https" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (!cancelled) setWeather(data); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);
  return { weather, loading };
}

/**
 * Farmer Home dashboard (M4 + M9). Loads live WeatherAPI data for the farmer's district
 * (or Dhaka when no location is set) and falls back cleanly when unavailable.
 * Active local alerts appear when confirmed by an admin for the farmer's district/upazila.
 */
export function FarmerHome({ locationName }: { locationName: string | null }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const alertLoader = useCallback(() => loadFarmerAlertsAction(), []);
  const { state: alertState } = useSection<FarmerAlertItem[]>(alertLoader);
  const { weather, loading: weatherLoading } = useWeather();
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
        {weatherLoading ? (
          <Loading />
        ) : weather ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-semibold tracking-tight">{formatNumber(weather.tempC, locale)}°C</span>
                {weather.conditionText && <span className="text-sm font-medium text-muted-foreground">{weather.conditionText}</span>}
              </div>
              {weather.maxTempC !== null && weather.minTempC !== null && (
                <span className="text-xs text-muted-foreground">
                  {t("weatherHighLow", { high: formatNumber(weather.maxTempC, locale), low: formatNumber(weather.minTempC, locale) })}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs text-muted-foreground sm:grid-cols-4">
              <div className="rounded-lg bg-muted/60 px-3 py-2">
                <span className="block">{t("weatherFeelsLike")}</span>
                <span className="mt-0.5 block text-sm font-medium text-foreground">{formatNumber(weather.feelsLikeC, locale)}°C</span>
              </div>
              <div className="rounded-lg bg-muted/60 px-3 py-2">
                <span className="flex items-center gap-1"><Droplets aria-hidden="true" className="size-3.5" />{t("weatherHumidity")}</span>
                <span className="mt-0.5 block text-sm font-medium text-foreground">{formatNumber(weather.humidity, locale)}%</span>
              </div>
              <div className="rounded-lg bg-muted/60 px-3 py-2">
                <span className="flex items-center gap-1"><Wind aria-hidden="true" className="size-3.5" />{t("weatherWind")}</span>
                <span className="mt-0.5 block text-sm font-medium text-foreground">{t("weatherWindValue", { value: formatNumber(weather.windKph, locale) })}</span>
              </div>
              {weather.rainChancePct !== null && (
                <div className="rounded-lg bg-muted/60 px-3 py-2">
                  <span className="flex items-center gap-1"><CloudRain aria-hidden="true" className="size-3.5" />{t("weatherRain")}</span>
                  <span className="mt-0.5 block text-sm font-medium text-foreground">{formatNumber(weather.rainChancePct, locale)}%</span>
                </div>
              )}
            </div>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin aria-hidden="true" className="size-4" />
              {locationName ?? t("weatherDefaultLocation")}
            </p>
          </div>
        ) : (
          <>
            <p className="font-medium">{t("weatherUnavailable")}</p>
            {locationName && <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin aria-hidden="true" className="size-4" />{locationName}</p>}
          </>
        )}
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
