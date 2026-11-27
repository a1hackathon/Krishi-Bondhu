-- Consultations and officer workspace (M7).
-- Experts are verified, active Officers with an expert_profiles row. Farmers book
-- 30-minute slots against each expert's weekly availability; booked slots are
-- read through a narrow SECURITY DEFINER function so farmers never see other
-- farmers' rows. Phone numbers are released only to a party that shares a booking
-- or chat thread with the other user.

CREATE OR REPLACE FUNCTION app_current_officer_id() RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id FROM users u
  WHERE u.id::text = NULLIF(current_setting('app.user_id', true), '')
    AND u.role = 'OFFICER'
    AND u.status = 'ACTIVE'
    AND u."officerVerifiedAt" IS NOT NULL
    AND u."disabledAt" IS NULL
$$;

REVOKE ALL ON FUNCTION app_current_officer_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_current_officer_id() TO app_runtime;

CREATE TABLE "expert_profiles" (
  "userId" uuid NOT NULL,
  "title" varchar(80) NOT NULL,
  "specialties" varchar(20)[] NOT NULL,
  "feeTaka" integer NOT NULL DEFAULT 0,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "expert_profiles_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "expert_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "expert_profiles_specialties_check" CHECK (
    cardinality("specialties") >= 1
    AND "specialties" <@ ARRAY['CROP_DOCTOR', 'SOIL_FERTILIZER', 'LIVESTOCK', 'MARKET_ADVICE']::varchar(20)[]
  ),
  CONSTRAINT "expert_profiles_fee_check" CHECK ("feeTaka" >= 0 AND "feeTaka" <= 100000)
);

CREATE TABLE "expert_weekly_hours" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL,
  "weekday" smallint NOT NULL,
  "startMinute" smallint NOT NULL,
  "endMinute" smallint NOT NULL,
  CONSTRAINT "expert_weekly_hours_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "expert_weekly_hours_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "expert_weekly_hours_weekday_check" CHECK ("weekday" BETWEEN 0 AND 6),
  CONSTRAINT "expert_weekly_hours_window_check" CHECK (
    "startMinute" >= 0 AND "endMinute" <= 1440 AND "startMinute" < "endMinute"
    AND "startMinute" % 30 = 0 AND "endMinute" % 30 = 0
  )
);
CREATE INDEX "expert_weekly_hours_userId_weekday_idx" ON "expert_weekly_hours" ("userId", "weekday");

CREATE TABLE "consultations" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "farmerId" uuid NOT NULL,
  "officerId" uuid NOT NULL,
  "startsAt" timestamptz(6) NOT NULL,
  "endsAt" timestamptz(6) NOT NULL,
  "callType" varchar(5) NOT NULL,
  "location" varchar(120),
  "reason" varchar(300) NOT NULL,
  "status" varchar(10) NOT NULL DEFAULT 'BOOKED',
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  "cancelledAt" timestamptz(6),
  CONSTRAINT "consultations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "consultations_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "consultations_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "consultations_slot_check" CHECK ("endsAt" = "startsAt" + interval '30 minutes'),
  CONSTRAINT "consultations_call_type_check" CHECK ("callType" IN ('CALL', 'VISIT')),
  CONSTRAINT "consultations_location_check" CHECK ("callType" = 'CALL' OR char_length("location") BETWEEN 3 AND 120),
  CONSTRAINT "consultations_reason_check" CHECK (char_length("reason") BETWEEN 10 AND 300),
  CONSTRAINT "consultations_status_check" CHECK ("status" IN ('BOOKED', 'CANCELLED')),
  CONSTRAINT "consultations_cancelled_check" CHECK (("status" = 'CANCELLED') = ("cancelledAt" IS NOT NULL))
);
CREATE INDEX "consultations_farmerId_startsAt_idx" ON "consultations" ("farmerId", "startsAt");
CREATE INDEX "consultations_officerId_startsAt_idx" ON "consultations" ("officerId", "startsAt");
-- One active booking per expert slot. Cancelled rows free the slot again.
CREATE UNIQUE INDEX "consultations_officer_slot_booked_key" ON "consultations" ("officerId", "startsAt") WHERE "status" = 'BOOKED';

CREATE TABLE "expert_threads" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "farmerId" uuid NOT NULL,
  "officerId" uuid NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "expert_threads_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "expert_threads_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "expert_threads_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "expert_threads_farmer_officer_key" UNIQUE ("farmerId", "officerId")
);
CREATE INDEX "expert_threads_officerId_idx" ON "expert_threads" ("officerId");

CREATE TABLE "expert_messages" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "threadId" uuid NOT NULL,
  "senderId" uuid NOT NULL,
  "body" varchar(500) NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "expert_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "expert_messages_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "expert_threads"("id") ON DELETE CASCADE,
  CONSTRAINT "expert_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "expert_messages_body_check" CHECK (char_length("body") BETWEEN 1 AND 500)
);
CREATE INDEX "expert_messages_threadId_createdAt_idx" ON "expert_messages" ("threadId", "createdAt");

-- Expert directory for farmers: name, title, specialties, and fee. No phone number.
CREATE OR REPLACE FUNCTION consult_list_experts()
  RETURNS TABLE (id text, "fullName" text, title text, specialties text[], "feeTaka" integer)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id::text, u."fullName"::text, p.title::text, p.specialties::text[], p."feeTaka"
  FROM expert_profiles p
  JOIN users u ON u.id = p."userId"
  WHERE app_current_farmer_id() IS NOT NULL
    AND u.role = 'OFFICER'
    AND u.status = 'ACTIVE'
    AND u."officerVerifiedAt" IS NOT NULL
    AND u."disabledAt" IS NULL
  ORDER BY u."fullName"
$$;

-- Booked slot starts for the given experts in a time range. Returns no farmer identity.
CREATE OR REPLACE FUNCTION consult_booked_slots(officer_ids uuid[], range_start timestamptz, range_end timestamptz)
  RETURNS TABLE ("officerId" text, "startsAt" timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c."officerId"::text, c."startsAt"
  FROM consultations c
  WHERE app_current_farmer_id() IS NOT NULL
    AND c."officerId" = ANY(officer_ids)
    AND c.status = 'BOOKED'
    AND c."startsAt" >= range_start
    AND c."startsAt" < range_end
$$;

-- Name and phone for a user who shares a booking or chat thread with the caller.
CREATE OR REPLACE FUNCTION consult_contacts(target_ids uuid[])
  RETURNS TABLE (id text, role text, "fullName" text, "phoneNumber" text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (
    SELECT COALESCE(app_current_farmer_id(), app_current_officer_id()) AS uid
  )
  SELECT u.id::text, u.role::text, u."fullName"::text, u."phoneNumber"::text
  FROM users u, me
  WHERE me.uid IS NOT NULL
    AND u.id = ANY(target_ids)
    AND u."disabledAt" IS NULL
    AND (
      EXISTS (SELECT 1 FROM consultations c
              WHERE (c."farmerId" = me.uid AND c."officerId" = u.id)
                 OR (c."officerId" = me.uid AND c."farmerId" = u.id))
      OR EXISTS (SELECT 1 FROM expert_threads t
                 WHERE (t."farmerId" = me.uid AND t."officerId" = u.id)
                    OR (t."officerId" = me.uid AND t."farmerId" = u.id))
    )
$$;

REVOKE ALL ON FUNCTION consult_list_experts() FROM PUBLIC;
REVOKE ALL ON FUNCTION consult_booked_slots(uuid[], timestamptz, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION consult_contacts(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION consult_list_experts() TO app_runtime;
GRANT EXECUTE ON FUNCTION consult_booked_slots(uuid[], timestamptz, timestamptz) TO app_runtime;
GRANT EXECUTE ON FUNCTION consult_contacts(uuid[]) TO app_runtime;

ALTER TABLE "expert_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "expert_weekly_hours" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consultations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "expert_threads" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "expert_messages" ENABLE ROW LEVEL SECURITY;

-- Availability and profiles are readable by any signed-in farmer or verified officer.
-- Runtime has no write grant on them; the seed is applied by the owner.
CREATE POLICY "expert_profiles_select_members" ON "expert_profiles" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IS NOT NULL OR app_current_officer_id() IS NOT NULL);
CREATE POLICY "expert_weekly_hours_select_members" ON "expert_weekly_hours" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IS NOT NULL OR app_current_officer_id() IS NOT NULL);

CREATE POLICY "consultations_select_parties" ON "consultations" FOR SELECT TO app_runtime
  USING ("farmerId" = app_current_farmer_id() OR "officerId" = app_current_officer_id());
CREATE POLICY "consultations_insert_farmer_expert" ON "consultations" FOR INSERT TO app_runtime
  WITH CHECK (
    "farmerId" = app_current_farmer_id()
    AND "status" = 'BOOKED'
    AND "cancelledAt" IS NULL
    AND EXISTS (SELECT 1 FROM expert_profiles p WHERE p."userId" = "officerId")
  );
CREATE POLICY "consultations_cancel_own" ON "consultations" FOR UPDATE TO app_runtime
  USING ("farmerId" = app_current_farmer_id() AND "status" = 'BOOKED')
  WITH CHECK ("farmerId" = app_current_farmer_id() AND "status" = 'CANCELLED');

CREATE POLICY "expert_threads_select_parties" ON "expert_threads" FOR SELECT TO app_runtime
  USING ("farmerId" = app_current_farmer_id() OR "officerId" = app_current_officer_id());
CREATE POLICY "expert_threads_insert_farmer" ON "expert_threads" FOR INSERT TO app_runtime
  WITH CHECK (
    "farmerId" = app_current_farmer_id()
    AND EXISTS (SELECT 1 FROM expert_profiles p WHERE p."userId" = "officerId")
  );

CREATE POLICY "expert_messages_select_parties" ON "expert_messages" FOR SELECT TO app_runtime
  USING (EXISTS (
    SELECT 1 FROM expert_threads t
    WHERE t.id = "threadId"
      AND (t."farmerId" = app_current_farmer_id() OR t."officerId" = app_current_officer_id())
  ));
CREATE POLICY "expert_messages_insert_party" ON "expert_messages" FOR INSERT TO app_runtime
  WITH CHECK (
    "senderId" = COALESCE(app_current_farmer_id(), app_current_officer_id())
    AND EXISTS (
      SELECT 1 FROM expert_threads t
      WHERE t.id = "threadId"
        AND (t."farmerId" = "senderId" OR t."officerId" = "senderId")
    )
  );

GRANT SELECT ON "expert_profiles" TO app_runtime;
GRANT SELECT ON "expert_weekly_hours" TO app_runtime;
GRANT SELECT, INSERT ON "consultations" TO app_runtime;
GRANT UPDATE ("status", "cancelledAt") ON "consultations" TO app_runtime;
GRANT SELECT, INSERT ON "expert_threads" TO app_runtime;
GRANT SELECT, INSERT ON "expert_messages" TO app_runtime;
