-- AI Suggestions and Krishi AI Assistant (M5).
-- Every row belongs to one farmer and is scoped by app_current_farmer_id().

CREATE TYPE "SuggestionCadence" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY');

CREATE TABLE "ai_suggestions" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL,
  "cadence" "SuggestionCadence" NOT NULL,
  "title" varchar(160) NOT NULL,
  "description" varchar(500),
  "isActionable" boolean NOT NULL DEFAULT false,
  "suggestedTaskTitle" varchar(120),
  "suggestedTaskDueDays" integer,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  "expiresAt" timestamptz(6) NOT NULL,
  CONSTRAINT "ai_suggestions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_suggestions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE INDEX "ai_suggestions_userId_expiresAt_idx" ON "ai_suggestions" ("userId", "expiresAt");
CREATE INDEX "ai_suggestions_userId_cadence_idx" ON "ai_suggestions" ("userId", "cadence");

CREATE TABLE "ai_conversations" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL,
  "title" varchar(120) NOT NULL,
  "context" text NOT NULL DEFAULT '',
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(6) NOT NULL DEFAULT now(),
  "expiresAt" timestamptz(6) NOT NULL,
  CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_conversations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE INDEX "ai_conversations_userId_updatedAt_idx" ON "ai_conversations" ("userId", "updatedAt");
CREATE INDEX "ai_conversations_userId_expiresAt_idx" ON "ai_conversations" ("userId", "expiresAt");

CREATE TABLE "ai_messages" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "conversationId" uuid NOT NULL,
  "userId" uuid NOT NULL,
  "role" varchar(10) NOT NULL,
  "content" text NOT NULL,
  "options" jsonb,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "ai_conversations"("id") ON DELETE CASCADE,
  CONSTRAINT "ai_messages_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "ai_messages_role_check" CHECK ("role" IN ('user', 'assistant'))
);
CREATE INDEX "ai_messages_conversationId_createdAt_idx" ON "ai_messages" ("conversationId", "createdAt");
CREATE INDEX "ai_messages_userId_idx" ON "ai_messages" ("userId");

ALTER TABLE "ai_suggestions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_messages" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ai_suggestions_select_own" ON "ai_suggestions" FOR SELECT TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "ai_suggestions_insert_own" ON "ai_suggestions" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "ai_suggestions_delete_own" ON "ai_suggestions" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());

CREATE POLICY "ai_conversations_select_own" ON "ai_conversations" FOR SELECT TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "ai_conversations_insert_own" ON "ai_conversations" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "ai_conversations_update_own" ON "ai_conversations" FOR UPDATE TO app_runtime
  USING ("userId" = app_current_farmer_id()) WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "ai_conversations_delete_own" ON "ai_conversations" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());

CREATE POLICY "ai_messages_select_own" ON "ai_messages" FOR SELECT TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "ai_messages_insert_own" ON "ai_messages" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "ai_messages_delete_own" ON "ai_messages" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());

GRANT SELECT, INSERT, DELETE ON "ai_suggestions" TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON "ai_conversations" TO app_runtime;
GRANT SELECT, INSERT, DELETE ON "ai_messages" TO app_runtime;
