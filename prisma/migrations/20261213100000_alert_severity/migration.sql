-- Alert severity: MEDIUM (default; every existing alert) or FATAL. Officers and admins choose it when
-- submitting or issuing; farmers and admins read it back.
-- Additive on purpose: the 5-argument submit/issue functions stay, so the previously deployed app keeps
-- working until the new build is live; new code calls the 6-argument versions below.

ALTER TABLE "farm_alerts" ADD COLUMN "severity" VARCHAR(10) NOT NULL DEFAULT 'MEDIUM';
ALTER TABLE "farm_alerts" ADD CONSTRAINT "farm_alerts_severity_check" CHECK ("severity" IN ('MEDIUM', 'FATAL'));

CREATE FUNCTION officer_submit_alert(title text, body text, district_id integer, upazila_id integer, ends_at timestamptz, severity text)
  RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_officer_id();
  new_id uuid;
BEGIN
  IF caller IS NULL OR severity NOT IN ('MEDIUM', 'FATAL')
     OR NOT alert_input_valid(title, body, district_id, upazila_id, ends_at) THEN
    RETURN NULL;
  END IF;

  INSERT INTO farm_alerts ("submittedById", "districtId", "upazilaId", "title", "body", "status", "endsAt", "severity")
  VALUES (caller, district_id, upazila_id, btrim(title), btrim(body), 'PENDING', ends_at, severity)
  RETURNING id INTO new_id;

  INSERT INTO farm_alert_actions ("alertId", "actorId", "kind") VALUES (new_id, caller, 'SUBMIT');
  RETURN new_id;
END
$$;

CREATE FUNCTION admin_issue_alert(title text, body text, district_id integer, upazila_id integer, ends_at timestamptz, severity text)
  RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_admin_id();
  new_id uuid;
BEGIN
  IF caller IS NULL OR severity NOT IN ('MEDIUM', 'FATAL')
     OR NOT alert_input_valid(title, body, district_id, upazila_id, ends_at) THEN
    RETURN NULL;
  END IF;

  INSERT INTO farm_alerts ("submittedById", "confirmedById", "confirmedAt", "districtId", "upazilaId", "title", "body", "status", "endsAt", "severity")
  VALUES (caller, caller, now(), district_id, upazila_id, btrim(title), btrim(body), 'ACTIVE', ends_at, severity)
  RETURNING id INTO new_id;

  INSERT INTO farm_alert_actions ("alertId", "actorId", "kind") VALUES (new_id, caller, 'ISSUE');
  RETURN new_id;
END
$$;

-- The list functions gain a severity column. A return type cannot change with CREATE OR REPLACE, so they are
-- recreated; the previous app reads rows by column name and ignores the new one.
DROP FUNCTION farmer_active_alerts();
CREATE FUNCTION farmer_active_alerts()
  RETURNS TABLE (
    id text,
    title text,
    body text,
    "districtName" text,
    "upazilaName" text,
    "endsAt" timestamptz,
    "createdAt" timestamptz,
    severity text
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (
    SELECT u."upazilaId" AS upazila_id, up.district_id
    FROM users u
    JOIN upazilas up ON up.id = u."upazilaId"
    WHERE u.id = app_current_farmer_id()
  )
  SELECT a.id::text, a.title::text, a.body::text, d.name::text, up.name::text, a."endsAt", a."createdAt", a.severity::text
  FROM farm_alerts a
  JOIN me ON a."districtId" = me.district_id
  JOIN districts d ON d.id = a."districtId"
  LEFT JOIN upazilas up ON up.id = a."upazilaId"
  WHERE a.status = 'ACTIVE'
    AND (a."upazilaId" IS NULL OR a."upazilaId" = me.upazila_id)
    AND (a."endsAt" IS NULL OR a."endsAt" > now())
  -- Fatal alerts first, then newest confirmed.
  ORDER BY (a.severity = 'FATAL') DESC, a."confirmedAt" DESC NULLS LAST, a."createdAt" DESC, a.id
  LIMIT 5
$$;

DROP FUNCTION admin_list_alerts(text, integer, integer, integer, integer);
CREATE FUNCTION admin_list_alerts(
  scope text,
  district_filter integer,
  upazila_filter integer,
  page_size integer,
  page_offset integer
)
  RETURNS TABLE (
    id text,
    title text,
    body text,
    status text,
    "districtName" text,
    "upazilaName" text,
    "submittedByName" text,
    "confirmedByName" text,
    "endsAt" timestamptz,
    "createdAt" timestamptz,
    total_count bigint,
    severity text
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH matched AS (
    SELECT a.*, d.name AS d_name, up.name AS up_name, s."fullName" AS s_name, c."fullName" AS c_name
    FROM farm_alerts a
    JOIN districts d ON d.id = a."districtId"
    LEFT JOIN upazilas up ON up.id = a."upazilaId"
    JOIN users s ON s.id = a."submittedById"
    LEFT JOIN users c ON c.id = a."confirmedById"
    WHERE app_current_admin_id() IS NOT NULL
      AND scope IN ('ONGOING', 'PAST')
      AND (district_filter IS NULL OR a."districtId" = district_filter)
      AND (upazila_filter IS NULL OR a."upazilaId" = upazila_filter)
      AND CASE
        WHEN scope = 'ONGOING' THEN a.status IN ('PENDING', 'ACTIVE') AND NOT (a."endsAt" IS NOT NULL AND a."endsAt" <= now())
        ELSE a.status = 'COMPLETED' OR (a.status IN ('PENDING', 'ACTIVE') AND a."endsAt" IS NOT NULL AND a."endsAt" <= now())
      END
  )
  SELECT m.id::text, m.title::text, m.body::text, m.status::text, m.d_name::text, m.up_name::text,
         m.s_name::text, m.c_name::text, m."endsAt", m."createdAt",
         count(*) OVER (), m.severity::text
  FROM matched m
  ORDER BY CASE WHEN m.status = 'PENDING' AND scope = 'ONGOING' THEN 0 ELSE 1 END, m."createdAt" DESC, m.id
  LIMIT greatest(1, least(page_size, 50))
  OFFSET greatest(0, page_offset)
$$;

REVOKE ALL ON FUNCTION officer_submit_alert(text, text, integer, integer, timestamptz, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_issue_alert(text, text, integer, integer, timestamptz, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION farmer_active_alerts() FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_list_alerts(text, integer, integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION officer_submit_alert(text, text, integer, integer, timestamptz, text) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_issue_alert(text, text, integer, integer, timestamptz, text) TO app_runtime;
GRANT EXECUTE ON FUNCTION farmer_active_alerts() TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_list_alerts(text, integer, integer, integer, integer) TO app_runtime;
