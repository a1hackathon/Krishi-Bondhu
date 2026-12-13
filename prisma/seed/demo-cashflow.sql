-- Demo cashflow for Farmer Demo: costs and incomes spread over this week, this month, the past year and two years before,
-- so weekly, monthly and yearly views have data. All in Bangla. Dates are relative to the day it runs.
--
-- Idempotent (fixed ids, upserts). Finds the farmer through the seeded cost record d030 from
-- demo-accounts.sql, so run that seed first. No phone numbers or credentials here:
--   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/seed/demo-cashflow.sql
-- Ids: costs 00000000-0000-4000-8000-0000000c0001.., incomes 00000000-0000-4000-8000-0000000e0001..

CREATE TEMP TABLE demo_farmer AS
SELECT "userId" AS id FROM "cost_records" WHERE id = '00000000-0000-4000-8000-00000000d030';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM demo_farmer) THEN
    RAISE EXCEPTION 'Demo farmer not found: run prisma/seed/demo-accounts.sql first';
  END IF;
END $$;

INSERT INTO "cost_records" ("id", "userId", "title", "category", "amountTaka", "recordDate", "note")
SELECT ('00000000-0000-4000-8000-' || lpad(to_hex(x'c0000'::int + n), 12, '0'))::uuid, (SELECT id FROM demo_farmer),
       title, category, amount, current_date - days_ago, note
FROM (VALUES
  (1, 'শ্রমিকের মজুরি (ধান রোপণ)', 'শ্রমিক', 1500, 0, '৩ জন শ্রমিক, ১ দিন'),
  (2, 'পটাশ সার (এমওপি)', 'সার', 850, 1, NULL),
  (3, 'সেচ পাম্পের ডিজেল', 'সেচ', 700, 2, NULL),
  (4, 'কীটনাশক (মাজরা পোকা দমন)', 'কীটনাশক', 650, 4, 'উপজেলা কৃষি অফিসের পরামর্শে'),
  (5, 'বাজারে সবজি নেওয়ার ভ্যান ভাড়া', 'পরিবহন', 300, 5, NULL),
  (6, 'টিএসপি সার', 'সার', 1100, 8, NULL),
  (7, 'পাওয়ার টিলার ভাড়া', 'যন্ত্র ভাড়া', 2400, 10, 'উত্তরের জমি চাষ'),
  (8, 'আলুর বীজ (প্রত্যয়িত)', 'বীজ', 3200, 12, '২ মণ'),
  (9, 'শ্রমিকের মজুরি (আগাছা পরিষ্কার)', 'শ্রমিক', 1200, 15, NULL),
  (10, 'সেচের পানির বিল', 'সেচ', 900, 18, NULL),
  (11, 'ছত্রাকনাশক', 'কীটনাশক', 480, 21, NULL),
  (12, 'বীজতলার পলিথিন', 'অন্যান্য', 350, 25, NULL),
  (13, 'গোবর সার', 'সার', 600, 28, NULL),
  (14, 'আমন ধান কাটার শ্রমিক', 'শ্রমিক', 4500, 33, NULL),
  (15, 'ধান মাড়াই যন্ত্র ভাড়া', 'যন্ত্র ভাড়া', 1800, 41, NULL),
  (16, 'আমন ধানে ইউরিয়া সার', 'সার', 1300, 63, NULL),
  (17, 'সেচ পাম্পের ডিজেল', 'সেচ', 800, 71, NULL),
  (18, 'কীটনাশক (বাদামি গাছফড়িং)', 'কীটনাশক', 720, 79, NULL),
  (19, 'আমন ধানের চারা রোপণের শ্রমিক', 'শ্রমিক', 3600, 93, NULL),
  (20, 'জমি চাষের ট্রাক্টর ভাড়া', 'যন্ত্র ভাড়া', 2600, 101, NULL),
  (21, 'আমন ধানের বীজ (বিআর১১)', 'বীজ', 1400, 123, NULL),
  (22, 'বীজতলার সার', 'সার', 500, 131, NULL),
  (23, 'পাট কাটা ও জাগ দেওয়ার শ্রমিক', 'শ্রমিক', 3800, 153, NULL),
  (24, 'পাট বাজারে নেওয়ার নৌকা ভাড়া', 'পরিবহন', 900, 161, NULL),
  (25, 'বোরো ধান কাটার শ্রমিক', 'শ্রমিক', 5200, 183, NULL),
  (26, 'ধান মাড়াই যন্ত্র ভাড়া', 'যন্ত্র ভাড়া', 2000, 191, NULL),
  (27, 'ধান শুকানোর ত্রিপল', 'অন্যান্য', 650, 199, NULL),
  (28, 'বোরো ধানে ইউরিয়া সার', 'সার', 1500, 213, NULL),
  (29, 'সেচের পানির বিল', 'সেচ', 1600, 221, NULL),
  (30, 'পাটের বীজ', 'বীজ', 700, 243, NULL),
  (31, 'কীটনাশক (মাজরা পোকা)', 'কীটনাশক', 680, 251, NULL),
  (32, 'সেচ পাম্পের ডিজেল', 'সেচ', 950, 259, NULL),
  (33, 'বোরো ধানে টিএসপি ও পটাশ সার', 'সার', 1900, 273, NULL),
  (34, 'আগাছা পরিষ্কারের শ্রমিক', 'শ্রমিক', 1400, 281, NULL),
  (35, 'বোরো ধানের চারা রোপণের শ্রমিক', 'শ্রমিক', 4200, 303, NULL),
  (36, 'সেচ পাম্প মেরামত', 'যন্ত্র ভাড়া', 1250, 311, NULL),
  (37, 'শীতের সবজির বীজ', 'বীজ', 850, 333, NULL),
  (38, 'সবজি ক্ষেতে কীটনাশক', 'কীটনাশক', 420, 341, NULL),
  (39, 'জমি চাষের পাওয়ার টিলার ভাড়া', 'যন্ত্র ভাড়া', 2200, 349, NULL),
  (40, 'বোরো ধান কাটার শ্রমিক', 'শ্রমিক', 4800, 395, NULL),
  (41, 'বোরো ধানে ইউরিয়া সার', 'সার', 1400, 450, NULL),
  (42, 'আমন ধানের চারা রোপণের শ্রমিক', 'শ্রমিক', 3400, 520, NULL),
  (43, 'সেচ পাম্প কেনা (কিস্তি)', 'সেচ', 8000, 600, NULL),
  (44, 'বোরো ধানের বীজ', 'বীজ', 1600, 700, NULL),
  (45, 'আমন ধান কাটার শ্রমিক', 'শ্রমিক', 4200, 760, NULL)
) AS v(n, title, category, amount, days_ago, note)
ON CONFLICT ("id") DO UPDATE SET
  "title" = EXCLUDED."title", "category" = EXCLUDED."category", "amountTaka" = EXCLUDED."amountTaka",
  "recordDate" = EXCLUDED."recordDate", "note" = EXCLUDED."note";

INSERT INTO "income_records" ("id", "userId", "title", "amountTaka", "recordDate", "note")
SELECT ('00000000-0000-4000-8000-' || lpad(to_hex(x'e0000'::int + n), 12, '0'))::uuid, (SELECT id FROM demo_farmer),
       title, amount, current_date - days_ago, note
FROM (VALUES
  (1, 'বাজারে লাউ ও শিম বিক্রি', 2600, 1, NULL),
  (2, 'ডিম বিক্রি', 900, 3, '৬০টি দেশি মুরগির ডিম'),
  (3, 'আলু বিক্রি (আগের মৌসুমের মজুদ)', 5400, 6, NULL),
  (4, 'সবজি বিক্রি (টমেটো)', 3800, 9, NULL),
  (5, 'খড় বিক্রি', 2200, 14, NULL),
  (6, 'দুধ বিক্রি (মাসিক)', 6500, 20, 'স্থানীয় দুধ সংগ্রহ কেন্দ্রে'),
  (7, 'বেগুন বিক্রি', 2900, 26, NULL),
  (8, 'আমন ধান বিক্রি (সদর বাজার)', 32000, 36, NULL),
  (9, 'খড় বিক্রি', 3000, 46, NULL),
  (10, 'দুধ বিক্রি (মাসিক)', 6200, 66, NULL),
  (11, 'দুধ বিক্রি (মাসিক)', 6000, 96, NULL),
  (12, 'মাছ বিক্রি (পুকুর)', 8500, 106, NULL),
  (13, 'দুধ বিক্রি (মাসিক)', 5800, 126, NULL),
  (14, 'পাট বিক্রি', 18500, 156, NULL),
  (15, 'পাটকাঠি বিক্রি', 2400, 166, NULL),
  (16, 'বোরো ধান বিক্রি', 41000, 186, NULL),
  (17, 'দুধ বিক্রি (মাসিক)', 6100, 196, NULL),
  (18, 'আম বিক্রি', 7200, 216, NULL),
  (19, 'দুধ বিক্রি (মাসিক)', 5900, 246, NULL),
  (20, 'সবজি বিক্রি (কুমড়া)', 3100, 256, NULL),
  (21, 'দুধ বিক্রি (মাসিক)', 6300, 276, NULL),
  (22, 'আলু বিক্রি', 24000, 306, NULL),
  (23, 'দুধ বিক্রি (মাসিক)', 6400, 316, NULL),
  (24, 'শীতের সবজি বিক্রি', 9800, 336, NULL),
  (25, 'বোরো ধান বিক্রি', 38000, 410, NULL),
  (26, 'পাট বিক্রি', 16500, 500, NULL),
  (27, 'আমন ধান বিক্রি', 29000, 640, NULL),
  (28, 'আলু বিক্রি', 21000, 730, NULL)
) AS v(n, title, amount, days_ago, note)
ON CONFLICT ("id") DO UPDATE SET
  "title" = EXCLUDED."title", "amountTaka" = EXCLUDED."amountTaka",
  "recordDate" = EXCLUDED."recordDate", "note" = EXCLUDED."note";

DROP TABLE demo_farmer;
