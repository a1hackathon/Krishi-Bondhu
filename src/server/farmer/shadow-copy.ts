import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";
import { currentCropStage, daysPassed, totalLandDecimals } from "./calculations";
import { getAccountProfile } from "@/server/profile";
import type { CostRecord, CropPlan, CultivatedPlot, FarmTask, IncomeRecord } from "@/generated/prisma/client";

export type FarmerShadowCopy = {
  readonly farmerName: string;
  readonly location: {
    readonly division?: string;
    readonly district?: string;
    readonly upazila?: string;
    readonly area?: string;
  } | null;
  readonly totalLandDecimals: number;
  readonly plots: ReadonlyArray<{ readonly label: string; readonly amount: number; readonly unit: string }>;
  /** Every crop plan, past ones too, so crop rotation on each plot can be judged. */
  readonly activeCrops: ReadonlyArray<{
    readonly cropName: string; readonly variety: string | null; readonly plot: string | null; readonly startDate: string;
    readonly daysPassed: number; readonly totalDays: number; readonly stage: string;
  }>;
  readonly tasksSummary: { readonly pending: number; readonly completed: number; readonly upcomingTitles: ReadonlyArray<string> };
  readonly cashflowSummary: { readonly totalCost: number; readonly totalIncome: number; readonly netProfit: number };
  readonly currentSeason: string;
};

function determineCurrentSeason(date = new Date()): string {
  const month = date.getMonth() + 1; // 1-12
  if (month >= 11 || month <= 2) {
    return "Rabi (Winter: Nov-Feb, ideal for wheat, potato, mustard, winter vegetables, boro seedbeds)";
  } else if (month >= 3 && month <= 6) {
    return "Kharif-1 (Early Summer/Pre-monsoon: Mar-Jun, ideal for aus rice, jute, summer vegetables, maize)";
  } else {
    return "Kharif-2 (Monsoon/Late Summer: Jul-Oct, ideal for aman rice, monsoon vegetables)";
  }
}

export async function getFarmerShadowCopy(userId: string): Promise<FarmerShadowCopy> {
  const [profile, farmData] = await Promise.all([
    getAccountProfile(userId),
    withAuthRlsContext(
      { userId },
      async (tx): Promise<{
        plots: CultivatedPlot[];
        crops: (CropPlan & { plot: { label: string } | null })[];
        tasks: FarmTask[];
        costs: CostRecord[];
        incomes: IncomeRecord[];
      }> => {
        const [plots, crops, tasks, costs, incomes] = await Promise.all([
          tx.cultivatedPlot.findMany({ where: { userId }, take: 50 }),
          tx.cropPlan.findMany({ where: { userId }, take: 50, orderBy: { startDate: "desc" }, include: { plot: { select: { label: true } } } }),
          tx.farmTask.findMany({ where: { userId }, take: 50 }),
          tx.costRecord.findMany({ where: { userId }, take: 100 }),
          tx.incomeRecord.findMany({ where: { userId }, take: 100 }),
        ]);
        return { plots, crops, tasks, costs, incomes };
      }
    ),
  ]);

  const plotsList = farmData.plots.map((p) => ({
    amount: Number(p.amount),
    unit: p.unit as "decimal" | "acre",
  }));
  const totalDecimals = totalLandDecimals(plotsList);

  const now = new Date();
  const activeCrops = farmData.crops.map((crop) => {
    const start = new Date(crop.startDate);
    const passed = daysPassed(start, crop.totalDays, now);
    const stage = currentCropStage(passed, crop.totalDays);
    return {
      cropName: crop.cropName,
      variety: crop.variety,
      plot: crop.plot?.label ?? null,
      startDate: crop.startDate.toISOString().slice(0, 10),
      daysPassed: passed,
      totalDays: crop.totalDays,
      stage,
    };
  });

  const pendingTasks = farmData.tasks.filter((t) => !t.isCompleted);
  const completedTasks = farmData.tasks.filter((t) => t.isCompleted);
  const upcomingTitles = pendingTasks.slice(0, 5).map((t) => t.title);

  const totalCost = farmData.costs.reduce((sum, c) => sum + c.amountTaka, 0);
  const totalIncome = farmData.incomes.reduce((sum, i) => sum + i.amountTaka, 0);

  const loc = profile?.location;
  const location = loc
    ? {
        division: loc.divisionName,
        district: loc.districtName,
        upazila: loc.upazilaName,
        area: loc.areaName ?? undefined,
      }
    : null;

  return Object.freeze({
    farmerName: profile?.fullName ?? "Farmer",
    location,
    totalLandDecimals: totalDecimals,
    plots: farmData.plots.map((p) => ({ label: p.label, amount: Number(p.amount), unit: p.unit })),
    activeCrops,
    tasksSummary: {
      pending: pendingTasks.length,
      completed: completedTasks.length,
      upcomingTitles,
    },
    cashflowSummary: {
      totalCost,
      totalIncome,
      netProfit: totalIncome - totalCost,
    },
    currentSeason: determineCurrentSeason(now),
  });
}
