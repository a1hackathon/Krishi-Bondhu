import "server-only";

import type { withAuthRlsContext } from "@/server/auth/rls";

type Tx = Parameters<Parameters<typeof withAuthRlsContext>[1]>[0];

/** How far back a missed deadline or an ended alert still earns a notification, so a new account is not flooded. */
const LOOKBACK_DAYS = 7;

/**
 * Raises the farmer's time-based notifications that are due: missed task deadlines, alerts that ended, and
 * consultations less than a day away. Each one is raised once (unique recipient + kind + refId), and is dated
 * when it happened, not when the farmer next opened the app. Runs as the farmer, under RLS.
 */
export async function raiseDueNotifications(tx: Tx, userId: string): Promise<void> {
  // A deadline counts as missed from the start of the next day, Bangladesh time.
  await tx.$executeRaw`
    INSERT INTO "notifications" ("recipientId", "kind", "refId", "subject", "createdAt")
    SELECT t."userId", 'TASK_OVERDUE', t.id, left(t.title, 200), (t."dueDate" + 1)::timestamp AT TIME ZONE 'Asia/Dhaka'
    FROM "farm_tasks" t
    WHERE t."userId" = ${userId}::uuid AND NOT t."isCompleted"
      AND t."dueDate" < (now() AT TIME ZONE 'Asia/Dhaka')::date
      AND t."dueDate" >= (now() AT TIME ZONE 'Asia/Dhaka')::date - ${LOOKBACK_DAYS}::int
    ON CONFLICT ("recipientId", "kind", "refId") WHERE "refId" IS NOT NULL DO NOTHING`;
  await tx.$executeRaw`
    INSERT INTO "notifications" ("recipientId", "kind", "refId", "subject", "createdAt")
    SELECT ${userId}::uuid, 'ALERT_ENDED', a.id::uuid, left(a.title, 200), a."endedAt"
    FROM farmer_alert_history() a
    WHERE a.finished AND a."endedAt" >= now() - make_interval(days => ${LOOKBACK_DAYS}::int)
    ON CONFLICT ("recipientId", "kind", "refId") WHERE "refId" IS NOT NULL DO NOTHING`;
  await tx.$executeRaw`
    INSERT INTO "notifications" ("recipientId", "actorId", "kind", "refId", "createdAt")
    SELECT c."farmerId", c."officerId", 'MEETING_SOON', c.id, GREATEST(c."startsAt" - interval '1 day', c."createdAt")
    FROM "consultations" c
    WHERE c."farmerId" = ${userId}::uuid AND c.status = 'BOOKED'
      AND c."startsAt" > now() AND c."startsAt" <= now() + interval '1 day'
    ON CONFLICT ("recipientId", "kind", "refId") WHERE "refId" IS NOT NULL DO NOTHING`;
}

/** Tells the farmer a crop reached a new stage and its task was added. */
export async function notifyStageTask(tx: Tx, userId: string, taskId: string, title: string): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO "notifications" ("recipientId", "kind", "refId", "subject")
    VALUES (${userId}::uuid, 'TASK_NEW', ${taskId}::uuid, ${title.slice(0, 200)})
    ON CONFLICT ("recipientId", "kind", "refId") WHERE "refId" IS NOT NULL DO NOTHING`;
}
