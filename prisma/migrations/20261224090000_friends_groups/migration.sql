-- Friends between farmers, and Facebook-style groups (local upazila groups and topic groups).

-- True for an active, non-disabled farmer account. Lets policies check another user's role through users RLS.
CREATE FUNCTION is_active_farmer(user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM users WHERE id = user_id AND role = 'FARMER' AND status = 'ACTIVE' AND "disabledAt" IS NULL)
$$;
REVOKE ALL ON FUNCTION is_active_farmer(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_active_farmer(uuid) TO app_runtime;

CREATE TABLE "friendships" (
  "requesterId" uuid NOT NULL,
  "addresseeId" uuid NOT NULL,
  "status" varchar(10) NOT NULL DEFAULT 'PENDING',
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  "respondedAt" timestamptz(6),
  CONSTRAINT "friendships_pkey" PRIMARY KEY ("requesterId", "addresseeId"),
  CONSTRAINT "friendships_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "friendships_addresseeId_fkey" FOREIGN KEY ("addresseeId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "friendships_status_check" CHECK ("status" IN ('PENDING', 'ACCEPTED')),
  CONSTRAINT "friendships_not_self_check" CHECK ("requesterId" <> "addresseeId")
);
-- One row per pair, whichever side asked.
CREATE UNIQUE INDEX "friendships_pair_key" ON "friendships" (LEAST("requesterId", "addresseeId"), GREATEST("requesterId", "addresseeId"));
CREATE INDEX "friendships_addresseeId_idx" ON "friendships" ("addresseeId");

CREATE TABLE "community_groups" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "name" varchar(80) NOT NULL,
  "description" varchar(300),
  -- Set for a local farmers' group of one upazila; NULL for a topic group.
  "upazilaId" integer REFERENCES upazilas(id),
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "community_groups_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "community_group_members" (
  "groupId" uuid NOT NULL,
  "userId" uuid NOT NULL,
  "role" varchar(10) NOT NULL DEFAULT 'MEMBER',
  "joinedAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "community_group_members_pkey" PRIMARY KEY ("groupId", "userId"),
  CONSTRAINT "community_group_members_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "community_groups"("id") ON DELETE CASCADE,
  CONSTRAINT "community_group_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "community_group_members_role_check" CHECK ("role" IN ('MEMBER', 'ADMIN'))
);
CREATE INDEX "community_group_members_userId_idx" ON "community_group_members" ("userId");

ALTER TABLE "community_posts" ADD COLUMN "groupId" uuid REFERENCES "community_groups"("id") ON DELETE CASCADE;
CREATE INDEX "community_posts_groupId_createdAt_idx" ON "community_posts" ("groupId", "createdAt" DESC);

ALTER TABLE "notifications" DROP CONSTRAINT "notifications_kind_check",
  ADD CONSTRAINT "notifications_kind_check" CHECK ("kind" IN ('LIKE', 'COMMENT', 'FRIEND_REQUEST', 'FRIEND_ACCEPT'));

ALTER TABLE "friendships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "community_groups" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "community_group_members" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "friendships_select_party" ON "friendships" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IN ("requesterId", "addresseeId"));
CREATE POLICY "friendships_insert_request" ON "friendships" FOR INSERT TO app_runtime
  WITH CHECK ("requesterId" = app_current_farmer_id() AND "status" = 'PENDING' AND is_active_farmer("addresseeId"));
CREATE POLICY "friendships_accept_addressee" ON "friendships" FOR UPDATE TO app_runtime
  USING ("addresseeId" = app_current_farmer_id() AND "status" = 'PENDING')
  WITH CHECK ("addresseeId" = app_current_farmer_id() AND "status" = 'ACCEPTED');
-- Decline, cancel and unfriend all delete the row.
CREATE POLICY "friendships_delete_party" ON "friendships" FOR DELETE TO app_runtime
  USING (app_current_farmer_id() IN ("requesterId", "addresseeId"));

CREATE POLICY "community_groups_select_farmers" ON "community_groups" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IS NOT NULL);

CREATE POLICY "community_group_members_select_farmers" ON "community_group_members" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IS NOT NULL);
CREATE POLICY "community_group_members_join_self" ON "community_group_members" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id() AND "role" = 'MEMBER');
CREATE POLICY "community_group_members_leave_self" ON "community_group_members" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());

-- A farmer can post in a group only as a member.
DROP POLICY "community_posts_insert_own" ON "community_posts";
CREATE POLICY "community_posts_insert_own" ON "community_posts" FOR INSERT TO app_runtime
  WITH CHECK (
    "authorId" = app_current_farmer_id()
    AND ("groupId" IS NULL OR EXISTS (
      SELECT 1 FROM "community_group_members" m WHERE m."groupId" = "community_posts"."groupId" AND m."userId" = "authorId"
    ))
  );

GRANT SELECT, INSERT, DELETE ON "friendships" TO app_runtime;
GRANT UPDATE ("status", "respondedAt") ON "friendships" TO app_runtime;
GRANT SELECT ON "community_groups" TO app_runtime;
GRANT SELECT, INSERT, DELETE ON "community_group_members" TO app_runtime;
