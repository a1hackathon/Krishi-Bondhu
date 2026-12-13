"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { OctagonAlert, Sparkles, TriangleAlert } from "lucide-react";
import { loadFarmerAlertsAction } from "@/app/[locale]/farmer-actions";
import { useSection } from "@/components/farmer/farmer-shared";
import { Button } from "@/components/ui/button";
import type { FarmerAlertItem } from "@/server/farmer/records";

export type AlertLevel = "fatal" | "medium";

// Deliberately the same in light and dark themes: a very dark field with a bright edge reads as urgent on both.
// Medium is built on the brand amber #ff8000 (oklch 0.72 0.19 50).
const levelStyle: Record<AlertLevel, { card: string; accent: string; icon: typeof TriangleAlert }> = {
  fatal: {
    card: "border-[oklch(0.62_0.22_27)] bg-[oklch(0.25_0.085_25)]",
    accent: "text-[oklch(0.84_0.1_25)]",
    icon: OctagonAlert,
  },
  medium: {
    card: "border-[oklch(0.72_0.19_50)] bg-[oklch(0.27_0.07_52)]",
    accent: "text-[oklch(0.87_0.12_70)]",
    icon: TriangleAlert,
  },
};

/** One local alert, without a card title: icon and alert title share the first row. */
export function AlertCard({ alert, level, onAiHelp }: { alert: FarmerAlertItem; level: AlertLevel; onAiHelp?: (prompt: string) => void }) {
  const t = useTranslations("farmer");
  const style = levelStyle[level];
  const Icon = style.icon;
  return (
    <article className={`rounded-2xl border-[3px] p-4 text-[oklch(0.96_0.01_80)] shadow-sm ${style.card}`}>
      <h2 className={`flex items-start gap-2.5 text-base font-semibold leading-snug ${style.accent}`}>
        <Icon aria-hidden="true" className="mt-px size-6 shrink-0" />
        <span className="min-w-0">{alert.title}</span>
      </h2>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[oklch(0.96_0.01_80/0.88)]">{alert.body}</p>
      {onAiHelp && (
        // Same AI Help button as the current Home's alert, placed under the description.
        <Button type="button" size="sm" className="mt-3" onClick={() => onAiHelp(`${alert.title}\n\n${alert.body}\n\n${t("alertAiInstruction")}`)}>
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
  if (state.status !== "ready" || state.data.length === 0) return null;
  return (
    <section aria-label={t("alerts")} className="space-y-3">
      {state.data.map((alert) => <AlertCard key={alert.id} alert={alert} level={alert.severity === "FATAL" ? "fatal" : "medium"} onAiHelp={onAiHelp} />)}
    </section>
  );
}
