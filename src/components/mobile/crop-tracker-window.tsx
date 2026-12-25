"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteCropPlansAction, loadCropPlansAction, type CropPlanView, type FarmActionState } from "@/app/[locale]/farmer-actions";
import { Feedback, FormDialog, SectionError, formatDate, formatNumber, idle, useSection } from "@/components/farmer/farmer-shared";
import { AddCropDialog } from "@/components/farmer/land-and-crop-cards";
import { Skeleton } from "@/components/ui/skeleton";
import { CROP_MILESTONES, milestoneDays } from "@/lib/crop-deck";
import { insightStyle } from "./finance-window";
import { SelectableRow } from "./selectable-row";
import { brandCard } from "./task-row";
import { SearchField, WindowToolbar, fabClass, matchesQuery, useListSelection } from "./window-toolbar";

/**
 * Crop tracker: a Krishi AI question about land and crop health, then the farmer's crops in two lists,
 * ongoing and harvested. Each row opens a sheet with its planting date, place and estimated stage dates.
 * `focusId` (a crop tapped on the Home deck) starts expanded and scrolled into view.
 */
export function CropTrackerWindow({ toolbar, focusId, onAsk }: { toolbar: HTMLElement | null; focusId: string | null; onAsk: (prompt: string) => void }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadCropPlansAction(), []);
  const { state, reload } = useSection<CropPlanView[]>(loader);
  const { selected, selecting, toggle, toggleAll, clear } = useListSelection();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(focusId ? [focusId] : []));
  const [query, setQuery] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"add" | "edit" | "delete" | null>(null);
  const [result, setResult] = useState<FarmActionState>(idle);
  const [pending, startTransition] = useTransition();

  const ready = state.status === "ready";
  useEffect(() => {
    if (ready && focusId) document.getElementById(`crop-${focusId}`)?.scrollIntoView({ block: "center" });
  }, [ready, focusId]);

  if (state.status === "loading") return <CropTrackerSkeleton />;
  if (state.status === "error") return <SectionError onRetry={reload} />;

  const plans = state.data;
  const visible = plans.filter((plan) => query === null || matchesQuery(query, plan.cropName, plan.variety, plan.plotLabel));
  const editing = selected.size === 1 ? plans.find((plan) => selected.has(plan.id)) : undefined;
  const refresh = () => { clear(); setDialog(null); reload(); };
  const sections = [
    { id: "ongoing", title: t("cropsOngoing"), items: visible.filter((plan) => plan.daysPassed < plan.totalDays) },
    { id: "harvested", title: t("cropsHarvested"), items: visible.filter((plan) => plan.daysPassed >= plan.totalDays) },
  ].filter((section) => section.items.length > 0);
  const toggleExpanded = (id: string) => setExpanded((ids) => {
    const next = new Set(ids);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  function deleteSelected() {
    startTransition(async () => {
      const outcome = await deleteCropPlansAction([...selected], locale);
      if (outcome.ok) refresh();
      else { setDialog(null); setResult(outcome); }
    });
  }

  return (
    <div className="space-y-7">
      <WindowToolbar
        toolbar={toolbar}
        selecting={selecting}
        selectedCount={selected.size}
        selectedLabel={t("cropsSelected", { count: selected.size })}
        editLabel={t("editCropPlan")}
        canEdit={Boolean(editing)}
        onSearch={() => setQuery("")}
        onSelectAll={() => toggleAll(visible.map((plan) => plan.id))}
        onEdit={() => setDialog("edit")}
        onDelete={() => setDialog("delete")}
      />
      {query !== null && <SearchField value={query} placeholder={t("searchCrops")} onChange={setQuery} onClose={() => setQuery(null)} />}
      <Feedback result={result} />

      <div className={`flex items-center gap-3 rounded-2xl border p-4 shadow-sm ${insightStyle.card}`}>
        <div className="flex-1">
          <p className={`text-sm font-medium ${insightStyle.accent} opacity-80`}>{t("askKrishiAi")}</p>
          <p className={`text-base font-semibold leading-snug ${insightStyle.accent}`}>{t("landHealthQuestion")}</p>
        </div>
        <Button type="button" size="icon" aria-label={t("askKrishiAi")} className={`shrink-0 rounded-full ${insightStyle.button}`} onClick={() => onAsk(t("landHealthPrompt"))}>
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>

      {plans.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{t("cropTrackerEmpty")}</p>
      ) : sections.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("noResults", { query: (query ?? "").trim() })}</p>
      ) : (
        sections.map((section) => (
          <section key={section.id} aria-labelledby={`crops-${section.id}`} className="space-y-3">
            <h2 id={`crops-${section.id}`} className="px-1 text-lg font-bold">{section.title}</h2>
            <ul data-testid={`crops-${section.id}`} className={`${brandCard} divide-y divide-primary/20 px-5 py-1`}>
              {section.items.map((plan) => {
                const open = expanded.has(plan.id);
                return (
                  <li key={plan.id} id={`crop-${plan.id}`} className="scroll-mt-24">
                    <SelectableRow
                      as="div"
                      selection={{ selecting, selected: selected.has(plan.id), onToggle: () => toggle(plan.id) }}
                      trailing={
                        <span className="flex shrink-0 items-center gap-1">
                          <span className="text-sm tabular-nums text-muted-foreground">
                            {t("cropDays", { passed: formatNumber(plan.daysPassed, locale), total: formatNumber(plan.totalDays, locale) })}
                          </span>
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={`crop-sheet-${plan.id}`}
                            aria-label={t(open ? "hideCropDetails" : "showCropDetails", { crop: plan.cropName })}
                            onClick={() => toggleExpanded(plan.id)}
                            className="-mr-2 grid size-10 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <ChevronRight aria-hidden="true" className={`size-5 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
                          </button>
                        </span>
                      }
                    >
                      <span className="block truncate text-base">
                        {plan.cropName}
                        {plan.variety && <span className="text-muted-foreground"> ({plan.variety})</span>}
                      </span>
                    </SelectableRow>
                    {/* The sheet slides open under the row, which stays as it is. */}
                    <div id={`crop-sheet-${plan.id}`} className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                      <div className="overflow-hidden" inert={!open}>
                        <CropSheet plan={plan} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {dialog === "add" && <AddCropDialog onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog === "edit" && editing && <AddCropDialog plan={editing} onClose={() => setDialog(null)} onSaved={refresh} />}
      {dialog === "delete" && (
        <FormDialog title={t("deleteCropsTitle", { count: selected.size })} description={t("deleteTasksBody")} onClose={() => setDialog(null)}>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDialog(null)}>{t("cancel")}</Button>
            <Button type="button" variant="destructive" disabled={pending} onClick={deleteSelected}>{t("deleteConfirm")}</Button>
          </div>
        </FormDialog>
      )}

      <button type="button" aria-label={t("addCropPlan")} className={fabClass} onClick={() => setDialog("add")}>
        <Plus aria-hidden="true" className="size-6" />
      </button>
    </div>
  );
}

function addDays(iso: string, days: number) {
  return new Date(Date.parse(`${iso}T00:00:00.000Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Planting date, place, and every stage on a bar with its estimated date. */
function CropSheet({ plan }: { plan: CropPlanView }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const days = milestoneDays(plan.totalDays);
  const fraction = plan.daysPassed / plan.totalDays;
  return (
    <dl className="mb-4 space-y-4 rounded-2xl bg-primary/10 px-4 py-4 text-sm">
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t("plantingDate")}</dt>
        <dd className="mt-0.5 font-semibold">{formatDate(plan.startDate, locale)}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t("plantingPlace")}</dt>
        <dd className="mt-0.5 font-semibold">{plan.plotLabel ?? t("cropPlaceNone")}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">{t("estimatedDates")}</dt>
        <dd className="mt-3">
          <div className="relative mx-1.5 h-1.5 rounded-full bg-primary/20" aria-hidden="true">
            <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${fraction * 100}%` }} />
            {days.map((day, k) => (
              <span
                key={CROP_MILESTONES[k]}
                className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card ${day <= plan.daysPassed ? "bg-primary" : "bg-primary/30"}`}
                style={{ left: `${(day / plan.totalDays) * 100}%` }}
              />
            ))}
          </div>
          <ol className="mt-3 space-y-1.5">
            {days.map((day, k) => (
              <li key={CROP_MILESTONES[k]} className={`flex justify-between gap-3 ${day <= plan.daysPassed ? "" : "text-muted-foreground"}`}>
                <span>{t(`stage.${CROP_MILESTONES[k]}`)}</span>
                <span className="tabular-nums">{formatDate(addDays(plan.startDate, day), locale)}</span>
              </li>
            ))}
          </ol>
        </dd>
      </div>
    </dl>
  );
}

function CropTrackerSkeleton() {
  return (
    <div className="space-y-7" aria-busy="true">
      <Skeleton className="h-20 w-full rounded-2xl" />
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-56 w-full rounded-3xl" />
    </div>
  );
}
