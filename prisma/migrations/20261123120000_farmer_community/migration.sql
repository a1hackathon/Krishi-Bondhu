-- Farmer community (M6): posts, likes, comments, reports, and notifications.
-- Any active farmer can read the feed. Writes are limited to the caller's own rows
-- (or, for likes/comments/reports, rows the caller creates as themselves). Admins
-- can read reports through app_current_admin_id(). Author profiles are read through
-- a narrow SECURITY DEFINER function, because users rows are owner-only.

CREATE TABLE "community_posts" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "authorId" uuid NOT NULL,
  "body" varchar(500) NOT NULL,
  "imageData" bytea,
  "imageMime" varchar(20),
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "community_posts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_posts_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "community_posts_image_check" CHECK (
    ("imageData" IS NULL AND "imageMime" IS NULL)
    OR ("imageData" IS NOT NULL AND "imageMime" IN ('image/jpeg', 'image/png', 'image/webp') AND octet_length("imageData") <= 2097152)
  )
);
CREATE INDEX "community_posts_createdAt_id_idx" ON "community_posts" ("createdAt" DESC, "id");
CREATE INDEX "community_posts_authorId_idx" ON "community_posts" ("authorId");

CREATE TABLE "community_post_likes" (
  "postId" uuid NOT NULL,
  "userId" uuid NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "community_post_likes_pkey" PRIMARY KEY ("postId", "userId"),
  CONSTRAINT "community_post_likes_postId_fkey" FOREIGN KEY ("postId") REFERENCES "community_posts"("id") ON DELETE CASCADE,
  CONSTRAINT "community_post_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
);

CREATE TABLE "community_comments" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "postId" uuid NOT NULL,
  "authorId" uuid NOT NULL,
  "body" varchar(300) NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "community_comments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_comments_postId_fkey" FOREIGN KEY ("postId") REFERENCES "community_posts"("id") ON DELETE CASCADE,
  CONSTRAINT "community_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE INDEX "community_comments_postId_createdAt_idx" ON "community_comments" ("postId", "createdAt");

CREATE TABLE "community_reports" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "postId" uuid NOT NULL,
  "reporterId" uuid NOT NULL,
  "reason" varchar(300),
  "status" varchar(10) NOT NULL DEFAULT 'OPEN',
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "community_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_reports_postId_fkey" FOREIGN KEY ("postId") REFERENCES "community_posts"("id") ON DELETE CASCADE,
  CONSTRAINT "community_reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "community_reports_status_check" CHECK ("status" IN ('OPEN', 'DONE')),
  CONSTRAINT "community_reports_post_reporter_key" UNIQUE ("postId", "reporterId")
);
CREATE INDEX "community_reports_status_createdAt_idx" ON "community_reports" ("status", "createdAt");

CREATE TABLE "notifications" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "recipientId" uuid NOT NULL,
  "actorId" uuid NOT NULL,
  "postId" uuid,
  "kind" varchar(20) NOT NULL,
  "readAt" timestamptz(6),
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notifications_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "notifications_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "notifications_postId_fkey" FOREIGN KEY ("postId") REFERENCES "community_posts"("id") ON DELETE CASCADE,
  CONSTRAINT "notifications_kind_check" CHECK ("kind" IN ('LIKE', 'COMMENT'))
);
CREATE INDEX "notifications_recipientId_createdAt_idx" ON "notifications" ("recipientId", "createdAt");

-- Author profile lookup for the feed: name and Expert flag only, no phone number.
-- Returns only active, non-disabled accounts and only to a signed-in farmer.
-- Expert means a verified, active Officer.
CREATE OR REPLACE FUNCTION community_author_profiles(author_ids uuid[])
  RETURNS TABLE (id text, "fullName" text, "isExpert" boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id::text, u."fullName"::text,
         (u.role = 'OFFICER' AND u."officerVerifiedAt" IS NOT NULL AND u.status = 'ACTIVE')
  FROM users u
  WHERE app_current_farmer_id() IS NOT NULL
    AND u.id = ANY(author_ids)
    AND u."disabledAt" IS NULL
$$;

-- Contact lookup for the profile dialog only. Phone is returned for one author at a time.
CREATE OR REPLACE FUNCTION community_author_contact(author_id uuid)
  RETURNS TABLE (id text, "fullName" text, "phoneNumber" text, "isExpert" boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id::text, u."fullName"::text, u."phoneNumber"::text,
         (u.role = 'OFFICER' AND u."officerVerifiedAt" IS NOT NULL AND u.status = 'ACTIVE')
  FROM users u
  WHERE app_current_farmer_id() IS NOT NULL
    AND u.id = author_id
    AND u."disabledAt" IS NULL
$$;

REVOKE ALL ON FUNCTION community_author_profiles(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION community_author_profiles(uuid[]) TO app_runtime;
REVOKE ALL ON FUNCTION community_author_contact(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION community_author_contact(uuid) TO app_runtime;

ALTER TABLE "community_posts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "community_post_likes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "community_comments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "community_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "community_posts_select_farmers" ON "community_posts" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IS NOT NULL);
CREATE POLICY "community_posts_insert_own" ON "community_posts" FOR INSERT TO app_runtime
  WITH CHECK ("authorId" = app_current_farmer_id());

CREATE POLICY "community_post_likes_select_farmers" ON "community_post_likes" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IS NOT NULL);
CREATE POLICY "community_post_likes_insert_own" ON "community_post_likes" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "community_post_likes_delete_own" ON "community_post_likes" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());

CREATE POLICY "community_comments_select_farmers" ON "community_comments" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IS NOT NULL);
CREATE POLICY "community_comments_insert_own" ON "community_comments" FOR INSERT TO app_runtime
  WITH CHECK ("authorId" = app_current_farmer_id());

CREATE POLICY "community_reports_select_own_or_admin" ON "community_reports" FOR SELECT TO app_runtime
  USING ("reporterId" = app_current_farmer_id() OR app_current_admin_id() IS NOT NULL);
CREATE POLICY "community_reports_insert_other_post" ON "community_reports" FOR INSERT TO app_runtime
  WITH CHECK (
    "reporterId" = app_current_farmer_id()
    AND EXISTS (
      SELECT 1 FROM "community_posts" p
      WHERE p.id = "postId" AND p."authorId" <> "reporterId"
    )
  );

CREATE POLICY "notifications_select_recipient" ON "notifications" FOR SELECT TO app_runtime
  USING ("recipientId" = app_current_farmer_id());
CREATE POLICY "notifications_insert_actor" ON "notifications" FOR INSERT TO app_runtime
  WITH CHECK ("actorId" = app_current_farmer_id() AND "recipientId" <> "actorId");
CREATE POLICY "notifications_update_recipient" ON "notifications" FOR UPDATE TO app_runtime
  USING ("recipientId" = app_current_farmer_id()) WITH CHECK ("recipientId" = app_current_farmer_id());

GRANT SELECT, INSERT ON "community_posts" TO app_runtime;
GRANT SELECT, INSERT, DELETE ON "community_post_likes" TO app_runtime;
GRANT SELECT, INSERT ON "community_comments" TO app_runtime;
GRANT SELECT, INSERT ON "community_reports" TO app_runtime;
GRANT SELECT, INSERT ON "notifications" TO app_runtime;
GRANT UPDATE ("readAt") ON "notifications" TO app_runtime;
