import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";
import type { LandUnit } from "./calculations";
import type { Prisma } from "@/generated/prisma/client";

/** createdAt and completedAt are ISO timestamps, used to order undated and completed tasks. */
export type FarmTaskItem = { id: string; title: string; dueDate: string | null; isCompleted: boolean; createdAt: string; completedAt: string | null };
export type CashRecord = { id: string; title: string; category: string | null; amountTaka: number; recordDate: string; note: string | null };
export type PlotItem = { id: string; label: string; amount: number; unit: LandUnit };
export type CropPlanItem = {
  id: string; cropName: string; variety: string | null; startDate: string; totalDays: number; plotId: string | null; plotLabel: string | null;
};

export type TaskInput = { title: string; dueDate: string | null };
export type CostInput = { title: string; category: string; amountTaka: number; recordDate: string; note: string | null };
export type IncomeInput = { title: string; amountTaka: number; recordDate: string; note: string | null };
export type PlotInput = { label: string; amount: number; unit: LandUnit };
export type CropPlanInput = { cropName: string; variety: string | null; startDate: string; totalDays: number; plotId: string | null };

const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
const toDate = (isoDate: string) => new Date(`${isoDate}T00:00:00.000Z`);

export async function listFarmTasks(userId: string): Promise<FarmTaskItem[]> {
  const rows = await withAuthRlsContext({ userId }, (tx) => tx.farmTask.findMany({
    orderBy: [{ isCompleted: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
    take: 200,
  }));
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    dueDate: row.dueDate ? dateOnly(row.dueDate) : null,
    isCompleted: row.isCompleted,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  }));
}

export async function createFarmTask(userId: string, input: TaskInput): Promise<void> {
  await withAuthRlsContext({ userId }, (tx) => tx.farmTask.create({
    data: { userId, title: input.title, dueDate: input.dueDate ? toDate(input.dueDate) : null },
  }));
}

export async function updateFarmTask(userId: string, taskId: string, input: TaskInput): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const result = await tx.farmTask.updateMany({
      where: { id: taskId, userId },
      data: { title: input.title, dueDate: input.dueDate ? toDate(input.dueDate) : null, updatedAt: new Date() },
    });
    return result.count === 1;
  });
}

/** Deletes the farmer's own tasks among the given ids; returns how many were deleted. */
export async function deleteFarmTasks(userId: string, taskIds: string[]): Promise<number> {
  return withAuthRlsContext({ userId }, async (tx) => (await tx.farmTask.deleteMany({ where: { id: { in: taskIds }, userId } })).count);
}

export async function setFarmTaskCompleted(userId: string, taskId: string, completed: boolean): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const result = await tx.farmTask.updateMany({
      where: { id: taskId, userId },
      data: { isCompleted: completed, completedAt: completed ? new Date() : null, updatedAt: new Date() },
    });
    return result.count === 1;
  });
}

export async function listCashflow(userId: string): Promise<{ costs: CashRecord[]; incomes: CashRecord[] }> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const [costs, incomes] = await Promise.all([
      tx.costRecord.findMany({ orderBy: [{ recordDate: "desc" }, { createdAt: "desc" }], take: 200 }),
      tx.incomeRecord.findMany({ orderBy: [{ recordDate: "desc" }, { createdAt: "desc" }], take: 200 }),
    ]);
    return {
      costs: costs.map((row) => ({ id: row.id, title: row.title, category: row.category, amountTaka: row.amountTaka, recordDate: dateOnly(row.recordDate), note: row.note })),
      incomes: incomes.map((row) => ({ id: row.id, title: row.title, category: null, amountTaka: row.amountTaka, recordDate: dateOnly(row.recordDate), note: row.note })),
    };
  });
}

/** Deletes the farmer's own cost and income records among the given ids, in one transaction. */
export async function deleteCashRecords(userId: string, ids: { costIds: string[]; incomeIds: string[] }): Promise<number> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const costs = await tx.costRecord.deleteMany({ where: { id: { in: ids.costIds }, userId } });
    const incomes = await tx.incomeRecord.deleteMany({ where: { id: { in: ids.incomeIds }, userId } });
    return costs.count + incomes.count;
  });
}

export async function createCostRecord(userId: string, input: CostInput): Promise<void> {
  await withAuthRlsContext({ userId }, (tx) => tx.costRecord.create({
    data: { userId, title: input.title, category: input.category, amountTaka: input.amountTaka, recordDate: toDate(input.recordDate), note: input.note },
  }));
}

export async function createIncomeRecord(userId: string, input: IncomeInput): Promise<void> {
  await withAuthRlsContext({ userId }, (tx) => tx.incomeRecord.create({
    data: { userId, title: input.title, amountTaka: input.amountTaka, recordDate: toDate(input.recordDate), note: input.note },
  }));
}

export async function updateCostRecord(userId: string, recordId: string, input: CostInput): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const result = await tx.costRecord.updateMany({
      where: { id: recordId, userId },
      data: { title: input.title, category: input.category, amountTaka: input.amountTaka, recordDate: toDate(input.recordDate), note: input.note },
    });
    return result.count === 1;
  });
}

export async function updateIncomeRecord(userId: string, recordId: string, input: IncomeInput): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const result = await tx.incomeRecord.updateMany({
      where: { id: recordId, userId },
      data: { title: input.title, amountTaka: input.amountTaka, recordDate: toDate(input.recordDate), note: input.note },
    });
    return result.count === 1;
  });
}

export async function listPlots(userId: string): Promise<PlotItem[]> {
  const rows = await withAuthRlsContext({ userId }, (tx) => tx.cultivatedPlot.findMany({ orderBy: { createdAt: "asc" }, take: 200 }));
  return rows.map((row) => ({ id: row.id, label: row.label, amount: Number(row.amount), unit: row.unit as LandUnit }));
}

export async function createPlot(userId: string, input: PlotInput): Promise<void> {
  await withAuthRlsContext({ userId }, (tx) => tx.cultivatedPlot.create({
    data: { userId, label: input.label, amount: input.amount, unit: input.unit },
  }));
}

export async function updatePlot(userId: string, plotId: string, input: PlotInput): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const result = await tx.cultivatedPlot.updateMany({
      where: { id: plotId, userId },
      data: { label: input.label, amount: input.amount, unit: input.unit },
    });
    return result.count === 1;
  });
}

export async function listCropPlans(userId: string): Promise<CropPlanItem[]> {
  const rows = await withAuthRlsContext({ userId }, (tx) => tx.cropPlan.findMany({
    orderBy: { startDate: "desc" }, take: 200, include: { plot: { select: { label: true } } },
  }));
  return rows.map((row) => ({
    id: row.id, cropName: row.cropName, variety: row.variety, startDate: dateOnly(row.startDate), totalDays: row.totalDays,
    plotId: row.plotId, plotLabel: row.plot?.label ?? null,
  }));
}

function cropData(input: CropPlanInput) {
  return { cropName: input.cropName, variety: input.variety, startDate: toDate(input.startDate), totalDays: input.totalDays, plotId: input.plotId };
}

/** A foreign key does not see row security, so the plot must be checked to be the farmer's own. */
async function ownsPlot(tx: Prisma.TransactionClient, userId: string, plotId: string | null) {
  return plotId === null || (await tx.cultivatedPlot.count({ where: { id: plotId, userId } })) === 1;
}

export async function createCropPlan(userId: string, input: CropPlanInput): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    if (!(await ownsPlot(tx, userId, input.plotId))) return false;
    await tx.cropPlan.create({ data: { userId, ...cropData(input) } });
    return true;
  });
}

export async function updateCropPlan(userId: string, planId: string, input: CropPlanInput): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    if (!(await ownsPlot(tx, userId, input.plotId))) return false;
    const result = await tx.cropPlan.updateMany({
      where: { id: planId, userId },
      // New dates mean new milestones: let the automatic stage tasks start over.
      data: { ...cropData(input), notifiedMilestone: null },
    });
    return result.count === 1;
  });
}

export async function deleteCropPlans(userId: string, planIds: string[]): Promise<number> {
  const result = await withAuthRlsContext({ userId }, (tx) => tx.cropPlan.deleteMany({ where: { id: { in: planIds }, userId } }));
  return result.count;
}

export type FarmerAlertItem = {
  id: string;
  title: string;
  body: string;
  districtName: string;
  upazilaName: string | null;
  endsAt: string | null;
  createdAt: string;
  severity: "MEDIUM" | "FATAL";
};

export async function listFarmerActiveAlerts(userId: string): Promise<FarmerAlertItem[]> {
  const rows = await withAuthRlsContext({ userId }, (tx) => tx.$queryRaw<
    {
      id: string;
      title: string;
      body: string;
      districtName: string;
      upazilaName: string | null;
      endsAt: Date | null;
      createdAt: Date;
      severity: "MEDIUM" | "FATAL";
    }[]
  >`SELECT * FROM farmer_active_alerts()`);
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    districtName: row.districtName,
    upazilaName: row.upazilaName,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    severity: row.severity,
  }));
}

/** `endedAt`: when a finished alert stopped (null while active). */
export type FarmerAlertHistoryItem = FarmerAlertItem & { finished: boolean; endedAt: string | null };

/** Active and finished alerts for the farmer's area, active first; up to 50. */
export async function listFarmerAlertHistory(userId: string): Promise<FarmerAlertHistoryItem[]> {
  const rows = await withAuthRlsContext({ userId }, (tx) => tx.$queryRaw<
    {
      id: string;
      title: string;
      body: string;
      districtName: string;
      upazilaName: string | null;
      endsAt: Date | null;
      createdAt: Date;
      severity: "MEDIUM" | "FATAL";
      finished: boolean;
      endedAt: Date | null;
    }[]
  >`SELECT * FROM farmer_alert_history()`);
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    districtName: row.districtName,
    upazilaName: row.upazilaName,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    severity: row.severity,
    finished: row.finished,
    endedAt: row.endedAt ? row.endedAt.toISOString() : null,
  }));
}
