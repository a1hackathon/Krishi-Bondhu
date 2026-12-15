-- Crop kind (variety) and planting place (plot) on crop plans, and deleting own crop plans.
ALTER TABLE "crop_plans" ADD COLUMN "variety" varchar(60);
ALTER TABLE "crop_plans" ADD COLUMN "plotId" uuid;
ALTER TABLE "crop_plans" ADD CONSTRAINT "crop_plans_plotId_fkey"
  FOREIGN KEY ("plotId") REFERENCES "cultivated_plots"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "crop_plans_plotId_idx" ON "crop_plans" ("plotId");

GRANT UPDATE ("variety", "plotId") ON "crop_plans" TO app_runtime;

GRANT DELETE ON "crop_plans" TO app_runtime;
CREATE POLICY "crop_plans_delete_own" ON "crop_plans" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());
