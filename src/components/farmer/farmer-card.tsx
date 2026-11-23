import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Shared card frame for the farmer Home dashboard. */
export function FarmCard({ title, icon: Icon, action, children, testId }: { title: string; icon: LucideIcon; action?: ReactNode; children: ReactNode; testId: string }) {
  return (
    <section data-testid={testId} className="flex min-w-0 flex-col rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex min-w-0 items-center gap-2 font-semibold"><Icon aria-hidden="true" className="size-5 shrink-0 text-primary" /><span className="truncate">{title}</span></h3>
        {action}
      </div>
      {children}
    </section>
  );
}
