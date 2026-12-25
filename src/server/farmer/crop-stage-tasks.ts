import "server-only";

import { getTranslations } from "next-intl/server";
import { withAuthRlsContext } from "@/server/auth/rls";
import { logger } from "@/server/logger";
import { notifyStageTask } from "./notifications";
import { CROP_MILESTONES, cropStatus, elapsedDays, milestoneDays, type CropMilestone } from "@/lib/crop-deck";

/** A milestone reached longer ago than this is marked as seen without a task: the moment has passed. */
const FRESH_DAYS = 1;

/**
 * Gives every crop a one-day task, due today, when it has just reached a new milestone (sowing .. harvested),
 * and tells the farmer with a notification.
 * Each milestone is claimed with a conditional update first, so parallel loads never create it twice.
 */
export async function syncCropStageTasks(
  userId: string,
  today: string,
  titleFor: (milestone: CropMilestone, cropName: string) => string,
): Promise<void> {
  await withAuthRlsContext({ userId }, async (tx) => {
    const plans = await tx.cropPlan.findMany({ where: { userId }, take: 200 });
    for (const plan of plans) {
      const startDate = plan.startDate.toISOString().slice(0, 10);
      const status = cropStatus(startDate, plan.totalDays, today);
      if (!status) continue;
      const reached = CROP_MILESTONES.indexOf(status.last);
      if (plan.notifiedMilestone !== null && plan.notifiedMilestone >= reached) continue;
      const claimed = await tx.cropPlan.updateMany({
        where: { id: plan.id, userId, OR: [{ notifiedMilestone: null }, { notifiedMilestone: { lt: reached } }] },
        data: { notifiedMilestone: reached },
      });
      const since = elapsedDays(startDate, today) - milestoneDays(plan.totalDays)[reached];
      if (claimed.count !== 1 || since > FRESH_DAYS) continue;
      const task = await tx.farmTask.create({
        data: { userId, title: titleFor(status.last, plan.cropName).slice(0, 120), dueDate: new Date(`${today}T00:00:00.000Z`) },
        select: { id: true, title: true },
      });
      await notifyStageTask(tx, userId, task.id, task.title);
    }
  });
}

/** Runs the stage task check with Bangla titles (whatever the app language, for now); a failure is only logged. */
export async function syncStageTasks(userId: string, today: string): Promise<void> {
  try {
    const t = await getTranslations({ locale: "bn", namespace: "farmer" });
    await syncCropStageTasks(userId, today, (milestone, crop) => t(`stageTask_${milestone}`, { crop }));
  } catch (error) {
    logger.error("Crop stage task sync failed.", { error: error instanceof Error ? error.message : "unknown" });
  }
}
