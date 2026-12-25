-- Notifications the app itself raises for a farmer, besides likes, comments and friend requests:
--   TASK_NEW      a crop reached a new stage and its task was added (refId = farm_tasks.id)
--   TASK_OVERDUE  a task's deadline passed while it was still unfinished (refId = farm_tasks.id)
--   ALERT_ENDED   an alert for the farmer's area ended (refId = farm_alerts.id)
--   MEETING_SOON  a booked consultation is less than a day away (refId = consultations.id, actor = the officer)
-- "subject" keeps the task or alert title as it was. The unique (recipient, kind, refId) index makes each one
-- fire once, however often the farmer opens the app. Task and alert ones have no actor.

ALTER TABLE "notifications"
  ALTER COLUMN "actorId" DROP NOT NULL,
  ADD COLUMN "refId" uuid,
  ADD COLUMN "subject" varchar(200),
  DROP CONSTRAINT "notifications_kind_check",
  ADD CONSTRAINT "notifications_kind_check" CHECK ("kind" IN (
    'LIKE', 'COMMENT', 'FRIEND_REQUEST', 'FRIEND_ACCEPT', 'TASK_NEW', 'TASK_OVERDUE', 'ALERT_ENDED', 'MEETING_SOON'));

CREATE UNIQUE INDEX "notifications_recipient_kind_ref_key" ON "notifications" ("recipientId", "kind", "refId")
  WHERE "refId" IS NOT NULL;

-- A farmer may raise these kinds only for themself. The actor policy above still covers likes and comments.
CREATE POLICY "notifications_insert_self" ON "notifications" FOR INSERT TO app_runtime
  WITH CHECK ("recipientId" = app_current_farmer_id()
    AND "kind" IN ('TASK_NEW', 'TASK_OVERDUE', 'ALERT_ENDED', 'MEETING_SOON'));
