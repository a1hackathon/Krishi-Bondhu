"use client";

import { useTranslations } from "next-intl";
import { OctagonAlert, TriangleAlert } from "lucide-react";

export type AlertSeverity = "MEDIUM" | "FATAL";

/** Two-option choice for officer and admin alert forms. Medium is the default. */
export function SeverityPicker({ value, onChange }: { value: AlertSeverity; onChange: (value: AlertSeverity) => void }) {
  const t = useTranslations("workspace");
  const options: { id: AlertSeverity; label: string; icon: typeof TriangleAlert; on: string }[] = [
    { id: "MEDIUM", label: t("severityMedium"), icon: TriangleAlert, on: "border-warning bg-warning-soft text-warning-strong" },
    { id: "FATAL", label: t("severityFatal"), icon: OctagonAlert, on: "border-destructive bg-destructive-soft text-destructive" },
  ];
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-sm font-medium">{t("alertSeverityLabel")}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map(({ id, label, icon: Icon, on }) => (
          <label key={id} className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${value === id ? on : "border-input bg-field text-muted-foreground hover:text-foreground"}`}>
            <input type="radio" name="alert-severity" value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Severity tag for alert lists. */
export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  const t = useTranslations("workspace");
  return severity === "FATAL"
    ? <span className="rounded-full bg-destructive-soft px-3 py-1 text-xs font-semibold text-destructive">{t("severityFatal")}</span>
    : <span className="rounded-full bg-warning-soft px-3 py-1 text-xs font-medium text-warning-strong">{t("severityMedium")}</span>;
}
