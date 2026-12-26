-- Demo dataset for the existing demo accounts (Farmer, Officer, Admin).
-- Idempotent: every row has a fixed id (or a unique key) and is upserted, so re-running
-- refreshes the same rows instead of duplicating them.
--
-- Run by hand against the OWNER connection, after migrations are applied:
--   psql "$DATABASE_URL_UNPOOLED" -v ON_ERROR_STOP=1 \
--     -v farmer_phone="$E2E_FARMER_PHONE" \
--     -v officer_phone="$E2E_OFFICER_PHONE" \
--     -v admin_phone="$E2E_ADMIN_PHONE" \
--     -f prisma/seed/demo-accounts.sql
--
-- Phone numbers are passed as psql variables so they never appear in this file.
-- Passwords are not touched. Dates are relative to now (Asia/Dhaka), so bookings
-- stay upcoming or past as the demo ages; re-run to refresh them.

BEGIN;

CREATE TEMP TABLE demo_ids AS
SELECT
  (SELECT id FROM "users" WHERE "phoneNumber" = :'farmer_phone'  AND role = 'FARMER')  AS farmer,
  (SELECT id FROM "users" WHERE "phoneNumber" = :'officer_phone' AND role = 'OFFICER') AS officer,
  (SELECT id FROM "users" WHERE "phoneNumber" = :'admin_phone'   AND role = 'ADMIN')   AS admin;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM demo_ids WHERE farmer IS NULL OR officer IS NULL OR admin IS NULL) THEN
    RAISE EXCEPTION 'A demo account was not found for the given phone number';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Officer: a verified expert with a profile and weekly availability.
-- ---------------------------------------------------------------------------
INSERT INTO "expert_profiles" ("userId", "title", "specialties", "feeTaka", "office")
SELECT officer, 'কৃষি ডাক্তার, উপজেলা কৃষি অফিস', '{CROP_DOCTOR,MARKET_ADVICE}', 0, 'উপজেলা কৃষি অফিস, ধামরাই, ঢাকা' FROM demo_ids
ON CONFLICT ("userId") DO UPDATE SET
  "title" = EXCLUDED."title",
  "specialties" = EXCLUDED."specialties",
  "feeTaka" = EXCLUDED."feeTaka",
  "office" = EXCLUDED."office";

DELETE FROM "expert_weekly_hours" WHERE "userId" = (SELECT officer FROM demo_ids);

-- Sunday–Thursday, 10:00–13:00 and 16:00–18:00 (Dhaka).
INSERT INTO "expert_weekly_hours" ("userId", "weekday", "startMinute", "endMinute")
SELECT d.officer, w.weekday, v.start_min, v.end_min
FROM demo_ids d
CROSS JOIN (VALUES (0), (1), (2), (3), (4)) AS w(weekday)
CROSS JOIN (VALUES (600, 780), (960, 1080)) AS v(start_min, end_min);

-- ---------------------------------------------------------------------------
-- Farmer: land, crops, tasks, cashflow, community posts.
-- ---------------------------------------------------------------------------
INSERT INTO "cultivated_plots" ("id", "userId", "label", "amount", "unit") VALUES
  ('00000000-0000-4000-8000-00000000d001', (SELECT farmer FROM demo_ids), 'North plot', 150, 'decimal'),
  ('00000000-0000-4000-8000-00000000d002', (SELECT farmer FROM demo_ids), 'Riverside plot', 0.5, 'acre')
ON CONFLICT ("id") DO UPDATE SET "label" = EXCLUDED."label", "amount" = EXCLUDED."amount", "unit" = EXCLUDED."unit";

INSERT INTO "crop_plans" ("id", "userId", "cropName", "startDate", "totalDays") VALUES
  ('00000000-0000-4000-8000-00000000d010', (SELECT farmer FROM demo_ids), 'Boro Rice', current_date - 40, 120),
  ('00000000-0000-4000-8000-00000000d011', (SELECT farmer FROM demo_ids), 'Potato', current_date + 20, 90)
ON CONFLICT ("id") DO UPDATE SET "cropName" = EXCLUDED."cropName", "startDate" = EXCLUDED."startDate", "totalDays" = EXCLUDED."totalDays";

-- The demo farmer's tasks are reset to this set (tasks added by hand during a rehearsal are removed), so every
-- section of the Tasks window has something and no title repeats. Dates are relative to the day the seed runs.
DELETE FROM "farm_tasks"
WHERE "userId" = (SELECT farmer FROM demo_ids)
  AND "id" NOT IN (
    '00000000-0000-4000-8000-00000000d020', '00000000-0000-4000-8000-00000000d021', '00000000-0000-4000-8000-00000000d022',
    '00000000-0000-4000-8000-00000000d023', '00000000-0000-4000-8000-00000000d024', '00000000-0000-4000-8000-00000000d025',
    '00000000-0000-4000-8000-00000000d026', '00000000-0000-4000-8000-00000000d027', '00000000-0000-4000-8000-00000000d028',
    '00000000-0000-4000-8000-00000000d029', '00000000-0000-4000-8000-00000000d02a'
  );

INSERT INTO "farm_tasks" ("id", "userId", "title", "dueDate", "isCompleted", "completedAt") VALUES
  -- Time remaining
  ('00000000-0000-4000-8000-00000000d020', (SELECT farmer FROM demo_ids), 'উত্তরের জমিতে ইউরিয়া উপরি-প্রয়োগ করা', current_date, false, NULL),
  ('00000000-0000-4000-8000-00000000d021', (SELECT farmer FROM demo_ids), 'ধানক্ষেতে মাজরা পোকা আছে কিনা দেখা', current_date + 1, false, NULL),
  ('00000000-0000-4000-8000-00000000d023', (SELECT farmer FROM demo_ids), 'বৃষ্টির আগে সেচের নালা পরিষ্কার করা', current_date + 3, false, NULL),
  ('00000000-0000-4000-8000-00000000d024', (SELECT farmer FROM demo_ids), 'আলুর জমিতে চাষ দিয়ে মাটি ঝুরঝুরে করা', current_date + 6, false, NULL),
  -- Timed out but unfinished
  ('00000000-0000-4000-8000-00000000d025', (SELECT farmer FROM demo_ids), 'টমেটো গাছে খুঁটি দেওয়া', current_date - 2, false, NULL),
  ('00000000-0000-4000-8000-00000000d026', (SELECT farmer FROM demo_ids), 'কৃষি অফিসে মাটি পরীক্ষার নমুনা জমা দেওয়া', current_date - 4, false, NULL),
  -- No due date
  ('00000000-0000-4000-8000-00000000d027', (SELECT farmer FROM demo_ids), 'পাওয়ার টিলারের ভাড়া পরিশোধ করা', NULL, false, NULL),
  -- Completed
  ('00000000-0000-4000-8000-00000000d02a', (SELECT farmer FROM demo_ids), 'সবজি ক্ষেতে নিড়ানি দেওয়া', current_date, true, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-00000000d022', (SELECT farmer FROM demo_ids), 'প্রত্যয়িত আলুর বীজ কেনা', current_date - 2, true, now() - interval '2 days'),
  ('00000000-0000-4000-8000-00000000d029', (SELECT farmer FROM demo_ids), 'বীজতলায় সেচ দেওয়া', current_date - 5, true, now() - interval '5 days'),
  ('00000000-0000-4000-8000-00000000d028', (SELECT farmer FROM demo_ids), 'টমেটোর চারা রোপণ করা', current_date - 8, true, now() - interval '9 days')
ON CONFLICT ("id") DO UPDATE SET
  "title" = EXCLUDED."title", "dueDate" = EXCLUDED."dueDate",
  "isCompleted" = EXCLUDED."isCompleted", "completedAt" = EXCLUDED."completedAt";

INSERT INTO "cost_records" ("id", "userId", "title", "category", "amountTaka", "recordDate", "note") VALUES
  ('00000000-0000-4000-8000-00000000d030', (SELECT farmer FROM demo_ids), 'বোরো ধানের বীজ (ব্রি ধান২৯)', 'বীজ', 1800, current_date - 40, 'উপজেলা কৃষি অফিস থেকে ৫ কেজির বস্তা'),
  ('00000000-0000-4000-8000-00000000d031', (SELECT farmer FROM demo_ids), 'ইউরিয়া সার', 'সার', 1200, current_date - 20, NULL),
  ('00000000-0000-4000-8000-00000000d032', (SELECT farmer FROM demo_ids), 'সেচ পাম্পের ডিজেল', 'সেচ', 950, current_date - 9, NULL)
ON CONFLICT ("id") DO UPDATE SET
  "title" = EXCLUDED."title", "category" = EXCLUDED."category", "amountTaka" = EXCLUDED."amountTaka",
  "recordDate" = EXCLUDED."recordDate", "note" = EXCLUDED."note";

INSERT INTO "income_records" ("id", "userId", "title", "amountTaka", "recordDate", "note") VALUES
  ('00000000-0000-4000-8000-00000000d040', (SELECT farmer FROM demo_ids), 'সদর বাজারে ধান বিক্রি', 28500, current_date - 6, 'গত মৌসুমের ৪০ মণ ধান বিক্রি'),
  ('00000000-0000-4000-8000-00000000d041', (SELECT farmer FROM demo_ids), 'সবজি বিক্রি', 4200, current_date - 3, NULL)
ON CONFLICT ("id") DO UPDATE SET
  "title" = EXCLUDED."title", "amountTaka" = EXCLUDED."amountTaka",
  "recordDate" = EXCLUDED."recordDate", "note" = EXCLUDED."note";

INSERT INTO "community_posts" ("id", "authorId", "body", "createdAt") VALUES
  ('00000000-0000-4000-8000-00000000d050', (SELECT farmer FROM demo_ids),
   'Boro paddy is at tillering. Has anyone seen yellowing on the lower leaves after the recent rain?',
   now() - interval '1 day'),
  ('00000000-0000-4000-8000-00000000d051', (SELECT farmer FROM demo_ids),
   'Tip: check field drainage before applying urea so it does not wash away in the rain.',
   now() - interval '3 hours')
ON CONFLICT ("id") DO UPDATE SET "body" = EXCLUDED."body", "createdAt" = EXCLUDED."createdAt";

-- Admin queue: one open community report from the farmer on another farmer's post.
INSERT INTO "community_reports" ("id", "postId", "reporterId", "reason", "status")
SELECT '00000000-0000-4000-8000-00000000d090', p.id, d.farmer,
       'Post looks like an advert for a pesticide shop', 'OPEN'
FROM demo_ids d
JOIN LATERAL (SELECT id FROM "community_posts" WHERE "authorId" <> d.farmer ORDER BY "createdAt" LIMIT 1) p ON true
ON CONFLICT ("postId", "reporterId") DO UPDATE SET "reason" = EXCLUDED."reason", "status" = 'OPEN';

-- ---------------------------------------------------------------------------
-- Consultations between the farmer and the officer (expert), and one with another expert.
-- Times are on a 30-minute grid, relative to the moment the seed runs: two appointments later today
-- (online and physical), two upcoming, one done and one cancelled.
-- ---------------------------------------------------------------------------
INSERT INTO "consultations" ("id", "farmerId", "officerId", "startsAt", "endsAt", "callType", "location", "reason", "status", "createdAt", "cancelledAt")
SELECT v.id, d.farmer, v.officer, v.starts, v.starts + interval '30 minutes', v.call_type, v.location, v.reason, v.status, now() - interval '4 days', v.cancelled
FROM demo_ids d
CROSS JOIN LATERAL (VALUES
  ('00000000-0000-4000-8000-00000000d070'::uuid, d.officer,
   date_trunc('hour', now()) + interval '3 hours',
   'CALL', NULL::text, 'বৃষ্টির পর ধানের নিচের পাতা হলুদ হয়ে যাচ্ছে। নাইট্রোজেন সারের মাত্রা নিয়ে পরামর্শ চাই।', 'BOOKED', NULL::timestamptz),
  ('00000000-0000-4000-8000-00000000d071'::uuid, '00000000-0000-4000-8000-0000000000e1'::uuid,
   date_trunc('hour', now()) + interval '7 hours 30 minutes',
   'VISIT', 'উত্তরের জমি, সদর উপজেলা', 'আলু লাগানোর আগে মাটি পরীক্ষার রিপোর্টটি দেখাতে চাই।', 'BOOKED', NULL::timestamptz),
  ('00000000-0000-4000-8000-00000000d074'::uuid, '00000000-0000-4000-8000-0000000000e3'::uuid,
   (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') + interval '2 days 11 hours') AT TIME ZONE 'Asia/Dhaka',
   'CALL', NULL::text, 'এই মৌসুমে আলু বিক্রির সবচেয়ে ভালো সময় আর বাজার কোনটা?', 'BOOKED', NULL::timestamptz),
  ('00000000-0000-4000-8000-00000000d075'::uuid, d.officer,
   (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') + interval '4 days 15 hours') AT TIME ZONE 'Asia/Dhaka',
   'VISIT', 'উপজেলা কৃষি অফিস', 'বেগুন গাছ ঢলে পড়ছে, পাতার নমুনা নিয়ে এসে পরীক্ষা করাতে চাই।', 'BOOKED', NULL::timestamptz),
  ('00000000-0000-4000-8000-00000000d072'::uuid, '00000000-0000-4000-8000-0000000000e2'::uuid,
   (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') + interval '-3 days 10 hours') AT TIME ZONE 'Asia/Dhaka',
   'VISIT', 'বাড়ির গোয়ালঘর', 'গরুটা দুই দিন ধরে ঠিকমতো খাচ্ছে না। খাবার আর লক্ষণ নিয়ে জানতে চাই।', 'BOOKED', NULL::timestamptz),
  ('00000000-0000-4000-8000-00000000d073'::uuid, '00000000-0000-4000-8000-0000000000e3'::uuid,
   (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') + interval '-5 days 16 hours') AT TIME ZONE 'Asia/Dhaka',
   'CALL', NULL::text, 'বোরো ধান বিক্রির আগে বাজারদরের গতি জানতে চাই।', 'CANCELLED', now() - interval '6 days')
) AS v(id, officer, starts, call_type, location, reason, status, cancelled)
ON CONFLICT ("id") DO UPDATE SET
  "startsAt" = EXCLUDED."startsAt", "endsAt" = EXCLUDED."endsAt", "callType" = EXCLUDED."callType",
  "location" = EXCLUDED."location", "reason" = EXCLUDED."reason", "status" = EXCLUDED."status",
  "cancelledAt" = EXCLUDED."cancelledAt";

-- How each expert consults, and the farmer's favourite expert.
UPDATE "expert_profiles" SET "modes" = v.modes::varchar(5)[]
FROM (VALUES ('00000000-0000-4000-8000-0000000000e1', '{CALL,VISIT}'), ('00000000-0000-4000-8000-0000000000e2', '{VISIT}'),
             ('00000000-0000-4000-8000-0000000000e3', '{CALL}')) AS v(id, modes)
WHERE "userId" = v.id::uuid;
INSERT INTO "expert_favorites" ("farmerId", "expertId")
SELECT d.farmer, e.id FROM demo_ids d JOIN "users" e ON e.id = '00000000-0000-4000-8000-0000000000e1'
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- Farmer–officer chat thread with three messages.
-- ---------------------------------------------------------------------------
INSERT INTO "expert_threads" ("id", "farmerId", "officerId", "createdAt")
SELECT '00000000-0000-4000-8000-00000000d060', farmer, officer, now() - interval '3 days' FROM demo_ids
ON CONFLICT ("farmerId", "officerId") DO NOTHING;

INSERT INTO "expert_messages" ("id", "threadId", "senderId", "body", "createdAt")
SELECT v.id, t.id, v.sender, v.body, v.created
FROM demo_ids d
JOIN "expert_threads" t ON t."farmerId" = d.farmer AND t."officerId" = d.officer
CROSS JOIN LATERAL (VALUES
  ('00000000-0000-4000-8000-00000000d061'::uuid, d.farmer,
   'Could you look at my paddy leaves before our call tomorrow?', now() - interval '2 days'),
  ('00000000-0000-4000-8000-00000000d062'::uuid, d.officer,
   'Yes. Please describe how far the yellowing has spread and the water depth in the field. I will confirm the nitrogen dose on the call.', now() - interval '47 hours'),
  ('00000000-0000-4000-8000-00000000d063'::uuid, d.farmer,
   'It started after three days of rain. The water is about 5 cm deep.', now() - interval '3 hours')
) AS v(id, sender, body, created)
ON CONFLICT ("id") DO UPDATE SET "body" = EXCLUDED."body", "createdAt" = EXCLUDED."createdAt";

-- ---------------------------------------------------------------------------
-- Admin queue: one officer applicant awaiting verification. No password, so this
-- account cannot sign in; it exists only to populate the verification queue (M8).
-- ---------------------------------------------------------------------------
INSERT INTO "users" ("id", "phoneNumber", "role", "fullName", "passwordHash", "status", "officerVerifiedAt", "createdAt", "updatedAt")
VALUES ('00000000-0000-4000-8000-0000000000a1', '01900000104', 'OFFICER', 'Rafiqul Islam', NULL, 'ACTIVE', NULL, now(), now())
ON CONFLICT ("phoneNumber") DO UPDATE SET
  "role" = 'OFFICER', "status" = 'ACTIVE', "officerVerifiedAt" = NULL, "updatedAt" = now();
-- ---------------------------------------------------------------------------
-- Alerts, written in Bangla: three timed-out alerts (Previous alerts; the first and third are Fatal) and one active alert (Farmer Home,
-- Admin Ongoing). All are in Dhaka district (id 55). Officer submits, Admin confirms;
-- the active alert is issued directly by the Admin. Times are relative to now().
-- ---------------------------------------------------------------------------

-- The farmer needs a location for the Home alert card to match the district.
-- Only set when none is saved; an existing location is left as it is.
UPDATE "users" SET "upazilaId" = 438
WHERE id = (SELECT farmer FROM demo_ids) AND "upazilaId" IS NULL;

INSERT INTO "farm_alerts" ("id", "submittedById", "confirmedById", "confirmedAt", "districtId", "upazilaId", "title", "body", "status", "endsAt", "createdAt", "updatedAt", "severity") VALUES
  ('00000000-0000-4000-8000-00000000f001', (SELECT officer FROM demo_ids), (SELECT admin FROM demo_ids), now() - interval '9 days 2 hours', 55, NULL,
   'জরুরি: বোরো ধানে মাজরা পোকার ব্যাপক আক্রমণ',
   'আশপাশের বোরো ধানক্ষেতে মাজরা পোকার ব্যাপক আক্রমণ দেখা দিয়েছে; দ্রুত ব্যবস্থা না নিলে পুরো ফসল নষ্ট হতে পারে। আজই ক্ষেত পরীক্ষা করুন, মরা ডিগওয়ালা গাছ তুলে ফেলুন এবং অবিলম্বে উপজেলা কৃষি অফিসে জানান।',
   'ACTIVE', now() - interval '5 days', now() - interval '9 days', now() - interval '5 days', 'FATAL'),
  ('00000000-0000-4000-8000-00000000f002', (SELECT officer FROM demo_ids), (SELECT admin FROM demo_ids), now() - interval '14 days 1 hour', 55, NULL,
   'সবজি জমিতে শিলাবৃষ্টির ঝুঁকি',
   'বিকেলে শিলাবৃষ্টির সম্ভাবনা রয়েছে। বীজতলা ঢেকে রাখুন এবং সম্ভব হলে পরিপক্ব সবজি আগেভাগে তুলে ফেলুন।',
   'ACTIVE', now() - interval '12 days', now() - interval '14 days', now() - interval '12 days', 'MEDIUM'),
  ('00000000-0000-4000-8000-00000000f003', (SELECT officer FROM demo_ids), (SELECT admin FROM demo_ids), now() - interval '22 days 3 hours', 55, NULL,
   'জরুরি: সেচের পানির তীব্র সংকট',
   'খালের পানি বিপজ্জনকভাবে কমে গেছে; সেচ না পেলে ফসল শুকিয়ে মারা যেতে পারে। প্রতিবেশীদের সাথে পাম্প চালানোর সময়সূচি ভাগ করে নিন এবং পানির অপচয় কমাতে ভোরে বা সন্ধ্যায় সেচ দিন।',
   'ACTIVE', now() - interval '20 days', now() - interval '22 days', now() - interval '20 days', 'FATAL')
ON CONFLICT ("id") DO UPDATE SET
  "submittedById" = EXCLUDED."submittedById", "confirmedById" = EXCLUDED."confirmedById",
  "confirmedAt" = EXCLUDED."confirmedAt", "districtId" = EXCLUDED."districtId", "upazilaId" = EXCLUDED."upazilaId",
  "title" = EXCLUDED."title", "body" = EXCLUDED."body", "status" = EXCLUDED."status",
  "endsAt" = EXCLUDED."endsAt", "completedAt" = NULL, "createdAt" = EXCLUDED."createdAt", "updatedAt" = EXCLUDED."updatedAt",
  "severity" = EXCLUDED."severity";

-- The active alert: issued by the Admin directly, ends in seven days. Written in Bangla, like a real local alert.
INSERT INTO "farm_alerts" ("id", "submittedById", "confirmedById", "confirmedAt", "districtId", "upazilaId", "title", "body", "status", "endsAt", "createdAt", "updatedAt") VALUES
  ('00000000-0000-4000-8000-00000000f004', (SELECT admin FROM demo_ids), (SELECT admin FROM demo_ids), now() - interval '1 hour', 55, NULL,
   'ভারী বৃষ্টির সম্ভাবনা: ইউরিয়া উপরি-প্রয়োগ পিছিয়ে দিন',
   'আগামী তিন দিন ঢাকা জেলায় ভারী বৃষ্টির পূর্বাভাস রয়েছে। আবহাওয়া পরিষ্কার না হওয়া পর্যন্ত ইউরিয়া উপরি-প্রয়োগ পিছিয়ে দিন এবং বোরো জমির নালা পরিষ্কার রাখুন।',
   'ACTIVE', now() + interval '7 days', now() - interval '2 hours', now() - interval '1 hour')
ON CONFLICT ("id") DO UPDATE SET
  "submittedById" = EXCLUDED."submittedById", "confirmedById" = EXCLUDED."confirmedById",
  "confirmedAt" = EXCLUDED."confirmedAt", "districtId" = EXCLUDED."districtId", "upazilaId" = EXCLUDED."upazilaId",
  "title" = EXCLUDED."title", "body" = EXCLUDED."body", "status" = EXCLUDED."status",
  "endsAt" = EXCLUDED."endsAt", "completedAt" = NULL, "createdAt" = EXCLUDED."createdAt", "updatedAt" = EXCLUDED."updatedAt";

-- Audit rows for the alerts above (fixed ids; re-runs keep the existing rows).
INSERT INTO "farm_alert_actions" ("id", "alertId", "actorId", "kind", "createdAt") VALUES
  ('00000000-0000-4000-8000-00000000f101', '00000000-0000-4000-8000-00000000f001', (SELECT officer FROM demo_ids), 'SUBMIT',  now() - interval '9 days'),
  ('00000000-0000-4000-8000-00000000f102', '00000000-0000-4000-8000-00000000f001', (SELECT admin FROM demo_ids),   'CONFIRM', now() - interval '9 days 2 hours'),
  ('00000000-0000-4000-8000-00000000f103', '00000000-0000-4000-8000-00000000f002', (SELECT officer FROM demo_ids), 'SUBMIT',  now() - interval '14 days'),
  ('00000000-0000-4000-8000-00000000f104', '00000000-0000-4000-8000-00000000f002', (SELECT admin FROM demo_ids),   'CONFIRM', now() - interval '14 days 1 hour'),
  ('00000000-0000-4000-8000-00000000f105', '00000000-0000-4000-8000-00000000f003', (SELECT officer FROM demo_ids), 'SUBMIT',  now() - interval '22 days'),
  ('00000000-0000-4000-8000-00000000f106', '00000000-0000-4000-8000-00000000f003', (SELECT admin FROM demo_ids),   'CONFIRM', now() - interval '22 days 3 hours'),
  ('00000000-0000-4000-8000-00000000f107', '00000000-0000-4000-8000-00000000f004', (SELECT admin FROM demo_ids),   'ISSUE',   now() - interval '1 hour')
ON CONFLICT ("id") DO NOTHING;

COMMIT;
