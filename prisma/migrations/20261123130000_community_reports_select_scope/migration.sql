-- M6 follow-up: the reports SELECT policy referenced app_current_admin_id(), which the
-- runtime role cannot execute (officer verification keeps it restricted). Every feed
-- load reads the caller's own report rows through a nested relation, so farmers were
-- denied with 42501. Scope reads to the reporter; admin report review (M8) will use its
-- own SECURITY DEFINER function instead of widening this policy.

DROP POLICY IF EXISTS "community_reports_select_own_or_admin" ON "community_reports";

CREATE POLICY "community_reports_select_own" ON "community_reports" FOR SELECT TO app_runtime
  USING ("reporterId" = app_current_farmer_id());
