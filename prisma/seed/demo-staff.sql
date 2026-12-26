-- Demo data for the Krishi Doctor and admin demo apps, and real names for the three demo accounts. Run after demo-accounts.sql and
-- demo-community.sql (it uses the demo community farmers ...0000000c00xx). Idempotent: fixed ids, upserts.
--   psql "$DATABASE_URL_UNPOOLED" -v ON_ERROR_STOP=1 -v farmer_phone=... -v officer_phone=... -v admin_phone=... \
--     -f prisma/seed/demo-staff.sql
-- Phone numbers come from psql variables so they never appear in this file. Times are relative to now (Dhaka).

CREATE TEMP TABLE staff_ids AS
SELECT
  (SELECT id FROM "users" WHERE "phoneNumber" = :'officer_phone' AND role = 'OFFICER') AS officer,
  (SELECT id FROM "users" WHERE "phoneNumber" = :'admin_phone' AND role = 'ADMIN') AS admin;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM staff_ids WHERE officer IS NULL OR admin IS NULL) THEN
    RAISE EXCEPTION 'Officer or admin demo account not found: run prisma/seed/demo-accounts.sql first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "users" WHERE id = '00000000-0000-4000-8000-0000000c0001') THEN
    RAISE EXCEPTION 'Demo community farmers not found: run prisma/seed/demo-community.sql first';
  END IF;
END $$;

-- Real-looking names for the three demo accounts (they sign up as "Farmer Demo" and so on).
UPDATE "users" SET "fullName" = 'আব্দুল মালেক', "updatedAt" = now() WHERE "phoneNumber" = :'farmer_phone' AND role = 'FARMER';
UPDATE "users" SET "fullName" = 'ডা. সাবরিনা হক', "updatedAt" = now() WHERE "phoneNumber" = :'officer_phone' AND role = 'OFFICER';
UPDATE "users" SET "fullName" = 'মাহমুদ হাসান', "updatedAt" = now() WHERE "phoneNumber" = :'admin_phone' AND role = 'ADMIN';

-- ---------------------------------------------------------------------------------------------------------------
-- Leftovers of early sign-up test runs (random phone numbers, test names) crowd the admin lists; remove them.
-- The three demo accounts are never matched.
-- ---------------------------------------------------------------------------------------------------------------
DELETE FROM "users"
WHERE "fullName" IN ('Doc Officer', 'Doc Admin', 'Doc Farmer', 'Demo Officer', 'Demo Admin', 'Demo Farmer', 'Reset Farmer')
  AND "phoneNumber" NOT IN (:'farmer_phone', :'officer_phone', :'admin_phone');

-- ---------------------------------------------------------------------------------------------------------------
-- Krishi Doctor: a week of appointments with the demo farmers, past ones (farmers consulted), and chats.
-- Times use :30 so they never take a slot demo-accounts.sql books for the demo farmer.
-- ---------------------------------------------------------------------------------------------------------------
INSERT INTO "consultations" ("id", "farmerId", "officerId", "startsAt", "endsAt", "callType", "location", "reason", "status", "createdAt")
SELECT v.id::uuid, ('00000000-0000-4000-8000-0000000c00' || v.farmer)::uuid, s.officer, v.starts, v.starts + interval '30 minutes',
       v.call_type, v.location, v.reason, 'BOOKED', now() - interval '3 days'
FROM staff_ids s, (VALUES
  ('00000000-0000-4000-8000-00000000e101', '01', date_trunc('hour', now()) + interval '1 hour 30 minutes', 'CALL', NULL,
   'বীজতলার চারা হলুদ হয়ে যাচ্ছে, কী করব জানতে চাই।'),
  ('00000000-0000-4000-8000-00000000e102', '03', date_trunc('hour', now()) + interval '5 hours 30 minutes', 'VISIT', 'ধামরাই সদর, কৃষক মাঠ স্কুল',
   'টমেটো গাছের পাতা কুঁকড়ে যাচ্ছে, সরাসরি দেখাতে চাই।'),
  ('00000000-0000-4000-8000-00000000e103', '02', (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') + interval '1 day 10 hours 30 minutes') AT TIME ZONE 'Asia/Dhaka', 'CALL', NULL,
   'আলুর জমিতে নাবি ধসা রোগের লক্ষণ দেখা যাচ্ছে।'),
  ('00000000-0000-4000-8000-00000000e104', '05', (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') + interval '1 day 16 hours 30 minutes') AT TIME ZONE 'Asia/Dhaka', 'CALL', NULL,
   'সরিষা তোলার পর জমিতে কোন ফসল লাগালে ভালো হবে?'),
  ('00000000-0000-4000-8000-00000000e105', '06', (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') + interval '3 days 11 hours 30 minutes') AT TIME ZONE 'Asia/Dhaka', 'VISIT', 'সোমভাগ বাজারের পাশের জমি',
   'মাটি পরীক্ষার রিপোর্ট বুঝিয়ে দিতে হবে।'),
  ('00000000-0000-4000-8000-00000000e106', '08', (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') + interval '5 days 10 hours 30 minutes') AT TIME ZONE 'Asia/Dhaka', 'CALL', NULL,
   'বোরো ধানের জন্য সুষম সারের মাত্রা জানতে চাই।'),
  -- Already held: these are the farmers consulted.
  ('00000000-0000-4000-8000-00000000e111', '04', (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') - interval '2 days' + interval '10 hours 30 minutes') AT TIME ZONE 'Asia/Dhaka', 'CALL', NULL,
   'বেগুনের ডগা ও ফল ছিদ্রকারী পোকা দমনের উপায়।'),
  ('00000000-0000-4000-8000-00000000e112', '07', (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') - interval '4 days' + interval '16 hours 30 minutes') AT TIME ZONE 'Asia/Dhaka', 'VISIT', 'নান্নার ইউনিয়ন',
   'পেঁয়াজের পাতা পোড়া রোগ।'),
  ('00000000-0000-4000-8000-00000000e113', '09', (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') - interval '7 days' + interval '11 hours 30 minutes') AT TIME ZONE 'Asia/Dhaka', 'CALL', NULL,
   'গমের বীজ শোধনের নিয়ম।'),
  ('00000000-0000-4000-8000-00000000e114', '01', (date_trunc('day', now() AT TIME ZONE 'Asia/Dhaka') - interval '9 days' + interval '10 hours 30 minutes') AT TIME ZONE 'Asia/Dhaka', 'CALL', NULL,
   'আমন ধান কাটার সঠিক সময়।')
) AS v(id, farmer, starts, call_type, location, reason)
ON CONFLICT ("id") DO UPDATE SET
  "startsAt" = EXCLUDED."startsAt", "endsAt" = EXCLUDED."endsAt", "callType" = EXCLUDED."callType",
  "location" = EXCLUDED."location", "reason" = EXCLUDED."reason", "status" = 'BOOKED', "cancelledAt" = NULL;

-- Chats: four farmers, newest first, each ending with the farmer's or the doctor's last word.
INSERT INTO "expert_threads" ("id", "farmerId", "officerId", "createdAt")
SELECT v.id::uuid, ('00000000-0000-4000-8000-0000000c00' || v.farmer)::uuid, s.officer, now() - interval '10 days'
FROM staff_ids s, (VALUES
  ('00000000-0000-4000-8000-00000000e201', '01'), ('00000000-0000-4000-8000-00000000e202', '03'),
  ('00000000-0000-4000-8000-00000000e203', '02'), ('00000000-0000-4000-8000-00000000e204', '06')
) AS v(id, farmer)
ON CONFLICT ("farmerId", "officerId") DO NOTHING;

DELETE FROM "expert_messages" m USING "expert_threads" t, staff_ids s
WHERE m."threadId" = t.id AND t."officerId" = s.officer
  AND t."farmerId" IN ('00000000-0000-4000-8000-0000000c0001', '00000000-0000-4000-8000-0000000c0003',
                       '00000000-0000-4000-8000-0000000c0002', '00000000-0000-4000-8000-0000000c0006');

INSERT INTO "expert_messages" ("threadId", "senderId", "body", "createdAt")
SELECT t.id, CASE WHEN v.from_farmer THEN t."farmerId" ELSE t."officerId" END, v.body, now() - v.age
FROM staff_ids s
JOIN "expert_threads" t ON t."officerId" = s.officer
JOIN (VALUES
  ('01', true,  'স্যার, বীজতলার চারাগুলো হলুদ হয়ে যাচ্ছে। ছবি পাঠাব?', interval '50 minutes'),
  ('01', false, 'হ্যাঁ পাঠান। আর বীজতলায় পানি জমে আছে কিনা দেখুন।', interval '40 minutes'),
  ('01', true,  'পানি জমে আছে। আজ বিকেলে কল দিলে ভালো হয়।', interval '12 minutes'),
  ('03', true,  'টমেটোর পাতা কুঁকড়ে যাচ্ছে, সাদা মাছি দেখছি।', interval '1 day 3 hours'),
  ('03', false, 'হলুদ আঠালো ফাঁদ দিন, আজ বিকেলে এসে দেখব।', interval '1 day 2 hours'),
  ('02', true,  'আলুর পাতায় কালো দাগ পড়ছে।', interval '2 days 5 hours'),
  ('02', false, 'নাবি ধসা হতে পারে। কাল সকালে কথা বলি, ততক্ষণ সেচ বন্ধ রাখুন।', interval '2 days 4 hours'),
  ('06', true,  'ধন্যবাদ স্যার, আপনার পরামর্শে মাটি পরীক্ষা করিয়েছি।', interval '4 days')
) AS v(farmer, from_farmer, body, age) ON t."farmerId" = ('00000000-0000-4000-8000-0000000c00' || v.farmer)::uuid;

-- ---------------------------------------------------------------------------------------------------------------
-- Admin: Krishi Doctors waiting for verification (with a document), open reports, and an alert to confirm.
-- ---------------------------------------------------------------------------------------------------------------
INSERT INTO "users" ("id", "phoneNumber", "role", "fullName", "passwordHash", "status", "upazilaId", "officerVerifiedAt", "createdAt", "updatedAt")
VALUES
  ('00000000-0000-4000-8000-00000000e301', '01300000301', 'OFFICER', 'ডা. তানভীর আহমেদ', NULL, 'PENDING_VERIFICATION', 438, NULL, now() - interval '3 hours', now()),
  ('00000000-0000-4000-8000-00000000e302', '01300000302', 'OFFICER', 'ফারহানা ইসলাম',    NULL, 'PENDING_VERIFICATION', 437, NULL, now() - interval '1 day', now()),
  ('00000000-0000-4000-8000-00000000e303', '01300000303', 'OFFICER', 'মো. সাইফুল ইসলাম',  NULL, 'PENDING_VERIFICATION', 438, NULL, now() - interval '2 days', now())
ON CONFLICT ("id") DO UPDATE SET "officerVerifiedAt" = NULL, "status" = 'PENDING_VERIFICATION', "disabledAt" = NULL, "createdAt" = EXCLUDED."createdAt";

-- A one-page PDF stands in for each certificate.
INSERT INTO "officer_documents" ("userId", "fileName", "mimeType", "data")
SELECT v.id::uuid, v.file, 'application/pdf', convert_to(
  '%PDF-1.4' || chr(10) || '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj ' ||
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 120]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj ' ||
  '4 0 obj<</Length 60>>stream' || chr(10) || 'BT /F1 14 Tf 20 60 Td (Agriculture graduate certificate) Tj ET' || chr(10) || 'endstream endobj ' ||
  '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj trailer<</Root 1 0 R>>' || chr(10) || '%%EOF', 'UTF8')
FROM (VALUES ('00000000-0000-4000-8000-00000000e301', 'certificate-tanvir.pdf'),
             ('00000000-0000-4000-8000-00000000e302', 'certificate-farhana.pdf'),
             ('00000000-0000-4000-8000-00000000e303', 'certificate-saiful.pdf')) AS v(id, file)
ON CONFLICT ("userId") DO NOTHING;

-- Reports from demo farmers on other farmers' posts.
-- Posts shift as farmers post, so these fixed-id reports are cleared and placed again on each run.
DELETE FROM "community_reports" WHERE id IN ('00000000-0000-4000-8000-00000000e401', '00000000-0000-4000-8000-00000000e402', '00000000-0000-4000-8000-00000000e403');
INSERT INTO "community_reports" ("id", "postId", "reporterId", "reason", "status")
SELECT v.id::uuid, p.id, ('00000000-0000-4000-8000-0000000c00' || v.reporter)::uuid, v.reason, 'OPEN'
FROM (VALUES
  ('00000000-0000-4000-8000-00000000e401', '04', 0, 'এটা কীটনাশকের দোকানের বিজ্ঞাপন মনে হচ্ছে।'),
  ('00000000-0000-4000-8000-00000000e402', '07', 1, 'ভুল তথ্য দেওয়া হয়েছে, কৃষকরা ক্ষতিগ্রস্ত হতে পারেন।'),
  ('00000000-0000-4000-8000-00000000e403', '09', 2, 'অপমানজনক মন্তব্য আছে।')
) AS v(id, reporter, n, reason)
JOIN LATERAL (
  SELECT id FROM "community_posts"
  WHERE "authorId" <> ('00000000-0000-4000-8000-0000000c00' || v.reporter)::uuid
  ORDER BY "createdAt" DESC OFFSET v.n LIMIT 1
) p ON true
ON CONFLICT ("postId", "reporterId") DO UPDATE SET "reason" = EXCLUDED."reason", "status" = 'OPEN';

-- An alert the Krishi Doctor submitted, waiting for the admin to confirm.
INSERT INTO "farm_alerts" ("id", "submittedById", "confirmedById", "confirmedAt", "districtId", "upazilaId", "title", "body", "status", "endsAt", "createdAt", "updatedAt", "severity")
SELECT '00000000-0000-4000-8000-00000000e501', s.officer, NULL, NULL, 55, NULL,
  'ঘন কুয়াশায় আলুর নাবি ধসা রোগের ঝুঁকি',
  'আগামী কয়েক দিন ঘন কুয়াশা থাকবে। আলুর জমিতে নাবি ধসা রোগ ছড়াতে পারে। আক্রান্ত গাছ তুলে ফেলুন এবং কৃষি অফিসের পরামর্শে ছত্রাকনাশক দিন।',
  'PENDING', now() + interval '6 days', now() - interval '2 hours', now() - interval '2 hours', 'MEDIUM'
FROM staff_ids s
ON CONFLICT ("id") DO UPDATE SET "status" = 'PENDING', "confirmedById" = NULL, "confirmedAt" = NULL,
  "endsAt" = EXCLUDED."endsAt", "createdAt" = EXCLUDED."createdAt", "updatedAt" = EXCLUDED."updatedAt";
