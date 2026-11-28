-- Official document attached by an Officer at signup (PDF or image, stored as bytes like community images).
-- Written only by the signup transaction for the account it creates; readable only by its owner.
-- Admin review is not granted here: app_runtime cannot execute app_current_admin_id(), so a
-- policy that calls it fails for every caller. Admin reads need a SECURITY DEFINER function later.

CREATE TABLE "officer_documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" UUID NOT NULL,
    "fileName" VARCHAR(120) NOT NULL,
    "mimeType" VARCHAR(30) NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

    CONSTRAINT "officer_documents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "officer_documents_userId_key" ON "officer_documents"("userId");

ALTER TABLE "officer_documents" ADD CONSTRAINT "officer_documents_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "officer_documents" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "officer_documents_signup_insert" ON "officer_documents" FOR INSERT TO app_runtime
  WITH CHECK (
    current_setting('app.auth_action', true) = 'signup'
    AND "userId"::text = current_setting('app.user_id', true)
  );

CREATE POLICY "officer_documents_select_owner_or_admin" ON "officer_documents" FOR SELECT TO app_runtime
  USING ("userId"::text = current_setting('app.user_id', true));

GRANT SELECT, INSERT ON "officer_documents" TO app_runtime;

-- Admin review: returns one Officer's document only to an active Admin. The check runs in the
-- database, so app_runtime needs EXECUTE only and no direct SELECT on the table is widened.
CREATE OR REPLACE FUNCTION admin_officer_document(target_id uuid)
  RETURNS TABLE ("fileName" text, "mimeType" text, data bytea, "createdAt" timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT d."fileName"::text, d."mimeType"::text, d.data, d."createdAt"
  FROM officer_documents d
  JOIN users u ON u.id = d."userId"
  WHERE app_current_admin_id() IS NOT NULL
    AND d."userId" = target_id
    AND u.role = 'OFFICER'
$$;

REVOKE ALL ON FUNCTION admin_officer_document(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_officer_document(uuid) TO app_runtime;
