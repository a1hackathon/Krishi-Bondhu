-- Farmers can edit a task's title and due date, and delete their own tasks.
-- Additive: the RLS owner check mirrors the existing farm_tasks policies.
GRANT UPDATE ("title", "dueDate") ON "farm_tasks" TO app_runtime;
GRANT DELETE ON "farm_tasks" TO app_runtime;

CREATE POLICY "farm_tasks_delete_own" ON "farm_tasks" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());
