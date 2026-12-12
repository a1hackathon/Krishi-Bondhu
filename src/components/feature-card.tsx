import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type FeatureTone = "primary" | "warning" | "info" | "money" | "land" | "task";

/**
 * Each farm feature keeps one color, so its card is recognizable at a glance:
 * a tinted header band with a solid icon tile, and a frame in the same hue.
 */
const toneClass: Record<FeatureTone, { frame: string; band: string; tile: string; title: string }> = {
  primary: { frame: "border-primary/35", band: "bg-primary-soft", tile: "bg-primary text-primary-foreground", title: "text-primary" },
  warning: { frame: "border-warning", band: "bg-warning-soft", tile: "bg-warning text-warning-foreground", title: "text-warning-strong" },
  info: { frame: "border-info/35", band: "bg-info-soft", tile: "bg-info text-info-foreground", title: "text-info" },
  money: { frame: "border-money/35", band: "bg-money-soft", tile: "bg-money text-card", title: "text-money" },
  land: { frame: "border-land/35", band: "bg-land-soft", tile: "bg-land text-card", title: "text-land" },
  task: { frame: "border-task/35", band: "bg-task-soft", tile: "bg-task text-card", title: "text-task" },
};

/** Card frame for a dashboard feature: tinted header band, solid icon tile, toned border. */
export function FeatureCard({ title, icon: Icon, tone = "primary", action, children, testId, headingId }: { title: string; icon: LucideIcon; tone?: FeatureTone; action?: ReactNode; children: ReactNode; testId?: string; headingId?: string }) {
  const c = toneClass[tone];
  return (
    <section data-testid={testId} aria-labelledby={headingId} className={`flex min-w-0 flex-col overflow-hidden rounded-3xl border bg-card shadow-sm ${c.frame}`}>
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 sm:px-6 ${c.frame} ${c.band}`}>
        <h3 id={headingId} className={`flex min-w-0 items-center gap-2.5 font-semibold ${c.title}`}><span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-xl shadow-sm ${c.tile}`}><Icon className="size-5" /></span><span className="truncate">{title}</span></h3>
        {action}
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-5 sm:p-6">{children}</div>
    </section>
  );
}

/** One headline number, colored by the feature it counts. */
export function StatTile({ label, value, icon: Icon, tone }: { label: string; value: ReactNode; icon: LucideIcon; tone: FeatureTone }) {
  const c = toneClass[tone];
  return (
    <div className={`flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm ${c.frame}`}>
      <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-xl ${c.tile}`}><Icon className="size-5" /></span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd className={`mt-0.5 text-2xl font-semibold tabular-nums ${c.title}`}>{value}</dd>
      </div>
    </div>
  );
}
