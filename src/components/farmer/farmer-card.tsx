import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type FeatureTone = "primary" | "warning" | "info" | "money" | "land";

/** Each farm feature keeps one color, so its card is recognizable at a glance. */
const toneClass: Record<FeatureTone, string> = {
  primary: "bg-primary-soft text-primary",
  warning: "bg-warning-soft text-warning-strong",
  info: "bg-info-soft text-info",
  money: "bg-money-soft text-money",
  land: "bg-land-soft text-land",
};

/** Shared card frame for the farmer Home dashboard. */
export function FarmCard({ title, icon: Icon, tone = "primary", action, children, testId }: { title: string; icon: LucideIcon; tone?: FeatureTone; action?: ReactNode; children: ReactNode; testId: string }) {
  return (
    <section data-testid={testId} className="flex min-w-0 flex-col rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex min-w-0 items-center gap-2 font-semibold"><span aria-hidden="true" className={`-my-1 grid size-8 shrink-0 place-items-center rounded-lg ${toneClass[tone]}`}><Icon className="size-5" /></span><span className="truncate">{title}</span></h3>
        {action}
      </div>
      {children}
    </section>
  );
}
