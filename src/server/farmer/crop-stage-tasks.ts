import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";
import { CROP_MILESTONES, cropStatus, elapsedDays, milestoneDays, type CropMilestone } from "@/lib/crop-deck";

/** A milestone reached longer ago than this is marked as seen without a task: the moment has passed. */
const FRESH_DAYS = 1;

/**
 * Gives every crop a one-day task, due today, when it has just reached a new milestone (sowing .. harvested).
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
      await tx.farmTask.create({
        data: { userId, title: titleFor(status.last, plan.cropName).slice(0, 120), dueDate: new Date(`${today}T00:00:00.000Z`) },
      });
    }
  });
}
