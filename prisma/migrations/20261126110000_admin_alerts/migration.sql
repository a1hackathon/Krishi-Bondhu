-- Alerts for M8 stage 3: verified officers submit, admins confirm, issue, and complete them.
-- Lifecycle: PENDING (officer submission) -> ACTIVE (admin confirm, or admin issue) -> COMPLETED (Done).
-- An alert whose endsAt has passed is "past" at query time; a PENDING alert that lapses unconfirmed is past too.
-- Both tables have RLS enabled and no grants for app_runtime; only the SECURITY DEFINER functions touch them.

CREATE TABLE "farm_alerts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "submittedById" UUID NOT NULL,
    "confirmedById" UUID,
    "districtId" INTEGER NOT NULL,
    "upazilaId" INTEGER,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "status" VARCHAR(10) NOT NULL,
    "endsAt" TIMESTAMPTZ(6),
    "confirmedAt" TIMESTAMPTZ(6),
    "completedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

    CONSTRAINT "farm_alerts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "farm_alerts_status_check" CHECK ("status" IN ('PENDING', 'ACTIVE', 'COMPLETED')),
    CONSTRAINT "farm_alerts_title_check" CHECK (char_length(btrim("title")) > 0),
    CONSTRAINT "farm_alerts_body_check" CHECK (char_length(btrim("body")) > 0),
    CONSTRAINT "farm_alerts_confirmed_check" CHECK ("status" = 'PENDING' OR "confirmedById" IS NOT NULL)
);

CREATE INDEX "farm_alerts_status_createdAt_idx" ON "farm_alerts"("status", "createdAt");
CREATE INDEX "farm_alerts_districtId_idx" ON "farm_alerts"("districtId");

ALTER TABLE "farm_alerts" ADD CONSTRAINT "farm_alerts_submittedById_fkey"
    FOREIGN KEY ("submittedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "farm_alerts" ADD CONSTRAINT "farm_alerts_confirmedById_fkey"
    FOREIGN KEY ("confirmedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "farm_alerts" ADD CONSTRAINT "farm_alerts_districtId_fkey"
    FOREIGN KEY ("districtId") REFERENCES "districts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "farm_alerts" ADD CONSTRAINT "farm_alerts_upazilaId_fkey"
    FOREIGN KEY ("upazilaId") REFERENCES "upazilas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "farm_alert_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "alertId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

    CONSTRAINT "farm_alert_actions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "farm_alert_actions_kind_check" CHECK ("kind" IN ('SUBMIT', 'ISSUE', 'CONFIRM', 'COMPLETE'))
);

CREATE INDEX "farm_alert_actions_alertId_createdAt_idx" ON "farm_alert_actions"("alertId", "createdAt");

ALTER TABLE "farm_alert_actions" ADD CONSTRAINT "farm_alert_actions_alertId_fkey"
    FOREIGN KEY ("alertId") REFERENCES "farm_alerts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "farm_alert_actions" ADD CONSTRAINT "farm_alert_actions_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "farm_alerts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "farm_alert_actions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "farm_alerts" FROM PUBLIC;
REVOKE ALL ON "farm_alerts" FROM app_runtime;
REVOKE ALL ON "farm_alert_actions" FROM PUBLIC;
REVOKE ALL ON "farm_alert_actions" FROM app_runtime;

-- Shared input check for submissions. Returns true only when the title and body are 1-120 and 1-1000
-- characters, the district exists, the upazila (if given) belongs to that district, and endsAt is
-- either empty or in the future. Called only from SECURITY DEFINER functions, so it is not granted.
CREATE OR REPLACE FUNCTION alert_input_valid(title text, body text, district_id integer, upazila_id integer, ends_at timestamptz)
  RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT char_length(btrim(title)) BETWEEN 1 AND 120
    AND char_length(btrim(body)) BETWEEN 1 AND 1000
    AND EXISTS (SELECT 1 FROM districts d WHERE d.id = district_id)
    AND (upazila_id IS NULL OR EXISTS (SELECT 1 FROM upazilas up WHERE up.id = upazila_id AND up.district_id = district_id))
    AND (ends_at IS NULL OR ends_at > now())
$$;

REVOKE ALL ON FUNCTION alert_input_valid(text, text, integer, integer, timestamptz) FROM PUBLIC;

-- Officer submission. Returns the new alert id, or NULL when the caller is not a verified active officer
-- or the input is invalid. The alert waits for admin confirmation.
CREATE OR REPLACE FUNCTION officer_submit_alert(title text, body text, district_id integer, upazila_id integer, ends_at timestamptz)
  RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_officer_id();
  new_id uuid;
BEGIN
  IF caller IS NULL OR NOT alert_input_valid(title, body, district_id, upazila_id, ends_at) THEN
    RETURN NULL;
  END IF;

  INSERT INTO farm_alerts ("submittedById", "districtId", "upazilaId", "title", "body", "status", "endsAt")
  VALUES (caller, district_id, upazila_id, btrim(title), btrim(body), 'PENDING', ends_at)
  RETURNING id INTO new_id;

  INSERT INTO farm_alert_actions ("alertId", "actorId", "kind") VALUES (new_id, caller, 'SUBMIT');
  RETURN new_id;
END
$$;

-- Admin issues an alert directly; it starts ACTIVE with the admin as confirmer.
CREATE OR REPLACE FUNCTION admin_issue_alert(title text, body text, district_id integer, upazila_id integer, ends_at timestamptz)
  RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_admin_id();
  new_id uuid;
BEGIN
  IF caller IS NULL OR NOT alert_input_valid(title, body, district_id, upazila_id, ends_at) THEN
    RETURN NULL;
  END IF;

  INSERT INTO farm_alerts ("submittedById", "confirmedById", "confirmedAt", "districtId", "upazilaId", "title", "body", "status", "endsAt")
  VALUES (caller, caller, now(), district_id, upazila_id, btrim(title), btrim(body), 'ACTIVE', ends_at)
  RETURNING id INTO new_id;

  INSERT INTO farm_alert_actions ("alertId", "actorId", "kind") VALUES (new_id, caller, 'ISSUE');
  RETURN new_id;
END
$$;

-- Admin confirms a pending officer alert. Returns false if the caller is not an Admin, the alert is not
-- PENDING, or it has already lapsed.
CREATE OR REPLACE FUNCTION admin_confirm_alert(alert_id uuid) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_admin_id();
BEGIN
  IF caller IS NULL THEN
    RETURN false;
  END IF;

  UPDATE farm_alerts
  SET status = 'ACTIVE', "confirmedById" = caller, "confirmedAt" = now(), "updatedAt" = now()
  WHERE id = alert_id AND status = 'PENDING' AND ("endsAt" IS NULL OR "endsAt" > now());
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO farm_alert_actions ("alertId", "actorId", "kind") VALUES (alert_id, caller, 'CONFIRM');
  RETURN true;
END
$$;

-- Admin marks an active alert Done, which moves it to past alerts.
CREATE OR REPLACE FUNCTION admin_complete_alert(alert_id uuid) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_admin_id();
BEGIN
  IF caller IS NULL THEN
    RETURN false;
  END IF;

  UPDATE farm_alerts
  SET status = 'COMPLETED', "completedAt" = now(), "updatedAt" = now()
  WHERE id = alert_id AND status = 'ACTIVE';
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  INSERT INTO farm_alert_actions ("alertId", "actorId", "kind") VALUES (alert_id, caller, 'COMPLETE');
  RETURN true;
END
$$;

-- Lists alerts for an admin. scope is ONGOING (pending or active, not lapsed; pending first) or PAST
-- (completed, or pending/active whose endsAt has passed; newest first).
CREATE OR REPLACE FUNCTION admin_list_alerts(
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
    total_count bigint
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH matched AS (
    SELECT a.*, d.name AS d_name, up.name AS up_name, s."fullName" AS s_name, c."fullName" AS c_name,
           (a."endsAt" IS NOT NULL AND a."endsAt" <= now()) AS lapsed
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
         count(*) OVER ()
  FROM matched m
  ORDER BY CASE WHEN m.status = 'PENDING' AND scope = 'ONGOING' THEN 0 ELSE 1 END, m."createdAt" DESC, m.id
  LIMIT greatest(1, least(page_size, 50))
  OFFSET greatest(0, page_offset)
$$;

-- Number of PENDING alerts still open for confirmation, for the Alerts badge.
CREATE OR REPLACE FUNCTION admin_alert_pending_count() RETURNS integer
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN app_current_admin_id() IS NULL THEN 0 ELSE (
    SELECT count(*)::integer FROM farm_alerts a
    WHERE a.status = 'PENDING' AND NOT (a."endsAt" IS NOT NULL AND a."endsAt" <= now())
  ) END
$$;

REVOKE ALL ON FUNCTION officer_submit_alert(text, text, integer, integer, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_issue_alert(text, text, integer, integer, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_confirm_alert(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_complete_alert(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_list_alerts(text, integer, integer, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_alert_pending_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION officer_submit_alert(text, text, integer, integer, timestamptz) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_issue_alert(text, text, integer, integer, timestamptz) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_confirm_alert(uuid) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_complete_alert(uuid) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_list_alerts(text, integer, integer, integer, integer) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_alert_pending_count() TO app_runtime;
