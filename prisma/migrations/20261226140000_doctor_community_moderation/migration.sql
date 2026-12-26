-- Krishi Doctors in Community, post edit and delete, admin post delete, admin phone search, photos in Krishi Doctor chats.

-- 1. A community member: an active Farmer, or an active, verified Krishi Doctor.
CREATE OR REPLACE FUNCTION app_current_member_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id FROM users u
  WHERE u.id::text = NULLIF(current_setting('app.user_id', true), '')
    AND (u.role = 'FARMER' OR (u.role = 'OFFICER' AND u."officerVerifiedAt" IS NOT NULL))
    AND u.status = 'ACTIVE'
    AND u."disabledAt" IS NULL
$$;
GRANT EXECUTE ON FUNCTION app_current_member_id() TO app_runtime;

CREATE OR REPLACE FUNCTION is_active_member(user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM users
    WHERE id = user_id AND status = 'ACTIVE' AND "disabledAt" IS NULL
      AND (role = 'FARMER' OR (role = 'OFFICER' AND "officerVerifiedAt" IS NOT NULL))
  )
$$;
GRANT EXECUTE ON FUNCTION is_active_member(uuid) TO app_runtime;

-- Community policies and functions accept members instead of Farmers only. Farm records keep app_current_farmer_id().
DO $$
DECLARE
  p record;
  f text;
  def text;
BEGIN
  FOR p IN
    SELECT tablename, policyname, qual, with_check FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('community_comments', 'community_group_members', 'community_groups', 'community_post_likes',
                        'community_post_media', 'community_posts', 'community_reports', 'direct_messages',
                        'friend_suggestion_dismissals', 'friendships', 'notifications', 'saved_items')
      AND (coalesce(qual, '') || coalesce(with_check, '')) ~ '(app_current_farmer_id|is_active_farmer)'
  LOOP
    EXECUTE format('ALTER POLICY %I ON %I%s%s', p.policyname, p.tablename,
      CASE WHEN p.qual IS NULL THEN '' ELSE ' USING (' || replace(replace(p.qual, 'app_current_farmer_id()', 'app_current_member_id()'), 'is_active_farmer(', 'is_active_member(') || ')' END,
      CASE WHEN p.with_check IS NULL THEN '' ELSE ' WITH CHECK (' || replace(replace(p.with_check, 'app_current_farmer_id()', 'app_current_member_id()'), 'is_active_farmer(', 'is_active_member(') || ')' END);
  END LOOP;

  FOREACH f IN ARRAY ARRAY['community_author_profiles', 'community_author_avatar', 'community_author_contact', 'community_friend_suggestions'] LOOP
    def := pg_get_functiondef(f::regproc);
    def := replace(def, 'app_current_farmer_id()', 'app_current_member_id()');
    def := replace(def, 'u.role = ''FARMER''', 'u.role IN (''FARMER'', ''OFFICER'')');
    EXECUTE def;
  END LOOP;
END
$$;

-- 2. Authors edit the text of their own posts and delete them.
ALTER TABLE community_posts ADD COLUMN "editedAt" timestamptz(6);
GRANT UPDATE ("body", "editedAt") ON community_posts TO app_runtime;
GRANT DELETE ON community_posts TO app_runtime;
CREATE POLICY "community_posts_update_own" ON community_posts FOR UPDATE TO app_runtime
  USING ("authorId" = app_current_member_id()) WITH CHECK ("authorId" = app_current_member_id());
CREATE POLICY "community_posts_delete_own" ON community_posts FOR DELETE TO app_runtime
  USING ("authorId" = app_current_member_id());

-- 3. Admins delete a reported post. The moderation log keeps its row after the post is gone.
ALTER TABLE community_report_actions ALTER COLUMN "postId" DROP NOT NULL;
ALTER TABLE community_report_actions DROP CONSTRAINT "community_report_actions_postId_fkey";
ALTER TABLE community_report_actions ADD CONSTRAINT "community_report_actions_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES community_posts(id) ON UPDATE CASCADE ON DELETE SET NULL;

ALTER TABLE community_report_actions DROP CONSTRAINT "community_report_actions_kind_check";
ALTER TABLE community_report_actions ADD CONSTRAINT "community_report_actions_kind_check" CHECK (kind IN ('RESOLVE', 'DELETE'));

CREATE OR REPLACE FUNCTION admin_delete_post(p_post_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := app_current_admin_id();
  open_count integer;
BEGIN
  IF caller IS NULL OR NOT EXISTS (SELECT 1 FROM community_posts WHERE id = p_post_id) THEN
    RETURN false;
  END IF;
  SELECT count(*) INTO open_count FROM community_reports WHERE "postId" = p_post_id AND status = 'OPEN';
  INSERT INTO community_report_actions ("postId", "actorId", kind, "reportCount")
  VALUES (p_post_id, caller, 'DELETE', open_count);
  DELETE FROM community_posts WHERE id = p_post_id;
  RETURN true;
END
$$;
GRANT EXECUTE ON FUNCTION admin_delete_post(uuid) TO app_runtime;

-- 4. Admins find a Farmer or Krishi Doctor by phone number (any part of it).
CREATE OR REPLACE FUNCTION admin_search_users(phone_query text)
RETURNS TABLE(id text, "fullName" text, "phoneNumber" text, role text, status text, verified boolean, banned boolean,
              "warningCount" bigint, "upazilaName" text, "districtName" text, "createdAt" timestamptz, total_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH matched AS (
    SELECT u.*, up.name AS up_name, d.name AS d_name
    FROM users u
    LEFT JOIN upazilas up ON up.id = u."upazilaId"
    LEFT JOIN districts d ON d.id = up.district_id
    WHERE app_current_admin_id() IS NOT NULL
      AND u.role IN ('FARMER', 'OFFICER')
      AND length(regexp_replace(phone_query, '\D', '', 'g')) >= 3
      AND u."phoneNumber" LIKE '%' || regexp_replace(phone_query, '\D', '', 'g') || '%'
  )
  SELECT m.id::text, m."fullName"::text, m."phoneNumber"::text, m.role::text, m.status::text,
         (m."officerVerifiedAt" IS NOT NULL),
         (m."disabledAt" IS NOT NULL),
         (SELECT count(*) FROM account_moderation_actions a WHERE a."targetId" = m.id AND a.kind = 'WARNING'),
         m.up_name::text, m.d_name::text, m."createdAt",
         count(*) OVER ()
  FROM matched m
  ORDER BY m."createdAt" DESC, m.id
  LIMIT 50
$$;
GRANT EXECUTE ON FUNCTION admin_search_users(text) TO app_runtime;

-- 5. A photo in a Krishi Doctor chat message; the text may then be empty.
ALTER TABLE expert_messages ADD COLUMN "imageMime" varchar(20);
ALTER TABLE expert_messages ADD COLUMN "imageData" bytea;
ALTER TABLE expert_messages DROP CONSTRAINT expert_messages_body_check;
ALTER TABLE expert_messages ADD CONSTRAINT expert_messages_body_check CHECK (
  char_length(body) <= 500 AND (char_length(body) >= 1 OR "imageData" IS NOT NULL)
);
ALTER TABLE expert_messages ADD CONSTRAINT expert_messages_image_check CHECK (
  ("imageData" IS NULL AND "imageMime" IS NULL)
  OR ("imageMime" IN ('image/jpeg', 'image/png', 'image/webp') AND octet_length("imageData") <= 2097152)
);

-- 6. Community search: members whose name contains the words (at most 20).
CREATE OR REPLACE FUNCTION community_search_people(name_query text)
RETURNS TABLE(id text, "fullName" text, "isExpert" boolean, "hasAvatar" boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id::text, u."fullName"::text,
         (u.role = 'OFFICER' AND u."officerVerifiedAt" IS NOT NULL),
         u."avatarMime" IS NOT NULL
  FROM users u
  WHERE app_current_member_id() IS NOT NULL
    AND char_length(btrim(name_query)) >= 2
    AND u."fullName" ILIKE '%' || replace(replace(replace(btrim(name_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    AND u.status = 'ACTIVE' AND u."disabledAt" IS NULL
    AND (u.role = 'FARMER' OR (u.role = 'OFFICER' AND u."officerVerifiedAt" IS NOT NULL))
  ORDER BY u."fullName"
  LIMIT 20
$$;
GRANT EXECUTE ON FUNCTION community_search_people(text) TO app_runtime;
