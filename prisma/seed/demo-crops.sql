-- Demo crop plans for Farmer Demo, so the Home crop tracker deck has a full set of crops at different stages.
-- Winter (Rabi) crops in Bangla; dates are relative to the day it runs, so every run gives a fresh mix:
-- one flowering today, one ripe in two days, one harvested last week, others mid-stage, and one finished long ago
-- (not on the deck). Rerunning resets the automatic stage-task markers too.
--
-- Idempotent (fixed ids, upserts). Finds the farmer through the seeded cost record d030 from
-- demo-accounts.sql, so run that seed first. No phone numbers or credentials here:
--   psql "$OWNER_DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/seed/demo-crops.sql
-- Ids: 00000000-0000-4000-8000-0000000f0001..

CREATE TEMP TABLE demo_farmer AS
SELECT "userId" AS id FROM "cost_records" WHERE id = '00000000-0000-4000-8000-00000000d030';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM demo_farmer) THEN
    RAISE EXCEPTION 'Demo farmer not found: run prisma/seed/demo-accounts.sql first';
  END IF;
END $$;

-- The two plans from demo-accounts.sql, in Bangla like the rest of the demo.
UPDATE "crop_plans" SET "cropName" = 'বোরো ধান', "notifiedMilestone" = NULL WHERE id = '00000000-0000-4000-8000-00000000d010';
UPDATE "crop_plans" SET "cropName" = 'আলু (দক্ষিণের জমি)', "notifiedMilestone" = NULL WHERE id = '00000000-0000-4000-8000-00000000d011';

INSERT INTO "crop_plans" ("id", "userId", "cropName", "startDate", "totalDays", "notifiedMilestone")
SELECT ('00000000-0000-4000-8000-' || lpad(to_hex(x'f0000'::int + n), 12, '0'))::uuid, (SELECT id FROM demo_farmer),
       crop, current_date - days_ago, total, NULL
FROM (VALUES
  (1, 'আমন ধান', 118, 120),   -- fully ripe in 2 days
  (2, 'টমেটো', 60, 120),      -- flowering starts today
  (3, 'সরিষা', 40, 85),       -- flowering in 3 days
  (4, 'আলু', 25, 90),         -- growing stage started 2 days ago
  (5, 'পেঁয়াজ', 94, 90),       -- harvested 4 days ago
  (6, 'গম', 5, 110),          -- sown 5 days ago
  (7, 'ফুলকপি', 50, 75),       -- harvest time in 7 days
  (8, 'মসুর ডাল', 12, 100),    -- growing stage in 13 days
  (9, 'পাট', 160, 120)        -- harvested long ago: not on the deck
) AS v(n, crop, days_ago, total)
ON CONFLICT ("id") DO UPDATE SET
  "cropName" = EXCLUDED."cropName", "startDate" = EXCLUDED."startDate",
  "totalDays" = EXCLUDED."totalDays", "notifiedMilestone" = NULL;

DROP TABLE demo_farmer;
