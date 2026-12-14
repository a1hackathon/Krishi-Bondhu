-- Farmers can delete their own cost and income records (Finance window).
-- Additive: the RLS owner check mirrors the existing cost/income policies.
GRANT DELETE ON "cost_records" TO app_runtime;
GRANT DELETE ON "income_records" TO app_runtime;

CREATE POLICY "cost_records_delete_own" ON "cost_records" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "income_records_delete_own" ON "income_records" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());
