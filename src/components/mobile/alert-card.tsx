"use client";

import { useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";
import { OctagonAlert, Sparkles, TriangleAlert } from "lucide-react";
import { loadFarmerAlertsAction } from "@/app/[locale]/farmer-actions";
import { formatLongDate, useSection } from "@/components/farmer/farmer-shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { FarmerAlertItem } from "@/server/farmer/records";
import { useReadAloud } from "@/components/voice/voice";

export type AlertLevel = "fatal" | "medium";

// Light theme: the original Home alert colors (soft amber field, amber edge), more saturated so the card
// stands out, and a matching red for fatal. Dark theme: a very dark field with a bright edge.
// Dark medium is built on the brand amber #ff8000 (oklch 0.72 0.19 50).
// The AI Help button is a primary button in the alert's own colour: solid accent fill, contrasting text.
const levelStyle: Record<AlertLevel, { card: string; accent: string; body: string; button: string; icon: typeof TriangleAlert }> = {
  fatal: {
    card: "border-[oklch(0.6_0.22_27)] bg-[oklch(0.93_0.06_22)] dark:border-[oklch(0.62_0.22_27)] dark:bg-[oklch(0.25_0.085_25)]",
    accent: "text-[oklch(0.46_0.19_27)] dark:text-[oklch(0.84_0.1_25)]",
    body: "text-[oklch(0.3_0.06_25)] dark:text-[oklch(0.96_0.01_80/0.88)]",
    button: "bg-[oklch(0.5_0.2_27)] text-white hover:bg-[oklch(0.45_0.19_27)] dark:bg-[oklch(0.68_0.2_27)] dark:text-[oklch(0.18_0.05_25)] dark:hover:bg-[oklch(0.73_0.18_27)]",
    icon: OctagonAlert,
  },
  medium: {
    card: "border-[oklch(0.78_0.17_75)] bg-[oklch(0.93_0.1_85)] dark:border-[oklch(0.72_0.19_50)] dark:bg-[oklch(0.27_0.07_52)]",
    accent: "text-[oklch(0.44_0.12_58)] dark:text-[oklch(0.87_0.12_70)]",
    body: "text-[oklch(0.3_0.05_60)] dark:text-[oklch(0.96_0.01_80/0.88)]",
    button: "bg-[oklch(0.5_0.14_55)] text-white hover:bg-[oklch(0.45_0.13_55)] dark:bg-[oklch(0.72_0.19_50)] dark:text-[oklch(0.18_0.05_50)] dark:hover:bg-[oklch(0.77_0.17_55)]",
    icon: TriangleAlert,
  },
};

/** One local alert, without a card title: icon and alert title share the first row. */
export function AlertCard({ alert, level, onAiHelp }: { alert: FarmerAlertItem & { endedAt?: string | null }; level: AlertLevel; onAiHelp?: (prompt: string) => void }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const day = (iso: string) => formatLongDate(iso, locale, false);
  // Finished: "Was active from 19 September to 27 September"; active: "Started on 19 September 2026".
  const period = alert.endedAt
    ? t("alertWasActive", { from: day(alert.createdAt), to: day(alert.endedAt) })
    : t("alertStarted", { date: formatLongDate(alert.createdAt, locale), dayMonth: day(alert.createdAt) });
  const style = levelStyle[level];
  const Icon = style.icon;
  const read = useReadAloud();
  return (
    <article {...read(`alert-${alert.id}`)} className={`rounded-2xl border-[3px] p-4 shadow-sm ${style.card}`}>
      <h3 className={`flex items-start gap-2.5 text-base font-semibold leading-snug ${style.accent}`}>
        <Icon aria-hidden="true" className="mt-px size-6 shrink-0" />
        <span className="min-w-0">{alert.title}</span>
      </h3>
      <p className={`mt-1 pl-[34px] text-sm font-medium ${style.body}`}>{period}</p>
      <p className={`mt-2 whitespace-pre-wrap text-sm leading-6 ${style.body}`}>{alert.body}</p>
      {onAiHelp && (
        // Same AI Help button as the current Home's alert, placed under the description.
        <Button type="button" size="sm" className={`mt-3 ${style.button}`} onClick={() => onAiHelp(`${alert.title}\n\n${alert.body}\n\n${t("alertAiInstruction")}`)}>
          <Sparkles aria-hidden="true" />
          {t("alertAiHelp")}
        </Button>
      )}
    </article>
  );
}

/** Active alerts for the signed-in farmer's area; renders nothing when there are none or for other roles. */
export function AlertList({ onAiHelp }: { onAiHelp?: (prompt: string) => void }) {
  const t = useTranslations("farmer");
  const loader = useCallback(() => loadFarmerAlertsAction(), []);
  const { state } = useSection<FarmerAlertItem[]>(loader);
  if (state.status === "loading") return <AlertSkeleton />;
  if (state.status !== "ready" || state.data.length === 0) return null;
  return (
    <section aria-label={t("alerts")} className="space-y-3">
      {state.data.map((alert) => <AlertCard key={alert.id} alert={alert} level={alert.severity === "FATAL" ? "fatal" : "medium"} onAiHelp={onAiHelp} />)}
    </section>
  );
}

/** Loading placeholder shaped like one alert card. */
export function AlertSkeleton() {
  const nav = useTranslations("mobileNav");
  return (
    <div role="status" aria-busy="true" className="rounded-2xl border-[3px] border-foreground/10 p-4">
      <span className="sr-only">{nav("loading")}</span>
      <div className="flex items-center gap-2.5"><Skeleton className="size-6 rounded-full" /><Skeleton className="h-5 flex-1" /></div>
      <Skeleton className="mt-3 h-3.5 w-full" />
      <Skeleton className="mt-2 h-3.5 w-4/5" />
      <Skeleton className="mt-4 h-8 w-24 rounded-lg" />
    </div>
  );
}
