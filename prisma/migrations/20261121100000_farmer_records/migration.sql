-- Farmer Home records (M4). Every row belongs to one farmer. Row-level security
-- lets app_runtime see and write only rows owned by the caller, and only while the
-- caller is an active farmer. Runtime grants are column-limited: task completion is
-- the only update; other records are create and read.

CREATE OR REPLACE FUNCTION app_current_farmer_id() RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id FROM users u
  WHERE u.id::text = NULLIF(current_setting('app.user_id', true), '')
    AND u.role = 'FARMER'
    AND u.status = 'ACTIVE'
    AND u."disabledAt" IS NULL
$$;

REVOKE ALL ON FUNCTION app_current_farmer_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_current_farmer_id() TO app_runtime;

CREATE TABLE "farm_tasks" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL,
  "title" varchar(120) NOT NULL,
  "dueDate" date,
  "isCompleted" boolean NOT NULL DEFAULT false,
  "completedAt" timestamptz(6),
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "farm_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "farm_tasks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "farm_tasks_title_check" CHECK (char_length("title") BETWEEN 3 AND 120)
);
CREATE INDEX "farm_tasks_userId_createdAt_idx" ON "farm_tasks" ("userId", "createdAt");

CREATE TABLE "cost_records" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL,
  "title" varchar(120) NOT NULL,
  "category" varchar(60) NOT NULL,
  "amountTaka" integer NOT NULL,
  "recordDate" date NOT NULL,
  "note" varchar(300),
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "cost_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cost_records_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "cost_records_amount_check" CHECK ("amountTaka" BETWEEN 1 AND 100000000)
);
CREATE INDEX "cost_records_userId_recordDate_idx" ON "cost_records" ("userId", "recordDate");

CREATE TABLE "income_records" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL,
  "title" varchar(120) NOT NULL,
  "amountTaka" integer NOT NULL,
  "recordDate" date NOT NULL,
  "note" varchar(300),
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "income_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "income_records_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "income_records_amount_check" CHECK ("amountTaka" BETWEEN 1 AND 100000000)
);
CREATE INDEX "income_records_userId_recordDate_idx" ON "income_records" ("userId", "recordDate");

CREATE TABLE "cultivated_plots" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL,
  "label" varchar(120) NOT NULL,
  "amount" numeric(10,2) NOT NULL,
  "unit" varchar(8) NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "cultivated_plots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cultivated_plots_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "cultivated_plots_amount_check" CHECK ("amount" > 0 AND "amount" <= 100000),
  CONSTRAINT "cultivated_plots_unit_check" CHECK ("unit" IN ('decimal', 'acre'))
);
CREATE INDEX "cultivated_plots_userId_idx" ON "cultivated_plots" ("userId");

CREATE TABLE "crop_plans" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL,
  "cropName" varchar(80) NOT NULL,
  "startDate" date NOT NULL,
  "totalDays" integer NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "crop_plans_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "crop_plans_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "crop_plans_totalDays_check" CHECK ("totalDays" BETWEEN 1 AND 365)
);
CREATE INDEX "crop_plans_userId_startDate_idx" ON "crop_plans" ("userId", "startDate");

ALTER TABLE "farm_tasks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cost_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "income_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cultivated_plots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "crop_plans" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "farm_tasks_select_own" ON "farm_tasks" FOR SELECT TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "farm_tasks_insert_own" ON "farm_tasks" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "farm_tasks_update_own" ON "farm_tasks" FOR UPDATE TO app_runtime
  USING ("userId" = app_current_farmer_id()) WITH CHECK ("userId" = app_current_farmer_id());

CREATE POLICY "cost_records_select_own" ON "cost_records" FOR SELECT TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "cost_records_insert_own" ON "cost_records" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());

CREATE POLICY "income_records_select_own" ON "income_records" FOR SELECT TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "income_records_insert_own" ON "income_records" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());

CREATE POLICY "cultivated_plots_select_own" ON "cultivated_plots" FOR SELECT TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "cultivated_plots_insert_own" ON "cultivated_plots" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());

CREATE POLICY "crop_plans_select_own" ON "crop_plans" FOR SELECT TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "crop_plans_insert_own" ON "crop_plans" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());

GRANT SELECT, INSERT ON "farm_tasks" TO app_runtime;
GRANT UPDATE ("isCompleted", "completedAt", "updatedAt") ON "farm_tasks" TO app_runtime;
GRANT SELECT, INSERT ON "cost_records" TO app_runtime;
GRANT SELECT, INSERT ON "income_records" TO app_runtime;
GRANT SELECT, INSERT ON "cultivated_plots" TO app_runtime;
GRANT SELECT, INSERT ON "crop_plans" TO app_runtime;
