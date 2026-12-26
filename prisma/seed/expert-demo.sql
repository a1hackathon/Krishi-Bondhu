-- Demo experts for Consult (M7). Idempotent: safe to run more than once.
-- Run by hand against the OWNER connection (not app_runtime), after the
-- consultations migration has been applied. Not part of a deployed migration.
--
-- Seeded experts are verified, ACTIVE Officers with an expert_profiles row and
-- weekly availability. They have no password hash, so they cannot sign in.
--
-- Weekday convention: 0 = Sunday … 6 = Saturday (Asia/Dhaka).
-- Minutes are offsets from midnight, in 30-minute steps.

BEGIN;

INSERT INTO "users" ("id", "phoneNumber", "role", "fullName", "passwordHash", "status", "officerVerifiedAt", "createdAt", "updatedAt")
VALUES
  ('00000000-0000-4000-8000-0000000000e1', '01900000101', 'OFFICER', 'Dr. Rahima Khatun',  NULL, 'ACTIVE', now(), now(), now()),
  ('00000000-0000-4000-8000-0000000000e2', '01900000102', 'OFFICER', 'Md. Karim Hossain',  NULL, 'ACTIVE', now(), now(), now()),
  ('00000000-0000-4000-8000-0000000000e3', '01900000103', 'OFFICER', 'Nasrin Akter',       NULL, 'ACTIVE', now(), now(), now())
ON CONFLICT ("phoneNumber") DO UPDATE SET
  "role" = 'OFFICER',
  "status" = 'ACTIVE',
  "officerVerifiedAt" = COALESCE("users"."officerVerifiedAt", now()),
  "disabledAt" = NULL,
  "updatedAt" = now();

-- Profiles are keyed by the seeded user id; a conflict refreshes the demo details.
INSERT INTO "expert_profiles" ("userId", "title", "specialties", "feeTaka", "office")
SELECT u.id, v.title, v.specialties::varchar(20)[], v.fee, v.office
FROM (VALUES
  ('01900000101', 'Crop Doctor, Agronomist', '{CROP_DOCTOR,SOIL_FERTILIZER}', 0,   'Upazila Agriculture Office, Savar, Dhaka'),
  ('01900000102', 'Livestock Specialist',    '{LIVESTOCK}',                  200, 'Upazila Livestock Office, Dhamrai, Dhaka'),
  ('01900000103', 'Market & Farm Advisor',   '{MARKET_ADVICE,SOIL_FERTILIZER}', 150, 'Agricultural Marketing Office, Manikganj Sadar')
) AS v(phone, title, specialties, fee, office)
JOIN "users" u ON u."phoneNumber" = v.phone AND u.role = 'OFFICER'
ON CONFLICT ("userId") DO UPDATE SET
  "title" = EXCLUDED."title",
  "specialties" = EXCLUDED."specialties",
  "feeTaka" = EXCLUDED."feeTaka",
  "office" = EXCLUDED."office";

-- Replace the demo availability so re-running does not duplicate windows.
DELETE FROM "expert_weekly_hours"
WHERE "userId" IN (SELECT id FROM "users" WHERE "phoneNumber" IN ('01900000101', '01900000102', '01900000103'));

-- Sunday–Thursday mornings and afternoons for the crop doctor (Dhaka time).
INSERT INTO "expert_weekly_hours" ("userId", "weekday", "startMinute", "endMinute")
SELECT u.id, d.weekday, w.start_min, w.end_min
FROM "users" u
CROSS JOIN (VALUES (0), (1), (2), (3), (4)) AS d(weekday)
CROSS JOIN (VALUES (540, 720), (840, 960)) AS w(start_min, end_min)
WHERE u."phoneNumber" = '01900000101';

-- Livestock specialist: Saturday to Wednesday, 10:00–13:00.
INSERT INTO "expert_weekly_hours" ("userId", "weekday", "startMinute", "endMinute")
SELECT u.id, d.weekday, 600, 780
FROM "users" u
CROSS JOIN (VALUES (6), (0), (1), (2), (3)) AS d(weekday)
WHERE u."phoneNumber" = '01900000102';

-- Market advisor: Sunday, Monday, Wednesday, 16:00–20:00.
INSERT INTO "expert_weekly_hours" ("userId", "weekday", "startMinute", "endMinute")
SELECT u.id, d.weekday, 960, 1200
FROM "users" u
CROSS JOIN (VALUES (0), (1), (3)) AS d(weekday)
WHERE u."phoneNumber" = '01900000103';

COMMIT;
