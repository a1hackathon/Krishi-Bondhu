-- A Krishi Doctor's office (where farmers go for a visit), shown when booking and used as the visit location.
ALTER TABLE expert_profiles ADD COLUMN "office" varchar(160);

DROP FUNCTION consult_list_experts();
CREATE FUNCTION consult_list_experts()
RETURNS TABLE(id text, "fullName" text, title text, specialties text[], "feeTaka" integer, modes text[], office text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id::text, u."fullName"::text, p.title::text, p.specialties::text[], p."feeTaka", p.modes::text[], p.office::text
  FROM expert_profiles p
  JOIN users u ON u.id = p."userId"
  WHERE app_current_farmer_id() IS NOT NULL
    AND u.role = 'OFFICER'
    AND u.status = 'ACTIVE'
    AND u."officerVerifiedAt" IS NOT NULL
    AND u."disabledAt" IS NULL
  ORDER BY u."fullName"
$$;
REVOKE ALL ON FUNCTION consult_list_experts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION consult_list_experts() TO app_runtime;
