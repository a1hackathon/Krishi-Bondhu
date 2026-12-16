-- Posts and suggestions a farmer saved; only that farmer can see or change them.
CREATE TABLE "saved_items" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL,
  "postId" uuid,
  "suggestionTitle" varchar(160),
  "suggestionDescription" varchar(500),
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "saved_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "saved_items_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "saved_items_postId_fkey" FOREIGN KEY ("postId") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "saved_items_one_kind_check" CHECK (("postId" IS NULL) <> ("suggestionTitle" IS NULL))
);
CREATE UNIQUE INDEX "saved_items_userId_postId_key" ON "saved_items" ("userId", "postId");
CREATE UNIQUE INDEX "saved_items_userId_suggestionTitle_key" ON "saved_items" ("userId", "suggestionTitle");
CREATE INDEX "saved_items_userId_createdAt_idx" ON "saved_items" ("userId", "createdAt");

ALTER TABLE "saved_items" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "saved_items_select_own" ON "saved_items" FOR SELECT TO app_runtime
  USING ("userId" = app_current_farmer_id());
CREATE POLICY "saved_items_insert_own" ON "saved_items" FOR INSERT TO app_runtime
  WITH CHECK ("userId" = app_current_farmer_id());
CREATE POLICY "saved_items_delete_own" ON "saved_items" FOR DELETE TO app_runtime
  USING ("userId" = app_current_farmer_id());
GRANT SELECT, INSERT, DELETE ON "saved_items" TO app_runtime;
