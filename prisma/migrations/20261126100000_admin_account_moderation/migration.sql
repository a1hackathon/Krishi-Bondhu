-- Admin moderation for M8 stage 2: warnings and account bans with an append-only audit trail.
-- Every change goes through a SECURITY DEFINER function that re-checks app_current_admin_id().
-- The audit table has RLS enabled and no policies or grants for app_runtime, so the runtime
-- role can only reach it through these functions. Admins and admin accounts cannot be targeted.

CREATE TABLE "account_moderation_actions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actorId" UUID NOT NULL,
    "targetId" UUID NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

    CONSTRAINT "account_moderation_actions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "account_moderation_actions_kind_check" CHECK ("kind" IN ('WARNING', 'BAN', 'UNBAN')),
    CONSTRAINT "account_moderation_actions_reason_check" CHECK (char_length(btrim("reason")) > 0)
);

CREATE INDEX "account_moderation_actions_targetId_createdAt_idx" ON "account_moderation_actions"("targetId", "createdAt");

ALTER TABLE "account_moderation_actions" ADD CONSTRAINT "account_moderation_actions_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "account_moderation_actions" ADD CONSTRAINT "account_moderation_actions_targetId_fkey"
    FOREIGN KEY ("targetId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "account_moderation_actions" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "account_moderation_actions" FROM PUBLIC;
REVOKE ALL ON "account_moderation_actions" FROM app_runtime;

-- Records a warning. Returns false when the caller is not an active Admin, the note is blank or
-- longer than 300 characters, or the target is not a farmer or officer (including the caller).
CREATE OR REPLACE FUNCTION admin_warn_account(target_id uuid, note text) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_admin_id();
  clean text := btrim(note);
BEGIN
  IF caller IS NULL OR clean IS NULL OR clean = '' OR char_length(clean) > 300 THEN
    RETURN false;
  END IF;
  IF target_id = caller THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM users u WHERE u.id = target_id AND u.role IN ('FARMER', 'OFFICER')) THEN
    RETURN false;
  END IF;

  INSERT INTO account_moderation_actions ("actorId", "targetId", "kind", "reason")
  VALUES (caller, target_id, 'WARNING', clean);
  RETURN true;
END
$$;

-- Bans (banned = true) or restores (banned = false) a farmer or officer. A ban sets disabledAt,
-- which getCurrentUser and sign-in already refuse, and deletes the account's sessions. Returns
-- false when nothing changed (for example, banning an account that is already banned).
CREATE OR REPLACE FUNCTION admin_set_account_banned(target_id uuid, banned boolean, note text) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_admin_id();
  clean text := btrim(note);
  affected integer;
BEGIN
  IF caller IS NULL OR banned IS NULL OR clean IS NULL OR clean = '' OR char_length(clean) > 300 THEN
    RETURN false;
  END IF;
  IF target_id = caller THEN
    RETURN false;
  END IF;

  IF banned THEN
    UPDATE users SET "disabledAt" = now(), "updatedAt" = now()
    WHERE id = target_id AND role IN ('FARMER', 'OFFICER') AND "disabledAt" IS NULL;
  ELSE
    UPDATE users SET "disabledAt" = NULL, "updatedAt" = now()
    WHERE id = target_id AND role IN ('FARMER', 'OFFICER') AND "disabledAt" IS NOT NULL;
  END IF;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected = 0 THEN
    RETURN false;
  END IF;

  IF banned THEN
    DELETE FROM auth_sessions WHERE "userId" = target_id;
  END IF;

  INSERT INTO account_moderation_actions ("actorId", "targetId", "kind", "reason")
  VALUES (caller, target_id, CASE WHEN banned THEN 'BAN' ELSE 'UNBAN' END, clean);
  RETURN true;
END
$$;

-- The account list now reports whether an account is banned and how many warnings it has.
-- The return type changed, so the stage 1 function is dropped and recreated with the same guard.
DROP FUNCTION IF EXISTS admin_list_users(text, integer, integer, integer, integer);

CREATE FUNCTION admin_list_users(
  role_filter text,
  district_filter integer,
  upazila_filter integer,
  page_size integer,
  page_offset integer
)
  RETURNS TABLE (
    id text,
    "fullName" text,
    "phoneNumber" text,
    role text,
    status text,
    verified boolean,
    banned boolean,
    "warningCount" bigint,
    "upazilaName" text,
    "districtName" text,
    "createdAt" timestamptz,
    total_count bigint
  )
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH matched AS (
    SELECT u.*, up.name AS up_name, d.name AS d_name
    FROM users u
    LEFT JOIN upazilas up ON up.id = u."upazilaId"
    LEFT JOIN districts d ON d.id = up.district_id
    WHERE app_current_admin_id() IS NOT NULL
      AND u.role::text = role_filter
      AND role_filter IN ('FARMER', 'OFFICER')
      AND (district_filter IS NULL OR d.id = district_filter)
      AND (upazila_filter IS NULL OR up.id = upazila_filter)
  )
  SELECT m.id::text, m."fullName"::text, m."phoneNumber"::text, m.role::text, m.status::text,
         (m."officerVerifiedAt" IS NOT NULL),
         (m."disabledAt" IS NOT NULL),
         (SELECT count(*) FROM account_moderation_actions a
            WHERE a."targetId" = m.id AND a.kind = 'WARNING'),
         m.up_name::text, m.d_name::text, m."createdAt",
         count(*) OVER ()
  FROM matched m
  ORDER BY m."createdAt" DESC, m.id
  LIMIT greatest(1, least(page_size, 50))
  OFFSET greatest(0, page_offset)
$$;

REVOKE ALL ON FUNCTION admin_warn_account(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_set_account_banned(uuid, boolean, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_list_users(text, integer, integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_warn_account(uuid, text) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_set_account_banned(uuid, boolean, text) TO app_runtime;
GRANT EXECUTE ON FUNCTION admin_list_users(text, integer, integer, integer, integer) TO app_runtime;
