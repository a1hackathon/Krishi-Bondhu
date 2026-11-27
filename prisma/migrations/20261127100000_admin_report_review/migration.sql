-- M8 stage 4: admin review of reported community posts.
-- A report stays OPEN until an admin marks its post Done; Done sets every OPEN report on that post to DONE,
-- which removes the post from the list. The post itself is not changed. Each Done writes one audit row
-- to community_report_actions. That table has RLS on and no runtime grants.

CREATE TABLE "community_report_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "postId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "reportCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

    CONSTRAINT "community_report_actions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "community_report_actions_kind_check" CHECK ("kind" IN ('RESOLVE'))
);

CREATE INDEX "community_report_actions_postId_createdAt_idx" ON "community_report_actions"("postId", "createdAt");

ALTER TABLE "community_report_actions" ADD CONSTRAINT "community_report_actions_postId_fkey"
    FOREIGN KEY ("postId") REFERENCES "community_posts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "community_report_actions" ADD CONSTRAINT "community_report_actions_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "community_report_actions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "community_report_actions" FROM PUBLIC;
REVOKE ALL ON "community_report_actions" FROM app_runtime;

-- Reported posts that still have OPEN reports, oldest report first. The location filter uses the post
-- author's account location, because posts carry no location of their own. Filters are optional.
CREATE OR REPLACE FUNCTION admin_list_reports(
  district_filter integer,
  upazila_filter integer,
  page_size integer,
  page_offset integer
)
  RETURNS TABLE (
    "postId" text,
    "authorName" text,
    "reportCount" bigint,
    "firstReportedAt" timestamptz,
    "districtName" text,
    "upazilaName" text,
    total_count bigint
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH grouped AS (
    SELECT p.id AS post_id, p."authorId" AS author_id, count(r.id) AS report_count,
           min(r."createdAt") AS first_reported_at
    FROM community_reports r
    JOIN community_posts p ON p.id = r."postId"
    WHERE r.status = 'OPEN' AND app_current_admin_id() IS NOT NULL
    GROUP BY p.id, p."authorId"
  ),
  located AS (
    SELECT g.*, u."fullName" AS author_name, d.name AS d_name, up.name AS up_name, up.district_id AS d_id, up.id AS up_id
    FROM grouped g
    JOIN users u ON u.id = g.author_id
    LEFT JOIN upazilas up ON up.id = u."upazilaId"
    LEFT JOIN districts d ON d.id = up.district_id
    WHERE (district_filter IS NULL OR up.district_id = district_filter)
      AND (upazila_filter IS NULL OR up.id = upazila_filter)
  )
  SELECT l.post_id::text, l.author_name::text, l.report_count, l.first_reported_at,
         l.d_name::text, l.up_name::text, count(*) OVER ()
  FROM located l
  ORDER BY l.first_reported_at ASC, l.post_id
  LIMIT greatest(1, least(page_size, 50))
  OFFSET greatest(0, page_offset)
$$;

-- Post preview for the Check dialog: text, author name, whether an image is attached, and the report count.
CREATE OR REPLACE FUNCTION admin_report_preview(p_post_id uuid)
  RETURNS TABLE (
    "postId" text,
    body text,
    "authorName" text,
    "hasImage" boolean,
    "createdAt" timestamptz,
    "reportCount" bigint
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id::text, p.body::text, u."fullName"::text, (p."imageData" IS NOT NULL), p."createdAt",
         (SELECT count(*) FROM community_reports r WHERE r."postId" = p.id AND r.status = 'OPEN')
  FROM community_posts p
  JOIN users u ON u.id = p."authorId"
  WHERE p.id = p_post_id AND app_current_admin_id() IS NOT NULL
$$;

-- Comments on a reported post, oldest first, for the Check dialog.
CREATE OR REPLACE FUNCTION admin_report_comments(p_post_id uuid)
  RETURNS TABLE (id text, "authorName" text, body text, "createdAt" timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id::text, u."fullName"::text, c.body::text, c."createdAt"
  FROM community_comments c
  JOIN users u ON u.id = c."authorId"
  WHERE c."postId" = p_post_id AND app_current_admin_id() IS NOT NULL
  ORDER BY c."createdAt" ASC, c.id
$$;

-- Marks every OPEN report on the post DONE. Returns the number of reports resolved, or 0 when the caller
-- is not an Admin or the post has no OPEN reports (nothing changes and nothing is audited).
CREATE OR REPLACE FUNCTION admin_resolve_report(p_post_id uuid) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_admin_id();
  resolved integer;
BEGIN
  IF caller IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE community_reports
  SET status = 'DONE'
  WHERE "postId" = p_post_id AND status = 'OPEN';
  GET DIAGNOSTICS resolved = ROW_COUNT;

  IF resolved = 0 THEN
    RETURN 0;
  END IF;

  INSERT INTO community_report_actions ("postId", "actorId", kind, "reportCount")
  VALUES (p_post_id, caller, 'RESOLVE', resolved);
  RETURN resolved;
END
$$;

-- Number of posts that still have OPEN reports, for the Reports badge.
CREATE OR REPLACE FUNCTION admin_open_report_count() RETURNS integer
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN app_current_admin_id() IS NULL THEN 0 ELSE (
    SELECT count(DISTINCT r."postId")::integer FROM community_reports r WHERE r.status = 'OPEN'
  ) END
$$;

REVOKE ALL ON FUNCTION admin_list_reports(integer, integer, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_report_preview(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_report_comments(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_resolve_report(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_open_report_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_list_reports(integer, integer, integer, integer) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_report_preview(uuid) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_report_comments(uuid) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_resolve_report(uuid) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_open_report_count() TO app_runtime;
