-- Remembers which crop milestone already produced its automatic one-day task, so it is created once.
ALTER TABLE "crop_plans" ADD COLUMN "notifiedMilestone" integer;
ALTER TABLE "crop_plans" ADD CONSTRAINT "crop_plans_notifiedMilestone_check" CHECK ("notifiedMilestone" BETWEEN 0 AND 4);

GRANT UPDATE ("notifiedMilestone") ON "crop_plans" TO app_runtime;
