-- All alerts for the signed-in farmer's area, for the mobile "All Alerts" window: active ones and ones that
-- have finished (marked done by an admin, or past their end time). Same area rule as farmer_active_alerts.
-- Pending (unconfirmed) alerts stay hidden. "finished" tells the two groups apart.
CREATE FUNCTION farmer_alert_history()
  RETURNS TABLE (
    id text,
    title text,
    body text,
    "districtName" text,
    "upazilaName" text,
    "endsAt" timestamptz,
    "createdAt" timestamptz,
    severity text,
    finished boolean
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (
    SELECT u."upazilaId" AS upazila_id, up.district_id
    FROM users u
    JOIN upazilas up ON up.id = u."upazilaId"
    WHERE u.id = app_current_farmer_id()
  ),
  mine AS (
    SELECT a.*, (a.status = 'COMPLETED' OR (a."endsAt" IS NOT NULL AND a."endsAt" <= now())) AS is_finished
    FROM farm_alerts a
    JOIN me ON a."districtId" = me.district_id
    WHERE a.status IN ('ACTIVE', 'COMPLETED')
      AND (a."upazilaId" IS NULL OR a."upazilaId" = me.upazila_id)
  )
  SELECT m.id::text, m.title::text, m.body::text, d.name::text, up.name::text, m."endsAt", m."createdAt",
         m.severity::text, m.is_finished
  FROM mine m
  JOIN districts d ON d.id = m."districtId"
  LEFT JOIN upazilas up ON up.id = m."upazilaId"
  -- Active first (fatal first within it), then the most recently finished.
  ORDER BY m.is_finished, CASE WHEN m.is_finished THEN 0 ELSE (m.severity = 'FATAL')::int END DESC,
           coalesce(m."completedAt", m."endsAt", m."createdAt") DESC, m.id
  LIMIT 50
$$;

REVOKE ALL ON FUNCTION farmer_alert_history() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION farmer_alert_history() TO app_runtime;
