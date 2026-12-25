-- Demo community: 10 demo farmers (no password, so nobody can sign in as them), 3 local upazila groups and
-- 3 topic groups, friendships with Farmer Demo, and Bangla posts with comments and likes, in groups and in the
-- open feed. Video bytes are added afterwards by demo-community-media.sh.
--
-- Idempotent (fixed ids, upserts); post times are relative to the day it runs. Finds Farmer Demo through the
-- seeded cost record d030 from demo-accounts.sql, so run that seed first:
--   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/seed/demo-community.sql
-- Ids: users ...0000000c00xx, groups ...0000000c01xx, posts ...0000000c10xx, comments ...0000000c20xx,
-- notifications ...0000000c30xx.

CREATE TEMP TABLE demo_farmer AS
SELECT "userId" AS id FROM "cost_records" WHERE id = '00000000-0000-4000-8000-00000000d030';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM demo_farmer) THEN
    RAISE EXCEPTION 'Demo farmer not found: run prisma/seed/demo-accounts.sql first';
  END IF;
END $$;

INSERT INTO "users" ("id", "phoneNumber", "role", "fullName", "passwordHash", "status", "upazilaId", "createdAt", "updatedAt") VALUES
  ('00000000-0000-4000-8000-0000000c0001', '01300000101', 'FARMER', 'আব্দুল করিম',    NULL, 'ACTIVE', 438, now() - interval '200 days', now()),
  ('00000000-0000-4000-8000-0000000c0002', '01300000102', 'FARMER', 'রহিমা খাতুন',     NULL, 'ACTIVE', 438, now() - interval '180 days', now()),
  ('00000000-0000-4000-8000-0000000c0003', '01300000103', 'FARMER', 'সেলিম মিয়া',      NULL, 'ACTIVE', 438, now() - interval '170 days', now()),
  ('00000000-0000-4000-8000-0000000c0004', '01300000104', 'FARMER', 'নাসির উদ্দিন',    NULL, 'ACTIVE', 437, now() - interval '160 days', now()),
  ('00000000-0000-4000-8000-0000000c0005', '01300000105', 'FARMER', 'শাহনাজ পারভীন',   NULL, 'ACTIVE', 437, now() - interval '150 days', now()),
  ('00000000-0000-4000-8000-0000000c0006', '01300000106', 'FARMER', 'জাহিদ হাসান',     NULL, 'ACTIVE', 432, now() - interval '140 days', now()),
  ('00000000-0000-4000-8000-0000000c0007', '01300000107', 'FARMER', 'ফরিদা ইয়াসমিন',  NULL, 'ACTIVE', 432, now() - interval '130 days', now()),
  ('00000000-0000-4000-8000-0000000c0008', '01300000108', 'FARMER', 'আবুল কাশেম',      NULL, 'ACTIVE', 439, now() - interval '120 days', now()),
  ('00000000-0000-4000-8000-0000000c0009', '01300000109', 'FARMER', 'মোস্তফা কামাল',   NULL, 'ACTIVE', 438, now() - interval '110 days', now()),
  ('00000000-0000-4000-8000-0000000c0010', '01300000110', 'FARMER', 'সুমি আক্তার',     NULL, 'ACTIVE', 437, now() - interval '100 days', now()),
  -- Friends of Farmer Demo only (they keep "People you may know" unchanged).
  ('00000000-0000-4000-8000-0000000c0011', '01300000111', 'FARMER', 'হাবিবুর রহমান',   NULL, 'ACTIVE', 438, now() - interval '95 days', now()),
  ('00000000-0000-4000-8000-0000000c0012', '01300000112', 'FARMER', 'নাজমা বেগম',      NULL, 'ACTIVE', 437, now() - interval '90 days', now()),
  ('00000000-0000-4000-8000-0000000c0013', '01300000113', 'FARMER', 'রফিক মোল্লা',      NULL, 'ACTIVE', 432, now() - interval '85 days', now()),
  ('00000000-0000-4000-8000-0000000c0014', '01300000114', 'FARMER', 'তানিয়া সুলতানা',  NULL, 'ACTIVE', 439, now() - interval '80 days', now()),
  ('00000000-0000-4000-8000-0000000c0015', '01300000115', 'FARMER', 'আলমগীর হোসেন',    NULL, 'ACTIVE', 437, now() - interval '75 days', now())
ON CONFLICT ("id") DO UPDATE SET "fullName" = EXCLUDED."fullName", "upazilaId" = EXCLUDED."upazilaId", "status" = 'ACTIVE', "disabledAt" = NULL;

INSERT INTO "community_groups" ("id", "name", "description", "upazilaId") VALUES
  ('00000000-0000-4000-8000-0000000c0101', 'ধামরাই উপজেলা কৃষক দল', 'ধামরাইয়ের কৃষকদের খবর, প্রশ্ন আর পরামর্শের জায়গা।', 438),
  ('00000000-0000-4000-8000-0000000c0102', 'সাভার কৃষক সমাজ', 'সাভার উপজেলার কৃষক ভাইবোনদের দল।', 437),
  ('00000000-0000-4000-8000-0000000c0103', 'মানিকগঞ্জ সদর কৃষি পরিবার', 'মানিকগঞ্জ সদরের চাষিদের অভিজ্ঞতা ভাগাভাগি।', 432),
  ('00000000-0000-4000-8000-0000000c0104', 'জৈব সার ও কম্পোস্ট', 'কেঁচো সার, বায়োগ্যাস আর জৈব চাষ নিয়ে আলোচনা।', NULL),
  ('00000000-0000-4000-8000-0000000c0105', 'মাছ-ধান ও পুকুর চাষ', 'ধানক্ষেতে মাছ, মিশ্র মাছ চাষ আর হাঁস পালন।', NULL),
  ('00000000-0000-4000-8000-0000000c0106', 'শীতের সবজি চাষি', 'টমেটো, ফুলকপি, আলু, শিমসহ রবি মৌসুমের সবজি।', NULL)
ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "description" = EXCLUDED."description", "upazilaId" = EXCLUDED."upazilaId";

-- Cover photos (static files, credits in public/community/groups/CREDITS.md).
UPDATE "community_groups" g SET "coverPath" = '/community/groups/' || v.file || '.webp'
FROM (VALUES ('01', 'dhamrai'), ('02', 'savar'), ('03', 'manikganj'), ('04', 'compost'), ('05', 'fish-rice'), ('06', 'winter-vegetables')) AS v(n, file)
WHERE g.id = ('00000000-0000-4000-8000-0000000c01' || v.n)::uuid;

-- Farmer Demo joins Dhamrai, compost and winter vegetables; the fish group is left for trying "join".
INSERT INTO "community_group_members" ("groupId", "userId", "role")
SELECT ('00000000-0000-4000-8000-0000000c01' || g)::uuid, ('00000000-0000-4000-8000-0000000c00' || u)::uuid, r
FROM (VALUES
  ('01','01','ADMIN'), ('01','02','MEMBER'), ('01','03','MEMBER'),
  ('02','04','ADMIN'), ('02','05','MEMBER'), ('02','10','MEMBER'),
  ('03','06','ADMIN'), ('03','07','MEMBER'),
  ('04','08','ADMIN'), ('04','02','MEMBER'), ('04','05','MEMBER'), ('04','07','MEMBER'),
  ('05','06','ADMIN'), ('05','03','MEMBER'), ('05','09','MEMBER'), ('05','04','MEMBER'),
  ('06','05','ADMIN'), ('06','01','MEMBER'), ('06','07','MEMBER'), ('06','10','MEMBER'), ('06','08','MEMBER')
) AS v(g, u, r)
ON CONFLICT ("groupId", "userId") DO UPDATE SET "role" = EXCLUDED."role";
-- Mostafa (Dhamrai) shares no group with Farmer Demo, so he is suggested as "from your upazila".
DELETE FROM "community_group_members" WHERE "groupId" = '00000000-0000-4000-8000-0000000c0101' AND "userId" = '00000000-0000-4000-8000-0000000c0009';

INSERT INTO "community_group_members" ("groupId", "userId", "role")
SELECT g::uuid, d.id, 'MEMBER' FROM demo_farmer d,
  unnest(ARRAY['00000000-0000-4000-8000-0000000c0101', '00000000-0000-4000-8000-0000000c0104', '00000000-0000-4000-8000-0000000c0106']) AS g
ON CONFLICT ("groupId", "userId") DO NOTHING;

-- Friends: Karim and Nasir are friends with Farmer Demo; Rahima has asked (pending, with a notification);
-- Farmer Demo has asked Jahid. A few friendships among the demo farmers too.
DELETE FROM "friendships" f USING demo_farmer d
WHERE (f."requesterId" = d.id OR f."addresseeId" = d.id)
  AND (f."requesterId"::text LIKE '00000000-0000-4000-8000-0000000c00%' OR f."addresseeId"::text LIKE '00000000-0000-4000-8000-0000000c00%');
INSERT INTO "friendships" ("requesterId", "addresseeId", "status", "createdAt", "respondedAt")
SELECT a, b, s, now() - age, CASE WHEN s = 'ACCEPTED' THEN now() - age + interval '1 hour' END
FROM demo_farmer d, LATERAL (VALUES
  (d.id, '00000000-0000-4000-8000-0000000c0001'::uuid, 'ACCEPTED', interval '40 days'),
  ('00000000-0000-4000-8000-0000000c0004'::uuid, d.id, 'ACCEPTED', interval '25 days'),
  ('00000000-0000-4000-8000-0000000c0002'::uuid, d.id, 'PENDING', interval '3 hours'),
  (d.id, '00000000-0000-4000-8000-0000000c0011'::uuid, 'ACCEPTED', interval '20 days'),
  ('00000000-0000-4000-8000-0000000c0012'::uuid, d.id, 'ACCEPTED', interval '15 days'),
  (d.id, '00000000-0000-4000-8000-0000000c0013'::uuid, 'ACCEPTED', interval '10 days'),
  ('00000000-0000-4000-8000-0000000c0014'::uuid, d.id, 'ACCEPTED', interval '6 days'),
  (d.id, '00000000-0000-4000-8000-0000000c0015'::uuid, 'ACCEPTED', interval '2 days'),
  (d.id, '00000000-0000-4000-8000-0000000c0006'::uuid, 'PENDING', interval '1 day'),
  ('00000000-0000-4000-8000-0000000c0001'::uuid, '00000000-0000-4000-8000-0000000c0003'::uuid, 'ACCEPTED', interval '90 days'),
  ('00000000-0000-4000-8000-0000000c0004'::uuid, '00000000-0000-4000-8000-0000000c0005'::uuid, 'ACCEPTED', interval '60 days'),
  ('00000000-0000-4000-8000-0000000c0006'::uuid, '00000000-0000-4000-8000-0000000c0007'::uuid, 'ACCEPTED', interval '50 days')
) AS v(a, b, s, age)
ON CONFLICT DO NOTHING;

INSERT INTO "notifications" ("id", "recipientId", "actorId", "postId", "kind", "readAt", "createdAt")
SELECT '00000000-0000-4000-8000-0000000c3001', d.id, '00000000-0000-4000-8000-0000000c0002', NULL, 'FRIEND_REQUEST', NULL, now() - interval '3 hours'
FROM demo_farmer d
ON CONFLICT ("id") DO UPDATE SET "readAt" = NULL, "createdAt" = EXCLUDED."createdAt";

-- Posts. group = NULL is the open feed. Video posts (c1001-c1003) get their bytes from demo-community-media.sh.
INSERT INTO "community_posts" ("id", "authorId", "groupId", "body", "createdAt")
SELECT ('00000000-0000-4000-8000-0000000c10' || p)::uuid, ('00000000-0000-4000-8000-0000000c00' || a)::uuid,
       CASE WHEN g IS NULL THEN NULL ELSE ('00000000-0000-4000-8000-0000000c01' || g)::uuid END, b, now() - age
FROM (VALUES
  ('01', '08', '04', '🐄🔥 গোবর আর বর্জ্য নয়, সম্পদ! একদিকে রান্নার গ্যাস, অন্যদিকে জমির জৈব সার। 🌱♻️', interval '2 hours'),
  ('02', '06', '05', '🐟🦆🌿 এক পুকুর, অনেক রকম মাছ! ২৫০০ বছরের পুরনো চীনা পদ্ধতিতে প্রকৃতির চক্রেই কমে খরচ, বাড়ে আয়। ♻️💰', interval '9 hours'),
  ('03', '03', NULL, '🌾🐟 একই জমি, একই মৌসুম, দুই ফসল! কম খরচে ধানের সাথে মাছ, কৃষকের বাড়তি আয়। 💰', interval '1 day 4 hours'),
  ('04', '01', '01', 'ধামরাইয়ের কুশুরা ইউনিয়নে এবার বোরো বীজতলা একটু দেরিতে করলাম, শীত বেশি পড়ায় চারা হলুদ হয়ে যাচ্ছিল। রাতে পলিথিন দিয়ে ঢেকে রাখছি, এখন ভালো আছে।', interval '35 minutes'),
  ('05', '02', '01', 'কেউ কি জানেন ধামরাই বাজারে ব্রি ধান ৮৯ এর বীজ এখন কত করে বিক্রি হচ্ছে? গতবার ১২০ টাকা কেজি নিয়েছিল।', interval '5 hours'),
  ('06', '03', '01', 'আগামী শুক্রবার বিকেলে ইউনিয়ন পরিষদে কৃষি অফিসার আসবেন, সরিষার জাব পোকা নিয়ে কথা বলবেন। সবাই আসবেন।', interval '20 hours'),
  ('07', '03', '01', 'আমাদের এলাকায় এবার আলুর দাম কম। হিমাগারে রাখব নাকি এখনই বেচে দেব, বুঝতে পারছি না। আপনারা কী করছেন?', interval '2 days 3 hours'),
  ('08', '04', '02', 'সাভারের আশুলিয়ায় ফুলকপিতে লেদা পোকা দেখা দিয়েছে। নিম তেল স্প্রে করে কিছুটা কমেছে। আর কেউ এমন সমস্যায় পড়েছেন?', interval '3 hours'),
  ('09', '05', '02', 'আজ প্রথমবার নিজের হাতে বানানো কেঁচো সার বেগুন ক্ষেতে দিলাম। দুই মাস লেগেছে বানাতে, খরচ প্রায় নেই বললেই চলে।', interval '1 day 1 hour'),
  ('10', '10', '02', 'সাভারে কেউ পাওয়ার টিলার ভাড়া দেন? দুই বিঘা জমি চাষ করাতে হবে এই সপ্তাহে।', interval '2 days 6 hours'),
  ('11', '06', '03', 'মানিকগঞ্জে এবার সরিষার ফুল খুব ভালো এসেছে। মৌমাছির বাক্স বসিয়েছি, ফলন আর মধু দুটোই বাড়বে আশা করি।', interval '7 hours'),
  ('12', '07', '03', 'শীতের সকালে গরুর বাছুরকে চটের বস্তা দিয়ে ঢেকে রাখুন আর ঠান্ডা পানি খাওয়াবেন না। গত বছর আমার একটা বাছুর নিউমোনিয়ায় ভুগেছিল।', interval '1 day 9 hours'),
  ('13', '02', '04', 'বাড়ির রান্নাঘরের সবজির খোসা, চায়ের পাতা আর শুকনো পাতা মিশিয়ে গর্তে রাখলে দেড় মাসে ভালো কম্পোস্ট হয়। শুধু মাঝে মাঝে উল্টে দিতে হয়।', interval '4 hours'),
  ('14', '05', '04', 'ট্রাইকো-কম্পোস্ট কি সাধারণ কম্পোস্টের চেয়ে ভালো? দাম তো প্রায় দ্বিগুণ। কেউ ব্যবহার করে থাকলে জানাবেন।', interval '1 day 12 hours'),
  ('15', '09', '05', 'ধানক্ষেতে মাছ ছাড়ার আগে আইল অন্তত এক ফুট উঁচু করে নিন, নইলে বৃষ্টিতে মাছ বের হয়ে যায়। কার্প আর তেলাপিয়া ভালো হয়।', interval '6 hours'),
  ('16', '04', '05', 'পুকুরে হাঁস রাখলে কি মাছের ক্ষতি হয়? আমার পুকুর ছোট, ৩০ শতাংশের মতো।', interval '2 days'),
  ('17', '05', '06', 'টমেটো গাছে খুঁটি দেওয়ার সময় এখনই। দেরি করলে ফলের ভারে ডাল ভেঙে যায়।', interval '50 minutes'),
  ('18', '10', '06', 'আমার শিম গাছে ফুল আসছে কিন্তু ঝরে যাচ্ছে। সেচ কম হচ্ছে নাকি অন্য কিছু? ছবিসহ পোস্ট দিতে চেয়েছিলাম, নেট খারাপ।', interval '8 hours'),
  ('19', '01', '06', 'লাল শাক তিন সপ্তাহে তোলা যায়, শীতে বাজারে দামও ভালো। জমির এক কোনায় হলেও লাগিয়ে দিন।', interval '1 day 6 hours'),
  ('20', '08', '06', 'কেরাণীগঞ্জের পাইকাররা এবার বাঁধাকপি ১৫ টাকা পিস নিচ্ছে। ঢাকার কারওয়ান বাজারে নিলে ২২-২৫ পাওয়া যায়, কিন্তু গাড়ি ভাড়া আছে।', interval '3 days'),
  ('21', '07', NULL, 'সবাইকে শুভ সকাল। আজ কুয়াশা অনেক, সকালে সেচ না দিয়ে দুপুরের দিকে দিন।', interval '1 hour 30 minutes'),
  ('22', '06', NULL, 'কৃষি কার্ড দিয়ে সারের ভর্তুকি তুলতে ইউনিয়ন ডিজিটাল সেন্টারে গেলাম, দশ মিনিটেই হয়ে গেল। যাদের কার্ড নেই, এখনই করে নিন।', interval '10 hours'),
  ('23', '04', NULL, 'মাটি পরীক্ষা করিয়েছেন কেউ? উপজেলা কৃষি অফিসে নমুনা দিলে বিনামূল্যে করে দেয়, রিপোর্ট পেতে দুই সপ্তাহ লাগে।', interval '1 day 18 hours'),
  ('24', '10', NULL, 'প্রথমবার মাশরুম চাষ শুরু করলাম ঘরের এক কোনায়। খড় সিদ্ধ করে প্যাকেট বানিয়েছি, দেখি কেমন হয়!', interval '2 days 10 hours'),
  ('25', '09', NULL, 'বৃষ্টির আগে ইউরিয়া দেবেন না, ধুয়ে চলে যায়। আবহাওয়ার খবর দেখে তারপর সার দিন।', interval '4 days'),
  ('26', '01', NULL, 'গতকাল জমিতে প্রথম সরিষা তোলা শুরু করলাম। এবার বিঘাপ্রতি প্রায় ৬ মণ আশা করছি।', interval '5 days')
) AS v(p, a, g, b, age)
ON CONFLICT ("id") DO UPDATE SET "authorId" = EXCLUDED."authorId", "groupId" = EXCLUDED."groupId", "body" = EXCLUDED."body", "createdAt" = EXCLUDED."createdAt";

-- Comments (Farmer Demo is "D").
INSERT INTO "community_comments" ("id", "postId", "authorId", "body", "createdAt")
SELECT ('00000000-0000-4000-8000-0000000c20' || c)::uuid, ('00000000-0000-4000-8000-0000000c10' || p)::uuid,
       CASE WHEN a = 'D' THEN d.id ELSE ('00000000-0000-4000-8000-0000000c00' || a)::uuid END, b,
       (SELECT "createdAt" FROM community_posts WHERE id = ('00000000-0000-4000-8000-0000000c10' || p)::uuid) + after
FROM demo_farmer d, LATERAL (VALUES
  ('01', '01', '02', 'খুব কাজের ভিডিও! আমাদের তিনটা গরু আছে, বায়োগ্যাস প্ল্যান্ট বানাতে কত খরচ হয় জানেন?', interval '20 minutes'),
  ('02', '01', '08', 'ছোট প্ল্যান্ট ২৫-৩০ হাজার টাকায় হয়। উপজেলা পল্লী উন্নয়ন অফিসে খোঁজ নিন, ঋণও পাওয়া যায়।', interval '45 minutes'),
  ('03', '01', 'D', 'ভিডিওটা সেভ করে রাখলাম, পরে দেখাব বাড়ির সবাইকে।', interval '1 hour'),
  ('04', '02', '09', 'রুই, কাতলা, মৃগেল একসাথে দিলে পুকুরের তিন স্তরেই খাবার খায়, এটাই আসল কৌশল।', interval '1 hour'),
  ('05', '02', '04', 'হাঁসের বিষ্ঠা মাছের খাবার হয়, তাহলে আমার প্রশ্নের উত্তর এখানেই পেয়ে গেলাম 😊', interval '3 hours'),
  ('06', '03', '01', 'ধানে কীটনাশক দিলে মাছের কী হবে? এটা নিয়ে ভয় পাই।', interval '2 hours'),
  ('07', '03', '03', 'ধান-মাছ চাষে কীটনাশক প্রায় লাগেই না, মাছই পোকা খেয়ে ফেলে। দিলেও মাছ আগে নালায় সরিয়ে নিতে হয়।', interval '3 hours'),
  ('08', '04', 'D', 'আমিও রাতে পলিথিন দিচ্ছি। দিনে রোদ উঠলে সরিয়ে দিতে ভুলবেন না।', interval '15 minutes'),
  ('09', '05', '09', 'গত সপ্তাহে ১৩০ টাকা নিয়েছে, বিএডিসির ডিলারের কাছে ১১০ টাকায় পাবেন।', interval '1 hour'),
  ('10', '07', '01', 'হিমাগারে রাখার খরচ কেজিতে প্রায় ৭-৮ টাকা। দুই মাসে দাম না বাড়লে লোকসান।', interval '2 hours'),
  ('11', '08', '05', 'ফেরোমন ফাঁদ দিয়েও দেখতে পারেন, আমার কাজে দিয়েছে।', interval '1 hour'),
  ('12', '09', '10', 'আপা, কেঁচো কোথা থেকে কিনেছিলেন?', interval '2 hours'),
  ('13', '09', '05', 'সাভার উপজেলা কৃষি অফিসের পাশে একজন বিক্রি করেন, ৫০০ টাকায় এক কেজি।', interval '3 hours'),
  ('14', '11', '07', 'মাশাআল্লাহ! মধু বিক্রি করবেন? আমার লাগবে।', interval '1 hour'),
  ('15', '16', '06', 'ক্ষতি হয় না, বরং উপকার। তবে ৩০ শতাংশে ১৫-২০টার বেশি হাঁস রাখবেন না।', interval '2 hours'),
  ('16', '17', 'D', 'ধন্যবাদ আপা, আজই বাঁশ কিনে আনব।', interval '30 minutes'),
  ('17', '18', '07', 'ফুল আসার সময় হালকা সেচ দিন আর বোরন সার একটু দিয়ে দেখুন।', interval '2 hours'),
  ('18', '22', '02', 'কোন কাগজপত্র লাগে ভাই?', interval '1 hour'),
  ('19', '22', '06', 'জাতীয় পরিচয়পত্র আর জমির খতিয়ানের কপি।', interval '2 hours'),
  ('20', '24', '04', 'শুভকামনা! আলো যেন কম থাকে, আর বাতাস চলাচল রাখবেন।', interval '4 hours')
) AS v(c, p, a, b, after)
ON CONFLICT ("id") DO UPDATE SET "body" = EXCLUDED."body", "createdAt" = EXCLUDED."createdAt";

-- Likes: each post gets a different handful of demo farmers; Farmer Demo likes a few.
INSERT INTO "community_post_likes" ("postId", "userId")
SELECT ('00000000-0000-4000-8000-0000000c10' || lpad(p::text, 2, '0'))::uuid, ('00000000-0000-4000-8000-0000000c00' || lpad(u::text, 2, '0'))::uuid
FROM generate_series(1, 26) AS p, generate_series(1, 10) AS u
WHERE (p * 7 + u * 3) % 10 < 3 + (p % 4)
ON CONFLICT DO NOTHING;
INSERT INTO "community_post_likes" ("postId", "userId")
SELECT ('00000000-0000-4000-8000-0000000c10' || p)::uuid, d.id FROM demo_farmer d, unnest(ARRAY['01', '03', '09', '17']) AS p
ON CONFLICT DO NOTHING;

-- Reactions on Farmer Demo's own posts (d050, d051 from demo-accounts.sql), each with its notification, unread.
INSERT INTO "community_post_likes" ("postId", "userId")
SELECT v.p::uuid, ('00000000-0000-4000-8000-0000000c00' || v.u)::uuid
FROM (VALUES ('00000000-0000-4000-8000-00000000d050', '01'), ('00000000-0000-4000-8000-00000000d050', '03'),
             ('00000000-0000-4000-8000-00000000d051', '02'), ('00000000-0000-4000-8000-00000000d051', '05')) AS v(p, u)
ON CONFLICT DO NOTHING;
INSERT INTO "community_comments" ("id", "postId", "authorId", "body", "createdAt") VALUES
  ('00000000-0000-4000-8000-0000000c2021', '00000000-0000-4000-8000-00000000d050', '00000000-0000-4000-8000-0000000c0003',
   'হ্যাঁ ভাই, আমার জমিতেও হয়েছে। হালকা করে ইউরিয়া উপরি-প্রয়োগ দিন, আর পানি জমতে দেবেন না।', now() - interval '20 hours'),
  ('00000000-0000-4000-8000-0000000c2022', '00000000-0000-4000-8000-00000000d051', '00000000-0000-4000-8000-0000000c0002',
   'দারুণ পরামর্শ! গতবার বৃষ্টিতে আমার পুরো সার ধুয়ে গিয়েছিল।', now() - interval '1 hour')
ON CONFLICT ("id") DO UPDATE SET "body" = EXCLUDED."body", "createdAt" = EXCLUDED."createdAt";
INSERT INTO "notifications" ("id", "recipientId", "actorId", "postId", "kind", "readAt", "createdAt")
SELECT v.id::uuid, d.id, ('00000000-0000-4000-8000-0000000c00' || v.actor)::uuid, v.post::uuid, v.kind, NULL, now() - v.age
FROM demo_farmer d, (VALUES
  ('00000000-0000-4000-8000-0000000c3002', '01', '00000000-0000-4000-8000-00000000d050', 'LIKE', interval '22 hours'),
  ('00000000-0000-4000-8000-0000000c3003', '03', '00000000-0000-4000-8000-00000000d050', 'COMMENT', interval '20 hours'),
  ('00000000-0000-4000-8000-0000000c3004', '05', '00000000-0000-4000-8000-00000000d051', 'LIKE', interval '2 hours'),
  ('00000000-0000-4000-8000-0000000c3005', '02', '00000000-0000-4000-8000-00000000d051', 'COMMENT', interval '1 hour')
) AS v(id, actor, post, kind, age)
ON CONFLICT ("id") DO UPDATE SET "readAt" = NULL, "createdAt" = EXCLUDED."createdAt";

-- Task, alert and appointment notifications are raised by the app when Farmer Demo next opens it (a crop stage's
-- new task, and the overdue tasks, ended alert and today's appointments from demo-accounts.sql). Clear the old
-- ones so they are raised again, dated for this run.
DELETE FROM "notifications" n USING demo_farmer d
WHERE n."recipientId" = d.id AND n."kind" IN ('TASK_NEW', 'TASK_OVERDUE', 'ALERT_ENDED', 'MEETING_SOON');

-- Messages: five conversations with Farmer Demo, of different ages (today, this week, older) and with unread ones.
-- from_demo = true means Farmer Demo sent it. Unread only applies to messages Farmer Demo received.
INSERT INTO "direct_messages" ("id", "senderId", "recipientId", "body", "createdAt", "readAt")
SELECT ('00000000-0000-4000-8000-0000000c40' || n)::uuid,
       CASE WHEN from_demo THEN d.id ELSE ('00000000-0000-4000-8000-0000000c00' || other)::uuid END,
       CASE WHEN from_demo THEN ('00000000-0000-4000-8000-0000000c00' || other)::uuid ELSE d.id END,
       body, now() - age, CASE WHEN unread THEN NULL ELSE now() - age + interval '5 minutes' END
FROM demo_farmer d, (VALUES
  ('01', '01', true,  'করিম ভাই, আপনার বীজতলার চারা এখন কেমন আছে?', interval '2 hours', false),
  ('02', '01', false, 'আলহামদুলিল্লাহ, পলিথিন দেওয়ার পর হলুদ ভাব কেটে গেছে।', interval '95 minutes', true),
  ('03', '01', false, 'কাল সকালে আমার জমিতে আসবেন? মাজরা পোকার ফাঁদ দেখাব।', interval '20 minutes', true),
  ('04', '04', false, 'ভাই, সাভারে ইউরিয়া সারের দাম কত যাচ্ছে এখন?', interval '7 hours', false),
  ('05', '04', true,  'আমাদের এখানে ২৭ টাকা কেজি। ডিলারের কাছে রশিদ চেয়ে নেবেন।', interval '6 hours', false),
  ('06', '03', false, 'আপনার মাছ-ধান ক্ষেতের ভিডিওটা খুব কাজের ছিল। পানির গভীরতা কত রাখেন?', interval '3 days', true),
  ('07', '05', true,  'আপা, কেঁচো সারের জন্য কেঁচো কোথা থেকে কিনেছিলেন?', interval '12 days 3 hours', false),
  ('08', '05', false, 'ধামরাই কৃষি অফিসের পাশের নার্সারিতে পাবেন, ৫০০ টাকা কেজি।', interval '12 days', false),
  ('09', '07', false, 'শীতের সবজির বীজ ভাগাভাগি করবেন? আমার কাছে বাড়তি লাউয়ের বীজ আছে।', interval '30 days', false)
) AS v(n, other, from_demo, body, age, unread)
ON CONFLICT ("id") DO UPDATE SET "senderId" = EXCLUDED."senderId", "recipientId" = EXCLUDED."recipientId",
  "body" = EXCLUDED."body", "createdAt" = EXCLUDED."createdAt", "readAt" = EXCLUDED."readAt";

-- Show every friend suggestion again for the demo.
DELETE FROM "friend_suggestion_dismissals" d USING demo_farmer f WHERE d."userId" = f.id;

-- Saved posts (photos, a video and text) and saved suggestions, one of them a video tip.
-- A video tip's title must match JSON.stringify(title) in src/server/farmer/video-tips.ts.
INSERT INTO "saved_items" ("userId", "postId", "createdAt")
SELECT d.id, ('00000000-0000-4000-8000-0000000c10' || p)::uuid, now() - age
FROM demo_farmer d, (VALUES ('26', interval '1 hour'), ('02', interval '5 hours'), ('09', interval '1 day'),
  ('04', interval '2 days'), ('17', interval '3 days'), ('12', interval '5 days'), ('01', interval '8 days')) AS v(p, age)
ON CONFLICT ("userId", "postId") DO UPDATE SET "createdAt" = EXCLUDED."createdAt";

INSERT INTO "saved_items" ("userId", "suggestionTitle", "suggestionDescription", "createdAt")
SELECT d.id, title, description, now() - age
FROM demo_farmer d, (VALUES
  ('{"bn":"সঠিক নিয়মে ধানের চারা রোপণ","en":"Planting rice seedlings the right way"}',
   '{"bn":"সঠিক সময়ে, সঠিক নিয়মে ধানের চারা রোপণ করুন। যত্ন নিন ফসলের, বাড়ান ভালো ফলনের সম্ভাবনা। 🌾","en":"Plant rice seedlings at the right time and the right way. Care for the crop to raise the chance of a good yield. 🌾"}',
   interval '2 hours'),
  ('{"bn":"বোরো বীজতলা ঠান্ডা থেকে বাঁচান","en":"Protect boro seedbeds from the cold"}',
   '{"bn":"রাতে বীজতলা স্বচ্ছ পলিথিন দিয়ে ঢেকে দিন আর সকালে সরিয়ে দিন। চারা হলুদ হলে বিঘাপ্রতি ২ কেজি ইউরিয়া ছিটান।","en":"Cover seedbeds with clear polythene at night and remove it in the morning. If seedlings yellow, spread 2 kg urea per bigha."}',
   interval '1 day 2 hours'),
  ('{"bn":"আলুর নাবি ধসা রোগে সতর্ক থাকুন","en":"Watch for late blight on potatoes"}',
   '{"bn":"কুয়াশা আর ঠান্ডা আবহাওয়ায় আলুর পাতায় কালচে দাগ দেখা দিলে দ্রুত ম্যানকোজেব জাতীয় ছত্রাকনাশক স্প্রে করুন।","en":"In fog and cold weather, spray a mancozeb fungicide quickly if dark patches appear on potato leaves."}',
   interval '4 days'),
  ('{"bn":"সরিষা তোলার সঠিক সময়","en":"The right time to harvest mustard"}',
   '{"bn":"শুঁটির ৮০ ভাগ খড়ের রঙ হলে সকালে কাটুন, তাতে দানা কম ঝরে।","en":"Cut in the morning once 80% of the pods turn straw-coloured, so fewer seeds shatter."}',
   interval '9 days')
) AS v(title, description, age)
ON CONFLICT ("userId", "suggestionTitle") DO UPDATE SET "suggestionDescription" = EXCLUDED."suggestionDescription", "createdAt" = EXCLUDED."createdAt";
