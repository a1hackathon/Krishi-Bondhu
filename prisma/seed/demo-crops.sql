-- Demo land and crop plans for Farmer Demo, so the Home crop deck and the Crop tracker have a full set of crops
-- at different stages, each with its kind (variety) and planting place (plot).
-- Winter (Rabi) crops in Bangla; dates are relative to the day it runs, so every run gives a fresh mix:
-- one flowering today, one ripe in two days, one harvested last week, others mid-stage, and one finished long ago
-- (not on the deck). Rerunning resets the automatic stage-task markers too.
--
-- Idempotent (fixed ids, upserts). Finds the farmer through the seeded cost record d030 from
-- demo-accounts.sql, so run that seed first. No phone numbers or credentials here:
--   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/seed/demo-crops.sql
-- Ids: crops 00000000-0000-4000-8000-0000000f0001.., plots ..0000000f0101..

CREATE TEMP TABLE demo_farmer AS
SELECT "userId" AS id FROM "cost_records" WHERE id = '00000000-0000-4000-8000-00000000d030';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM demo_farmer) THEN
    RAISE EXCEPTION 'Demo farmer not found: run prisma/seed/demo-accounts.sql first';
  END IF;
END $$;

-- Land in Bangla: the two plots from demo-accounts.sql renamed, plus three more.
UPDATE "cultivated_plots" SET "label" = 'উত্তরের জমি' WHERE id = '00000000-0000-4000-8000-00000000d001';
UPDATE "cultivated_plots" SET "label" = 'নদীর পাড়ের জমি' WHERE id = '00000000-0000-4000-8000-00000000d002';
INSERT INTO "cultivated_plots" ("id", "userId", "label", "amount", "unit")
SELECT id::uuid, (SELECT id FROM demo_farmer), label, amount, 'decimal'
FROM (VALUES
  ('00000000-0000-4000-8000-0000000f0101', 'পুকুর পাড়ের জমি', 40),
  ('00000000-0000-4000-8000-0000000f0102', 'বাড়ির পাশের জমি', 25),
  ('00000000-0000-4000-8000-0000000f0103', 'দক্ষিণের জমি', 60)
) AS v(id, label, amount)
ON CONFLICT ("id") DO UPDATE SET "label" = EXCLUDED."label", "amount" = EXCLUDED."amount", "unit" = EXCLUDED."unit";

-- The two plans from demo-accounts.sql, in Bangla like the rest of the demo, with kind and place.
UPDATE "crop_plans" SET "cropName" = 'বোরো ধান', "variety" = 'ব্রি ধান২৮', "plotId" = '00000000-0000-4000-8000-0000000f0101', "notifiedMilestone" = NULL
WHERE id = '00000000-0000-4000-8000-00000000d010';
UPDATE "crop_plans" SET "cropName" = 'আলু (দক্ষিণের জমি)', "variety" = 'কার্ডিনাল', "plotId" = '00000000-0000-4000-8000-0000000f0103', "notifiedMilestone" = NULL
WHERE id = '00000000-0000-4000-8000-00000000d011';

-- p: plot id suffix (d001, d002 from demo-accounts.sql; f0101..f0103 above).
-- 10 and 11 are past Aman seasons on the same north plot, so Krishi AI can point out rice after rice.
INSERT INTO "crop_plans" ("id", "userId", "cropName", "variety", "plotId", "startDate", "totalDays", "notifiedMilestone")
SELECT ('00000000-0000-4000-8000-' || lpad(to_hex(x'f0000'::int + n), 12, '0'))::uuid, (SELECT id FROM demo_farmer),
       crop, variety, ('00000000-0000-4000-8000-' || lpad(p, 12, '0'))::uuid, current_date - days_ago, total, NULL
FROM (VALUES
  (1, 'আমন ধান', 'ব্রি ধান৪৯', '00000000d001', 118, 120),        -- fully ripe in 2 days
  (2, 'টমেটো', 'বারি টমেটো-১৪', '0000000f0102', 60, 120),        -- flowering starts today
  (3, 'সরিষা', 'বারি সরিষা-১৪', '00000000d002', 40, 85),         -- flowering in 3 days
  (4, 'আলু', 'ডায়মন্ড', '0000000f0103', 25, 90),                -- growing stage started 2 days ago
  (5, 'পেঁয়াজ', 'তাহেরপুরী', '0000000f0102', 94, 90),            -- harvested 4 days ago
  (6, 'গম', 'বারি গম-৩৩', '0000000f0101', 5, 110),              -- sown 5 days ago
  (7, 'ফুলকপি', 'স্নোবল', '0000000f0102', 50, 75),              -- harvest time in 7 days
  (8, 'মসুর ডাল', 'বারি মসুর-৮', '00000000d002', 12, 100),      -- growing stage in 13 days
  (9, 'পাট', 'তোষা পাট ও-৯৮৯৭', '00000000d002', 160, 120),       -- harvested long ago: not on the deck
  (10, 'আমন ধান', 'ব্রি ধান৪৯', '00000000d001', 485, 120),       -- last year's Aman, same plot
  (11, 'আমন ধান', 'ব্রি ধান৪৯', '00000000d001', 850, 120)        -- the year before, same plot
) AS v(n, crop, variety, p, days_ago, total)
ON CONFLICT ("id") DO UPDATE SET
  "cropName" = EXCLUDED."cropName", "variety" = EXCLUDED."variety", "plotId" = EXCLUDED."plotId",
  "startDate" = EXCLUDED."startDate", "totalDays" = EXCLUDED."totalDays", "notifiedMilestone" = NULL;

DROP TABLE demo_farmer;
