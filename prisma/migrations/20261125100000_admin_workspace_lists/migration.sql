-- Admin workspace stage 1: Home metrics, recent activity, and paginated farmer/officer
-- lists with a location filter. Every function re-checks on the server that the caller is an
-- active Admin (app_current_admin_id). Runtime roles get EXECUTE only.

CREATE OR REPLACE FUNCTION admin_home_metrics()
  RETURNS TABLE (
    "farmerCount" bigint,
    "verifiedOfficerCount" bigint,
    "pendingOfficerCount" bigint,
    "openReportCount" bigint
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT count(*) FROM users u
       WHERE app_current_admin_id() IS NOT NULL AND u.role = 'FARMER' AND u."disabledAt" IS NULL),
    (SELECT count(*) FROM users u
       WHERE app_current_admin_id() IS NOT NULL AND u.role = 'OFFICER'
         AND u."officerVerifiedAt" IS NOT NULL AND u."disabledAt" IS NULL),
    (SELECT count(*) FROM users u
       WHERE app_current_admin_id() IS NOT NULL AND u.role = 'OFFICER'
         AND u.status = 'PENDING_VERIFICATION' AND u."disabledAt" IS NULL),
    (SELECT count(*) FROM community_reports r
       WHERE app_current_admin_id() IS NOT NULL AND r.status = 'OPEN')
$$;

CREATE OR REPLACE FUNCTION admin_recent_activity(max_rows integer)
  RETURNS TABLE (kind text, "subjectName" text, "occurredAt" timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM (
    SELECT 'ACCOUNT_CREATED'::text AS kind, u."fullName"::text AS "subjectName", u."createdAt" AS "occurredAt"
    FROM users u
    WHERE app_current_admin_id() IS NOT NULL AND u.role IN ('FARMER', 'OFFICER')
    UNION ALL
    SELECT 'REPORT_OPENED'::text, COALESCE(author."fullName", '')::text, r."createdAt"
    FROM community_reports r
    LEFT JOIN community_posts p ON p.id = r."postId"
    LEFT JOIN users author ON author.id = p."authorId"
    WHERE app_current_admin_id() IS NOT NULL AND r.status = 'OPEN'
  ) events
  ORDER BY events."occurredAt" DESC
  LIMIT greatest(1, least(max_rows, 50))
$$;

-- Lists farmers or officers. district_id and upazila_id are optional filters on the user's
-- location; page_size is capped at 50 and page_offset is never negative.
CREATE OR REPLACE FUNCTION admin_list_users(
  role_filter text,
  district_filter integer,
  upazila_filter integer,
  page_size integer,
  page_offset integer
)
  RETURNS TABLE (
    id text,
    "fullName" text,
    "phoneNumber" text,
    role text,
    status text,
    verified boolean,
    "upazilaName" text,
    "districtName" text,
    "createdAt" timestamptz,
    total_count bigint
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH matched AS (
    SELECT u.*, up.name AS up_name, d.name AS d_name
    FROM users u
    LEFT JOIN upazilas up ON up.id = u."upazilaId"
    LEFT JOIN districts d ON d.id = up.district_id
    WHERE app_current_admin_id() IS NOT NULL
      AND u.role::text = role_filter
      AND role_filter IN ('FARMER', 'OFFICER')
      AND (district_filter IS NULL OR d.id = district_filter)
      AND (upazila_filter IS NULL OR up.id = upazila_filter)
  )
  SELECT m.id::text, m."fullName"::text, m."phoneNumber"::text, m.role::text, m.status::text,
         (m."officerVerifiedAt" IS NOT NULL), m.up_name::text, m.d_name::text, m."createdAt",
         count(*) OVER ()
  FROM matched m
  ORDER BY m."createdAt" DESC, m.id
  LIMIT greatest(1, least(page_size, 50))
  OFFSET greatest(0, page_offset)
$$;

REVOKE ALL ON FUNCTION admin_home_metrics() FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_recent_activity(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_list_users(text, integer, integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_home_metrics() TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_recent_activity(integer) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_list_users(text, integer, integer, integer, integer) TO app_runtime;
