"use client";

import { useTranslations } from "next-intl";
import { CloudSun, MapPin } from "lucide-react";
import { CashflowCard, TaskCard } from "./task-and-cashflow-cards";
import { CropCard, LandCard } from "./land-and-crop-cards";
import { FarmCard } from "./farmer-card";

/**
 * Farmer Home dashboard (M4). No weather provider is configured, so the weather card
 * states that it is unavailable and shows only the account's location name.
 * The alert card is omitted until a real alert source exists.
 */
export function FarmerHome({ locationName }: { locationName: string | null }) {
  const t = useTranslations("farmer");
  return (
    <div className="space-y-5">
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
