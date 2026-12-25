-- How each expert consults (CALL = online, VISIT = physical), and farmers' favourite experts.

ALTER TABLE "expert_profiles" ADD COLUMN "modes" varchar(5)[] NOT NULL DEFAULT '{CALL,VISIT}'
  CONSTRAINT "expert_profiles_modes_check" CHECK (cardinality("modes") > 0 AND "modes" <@ ARRAY['CALL', 'VISIT']::varchar(5)[]);

-- Same definer function as before, plus modes; the return type changes, so it is dropped and recreated.
DROP FUNCTION consult_list_experts();
CREATE FUNCTION consult_list_experts()
  RETURNS TABLE (id text, "fullName" text, title text, specialties text[], "feeTaka" integer, modes text[])
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id::text, u."fullName"::text, p.title::text, p.specialties::text[], p."feeTaka", p.modes::text[]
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

CREATE TABLE "expert_favorites" (
  "farmerId" uuid NOT NULL,
  "expertId" uuid NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "expert_favorites_pkey" PRIMARY KEY ("farmerId", "expertId"),
  CONSTRAINT "expert_favorites_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "expert_favorites_expertId_fkey" FOREIGN KEY ("expertId") REFERENCES "users"("id") ON DELETE CASCADE
);
ALTER TABLE "expert_favorites" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "expert_favorites_own" ON "expert_favorites" FOR ALL TO app_runtime
  USING ("farmerId" = app_current_farmer_id()) WITH CHECK ("farmerId" = app_current_farmer_id());
GRANT SELECT, INSERT, DELETE ON "expert_favorites" TO app_runtime;
