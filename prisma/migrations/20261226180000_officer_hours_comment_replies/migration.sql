-- A verified Krishi Doctor sets their own weekly hours (farmers book only inside them).
CREATE POLICY "expert_weekly_hours_write_own" ON "expert_weekly_hours" FOR ALL TO app_runtime
  USING ("userId" = app_current_officer_id())
  WITH CHECK ("userId" = app_current_officer_id());
GRANT INSERT, DELETE ON "expert_weekly_hours" TO app_runtime;

-- Comments: one level of replies, and authors may edit or delete their own comment (replies go with it).
ALTER TABLE "community_comments"
  ADD COLUMN "parentId" uuid REFERENCES "community_comments"("id") ON DELETE CASCADE,
  ADD COLUMN "editedAt" timestamptz(6);
CREATE INDEX "community_comments_parentId_idx" ON "community_comments" ("parentId");
CREATE POLICY "community_comments_update_own" ON "community_comments" FOR UPDATE TO app_runtime
  USING ("authorId" = app_current_member_id())
  WITH CHECK ("authorId" = app_current_member_id());
CREATE POLICY "community_comments_delete_own" ON "community_comments" FOR DELETE TO app_runtime
  USING ("authorId" = app_current_member_id());
GRANT UPDATE ("body", "editedAt") ON "community_comments" TO app_runtime;
GRANT DELETE ON "community_comments" TO app_runtime;
