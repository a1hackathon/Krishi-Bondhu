"use client";

import { useCallback, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Map as MapIcon, Pencil, Plus, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  createCropPlanAction, createPlotAction, loadCropPlansAction, loadLandAction, updateCropPlanAction, updatePlotAction, type CropPlanView,
} from "@/app/[locale]/farmer-actions";
import { CROP_STAGES, DECIMALS_PER_ACRE, type CropStage } from "@/server/farmer/calculations";
import type { CropPlanItem, PlotItem } from "@/server/farmer/records";
import { Feedback, FormDialog, Loading, SectionError, formatDate, formatNumber, dateInputClass, inputClass, todayIso, useSave, useSection } from "./farmer-shared";
import { FeatureCard } from "@/components/feature-card";
import { MicField } from "@/components/voice/voice";

// ---------- Cultivated land ----------

type Land = { plots: PlotItem[]; totalDecimals: number };

export function LandCard() {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const loader = useCallback(() => loadLandAction(), []);
  const { state, reload } = useSection<Land>(loader);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<PlotItem | null>(null);
  return (
    <FeatureCard testId="farmer-land" title={t("cultivatedLand")} icon={MapIcon} tone="land" action={
      state.status === "ready" && <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}><Plus aria-hidden="true" />{t("addPlot")}</Button>
    }>
      {state.status === "loading" && <Loading />}
      {state.status === "error" && <SectionError onRetry={reload} />}
      {state.status === "ready" && (
        state.data.plots.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noPlots")}</p>
        ) : (
          <>
            <p className="text-2xl font-semibold text-land">{t("decimals", { value: formatNumber(state.data.totalDecimals, locale) })}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("landHelp", { perAcre: DECIMALS_PER_ACRE })}</p>
            <ul className="mt-4 divide-y divide-border text-sm">
              {state.data.plots.map((plot) => (
                <li key={plot.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="truncate">{plot.label}</span>
                  <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
                    {formatNumber(plot.amount, locale)} {t(plot.unit === "acre" ? "acreUnit" : "decimalUnit")}
                    <Button type="button" variant="ghost" size="icon" aria-label={t("editRecord")} onClick={() => setEditing(plot)}><Pencil aria-hidden="true" /></Button>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )
      )}
      {adding && <AddPlotDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
      {editing && <AddPlotDialog plot={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </FeatureCard>
  );
}

function AddPlotDialog({ plot, onClose, onSaved }: { plot?: PlotItem; onClose: () => void; onSaved: () => void }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const { result, pending, submit } = useSave((data) => {
    const input = {
      label: String(data.get("label") ?? ""),
      amount: Number(data.get("amount")),
      unit: String(data.get("unit") ?? "decimal"),
    };
    return plot ? updatePlotAction(plot.id, input, locale) : createPlotAction(input, locale);
  }, onSaved);
  return (
    <FormDialog title={plot ? t("editPlot") : t("addPlot")} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1.5 text-sm font-medium"><span>{t("plotName")}</span><MicField><input name="label" required maxLength={120} defaultValue={plot?.label ?? ""} className={inputClass} /></MicField></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-medium"><span>{t("amount")}</span><input name="amount" type="number" min={0.01} step={0.01} required defaultValue={plot?.amount} className={inputClass} /></label>
          <label className="block space-y-1.5 text-sm font-medium"><span>{t("unit")}</span>
            <select name="unit" defaultValue={plot?.unit ?? "decimal"} className={inputClass}>
              <option value="decimal">{t("decimalUnit")}</option>
              <option value="acre">{t("acreUnit")}</option>
            </select>
          </label>
        </div>
        <Feedback result={result} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t("formCancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("saving") : plot ? t("save") : t("formAdd")}</Button></div>
      </form>
    </FormDialog>
  );
}

// ---------- Crop monitoring ----------

export function CropCard() {
  const t = useTranslations("farmer");
  const loader = useCallback(() => loadCropPlansAction(), []);
  const { state, reload } = useSection<CropPlanView[]>(loader);
  const [adding, setAdding] = useState(false);
  const [listing, setListing] = useState(false);
  const [editing, setEditing] = useState<CropPlanView | null>(null);
  const plans = state.status === "ready" ? state.data : [];

  return (
    <FeatureCard testId="farmer-crops" title={t("cropMonitoring")} icon={Sprout} action={
      state.status === "ready" && (
        <div className="flex flex-wrap justify-end gap-2">
          {plans.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setListing(true)}>{t("seeAll")}</Button>}
          <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}><Plus aria-hidden="true" />{t("addCropPlan")}</Button>
        </div>
      )
    }>
      {state.status === "loading" && <Loading />}
      {state.status === "error" && <SectionError onRetry={reload} />}
      {state.status === "ready" && (
        plans.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noCropPlans")}</p>
        ) : (
          <div className="space-y-5">
            <CropProgress plan={plans[0]} />
          </div>
        )
      )}
      {listing && (
        <CropPlanList
          plans={plans}
          onEdit={(plan) => { setListing(false); setEditing(plan); }}
          onClose={() => setListing(false)}
        />
      )}
      {adding && <AddCropDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
      {editing && <AddCropDialog plan={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </FeatureCard>
  );
}

function CropProgress({ plan }: { plan: CropPlanView }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  const current = CROP_STAGES.indexOf(plan.stage as CropStage);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{plan.cropName}</p>
        <p className="text-sm text-muted-foreground">{t("daysProgress", { passed: formatNumber(plan.daysPassed, locale), total: formatNumber(plan.totalDays, locale) })}</p>
      </div>
      <ol className="mt-4 grid grid-cols-4 gap-1" aria-label={t("cropStages")}>
        {CROP_STAGES.map((stage, index) => (
          <li key={stage} aria-current={index === current ? "step" : undefined} className={`h-2 rounded-full ${index <= current ? "bg-primary" : "bg-border"}`} />
        ))}
      </ol>
      <p className="mt-2 text-xs font-medium text-primary">{t(`stage.${plan.stage}`)}</p>
    </div>
  );
}

function CropPlanList({ plans, onEdit, onClose }: { plans: CropPlanView[]; onEdit: (plan: CropPlanView) => void; onClose: () => void }) {
  const t = useTranslations("farmer");
  const locale = useLocale();
  return (
    <FormDialog title={t("cropPlans")} onClose={onClose}>
      <ul className="divide-y divide-border">
        {plans.map((plan) => (
          <li key={plan.id} className="space-y-2 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-medium">{plan.cropName}</p>
              <div className="flex items-center gap-1">
                <p className="text-xs text-muted-foreground">{formatDate(plan.startDate, locale)}</p>
                <Button type="button" variant="ghost" size="icon" aria-label={t("editRecord")} onClick={() => onEdit(plan)}><Pencil aria-hidden="true" /></Button>
              </div>
            </div>
            <CropProgress plan={plan} />
          </li>
        ))}
      </ul>
    </FormDialog>
  );
}

/** Add or edit a crop plan; the plot list comes from the farmer's land. */
export function AddCropDialog({ plan, draft, onClose, onSaved }: {
  plan?: CropPlanItem;
  /** Values to start a new crop with, from Krishi AI. */
  draft?: Partial<Pick<CropPlanItem, "cropName" | "variety" | "startDate" | "totalDays">>;
  onClose: () => void; onSaved: () => void;
}) {
  const start = plan ?? draft;
  const t = useTranslations("farmer");
  const locale = useLocale();
  const plotsLoader = useCallback(() => loadLandAction(), []);
  const { state: land } = useSection<Land>(plotsLoader);
  const plots = land.status === "ready" ? land.data.plots : [];
  const { result, pending, submit } = useSave((data) => {
    const input = {
      cropName: String(data.get("cropName") ?? ""),
      variety: String(data.get("variety") ?? ""),
      plotId: String(data.get("plotId") ?? ""),
      startDate: String(data.get("startDate") ?? ""),
      totalDays: Number(data.get("totalDays")),
    };
    return plan ? updateCropPlanAction(plan.id, input, locale) : createCropPlanAction(input, locale);
  }, onSaved);
  return (
    <FormDialog title={plan ? t("editCropPlan") : t("addCropPlan")} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1.5 text-sm font-medium"><span>{t("cropName")}</span><MicField><input name="cropName" required maxLength={80} defaultValue={start?.cropName ?? ""} className={inputClass} /></MicField></label>
        <label className="block space-y-1.5 text-sm font-medium"><span>{t("cropVariety")}</span><MicField><input name="variety" maxLength={60} placeholder={t("cropVarietyHint")} defaultValue={start?.variety ?? ""} className={inputClass} /></MicField></label>
        <label className="block space-y-1.5 text-sm font-medium">
          <span>{t("cropPlace")}</span>
          {/* Keyed so the saved plot shows once the plots have loaded. */}
          <select key={plots.length} name="plotId" defaultValue={plan?.plotId ?? ""} className={inputClass}>
            <option value="">{t("cropPlaceNone")}</option>
            {plots.map((plot) => <option key={plot.id} value={plot.id}>{plot.label}</option>)}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-medium"><span>{t("startDate")}</span><input name="startDate" type="date" required defaultValue={start?.startDate ?? todayIso()} className={dateInputClass} /></label>
          <label className="block space-y-1.5 text-sm font-medium"><span>{t("totalDays")}</span><input name="totalDays" type="number" min={1} max={365} step={1} required defaultValue={start?.totalDays} className={inputClass} /></label>
        </div>
        <Feedback result={result} />
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t("formCancel")}</Button><Button type="submit" disabled={pending}>{pending ? t("saving") : plan ? t("save") : t("formAdd")}</Button></div>
      </form>
    </FormDialog>
  );
}
