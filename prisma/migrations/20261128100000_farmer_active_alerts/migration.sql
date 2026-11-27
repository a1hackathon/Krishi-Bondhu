-- M9: Expose active, non-lapsed alerts matching the signed-in farmer's district/upazila.
-- Only active farmers (app_current_farmer_id()) receive rows; pending and completed alerts stay hidden.

CREATE OR REPLACE FUNCTION farmer_active_alerts()
  RETURNS TABLE (
    id text,
    title text,
    body text,
    "districtName" text,
    "upazilaName" text,
    "endsAt" timestamptz,
    "createdAt" timestamptz
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (
    SELECT u."upazilaId" AS upazila_id, up.district_id
    FROM users u
    JOIN upazilas up ON up.id = u."upazilaId"
    WHERE u.id = app_current_farmer_id()
  )
  SELECT a.id::text, a.title::text, a.body::text, d.name::text, up.name::text, a."endsAt", a."createdAt"
  FROM farm_alerts a
  JOIN me ON a."districtId" = me.district_id
  JOIN districts d ON d.id = a."districtId"
  LEFT JOIN upazilas up ON up.id = a."upazilaId"
  WHERE a.status = 'ACTIVE'
    AND (a."upazilaId" IS NULL OR a."upazilaId" = me.upazila_id)
    AND (a."endsAt" IS NULL OR a."endsAt" > now())
  ORDER BY a."confirmedAt" DESC NULLS LAST, a."createdAt" DESC, a.id
  LIMIT 5
$$;

REVOKE ALL ON FUNCTION farmer_active_alerts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION farmer_active_alerts() TO app_runtime;
