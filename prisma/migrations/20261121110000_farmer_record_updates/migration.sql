-- Farmer record editing (M4). Extends the create-and-read grants from
-- 20261121100000_farmer_records so an active farmer can update only their own
-- cost, income, cultivated plot, and crop plan rows. Column grants stay limited
-- to the editable fields; ownership and the active-farmer check come from RLS.

CREATE POLICY "cost_records_update_own" ON "cost_records" FOR UPDATE TO app_runtime
  USING ("userId" = app_current_farmer_id()) WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "income_records_update_own" ON "income_records" FOR UPDATE TO app_runtime
  USING ("userId" = app_current_farmer_id()) WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "cultivated_plots_update_own" ON "cultivated_plots" FOR UPDATE TO app_runtime
  USING ("userId" = app_current_farmer_id()) WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "crop_plans_update_own" ON "crop_plans" FOR UPDATE TO app_runtime
  USING ("userId" = app_current_farmer_id()) WITH CHECK ("userId" = app_current_farmer_id());

GRANT UPDATE ("title", "category", "amountTaka", "recordDate", "note") ON "cost_records" TO app_runtime;
GRANT UPDATE ("title", "amountTaka", "recordDate", "note") ON "income_records" TO app_runtime;
GRANT UPDATE ("label", "amount", "unit") ON "cultivated_plots" TO app_runtime;
GRANT UPDATE ("cropName", "startDate", "totalDays") ON "crop_plans" TO app_runtime;
