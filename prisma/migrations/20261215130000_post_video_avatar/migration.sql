-- Optional profile picture per user. Post media columns (imageData/imageMime) now also hold MP4/WebM video.
ALTER TABLE "users" ADD COLUMN "avatarData" BYTEA, ADD COLUMN "avatarMime" VARCHAR(20),
  ADD CONSTRAINT "users_avatar_check" CHECK (
    ("avatarData" IS NULL AND "avatarMime" IS NULL)
    OR ("avatarData" IS NOT NULL AND "avatarMime" IN ('image/jpeg', 'image/png', 'image/webp') AND octet_length("avatarData") <= 2097152)
  );

-- Photos stay up to 2 MB; videos (MP4/WebM) up to 4 MB, under Vercel's 4.5 MB request limit.
ALTER TABLE "community_posts" DROP CONSTRAINT "community_posts_image_check",
  ADD CONSTRAINT "community_posts_image_check" CHECK (
    ("imageData" IS NULL AND "imageMime" IS NULL)
    OR ("imageData" IS NOT NULL AND "imageMime" IN ('image/jpeg', 'image/png', 'image/webp') AND octet_length("imageData") <= 2097152)
    OR ("imageData" IS NOT NULL AND "imageMime" IN ('video/mp4', 'video/webm') AND octet_length("imageData") <= 4194304)
  );

-- Author lookup gains "hasAvatar"; the return type changes, so the function is recreated.
DROP FUNCTION community_author_profiles(uuid[]);
CREATE FUNCTION community_author_profiles(author_ids uuid[])
  RETURNS TABLE (id text, "fullName" text, "isExpert" boolean, "hasAvatar" boolean)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id::text, u."fullName"::text,
         (u.role = 'OFFICER' AND u."officerVerifiedAt" IS NOT NULL AND u.status = 'ACTIVE'),
         u."avatarMime" IS NOT NULL
  FROM users u
  WHERE app_current_farmer_id() IS NOT NULL
    AND u.id = ANY(author_ids)
    AND u."disabledAt" IS NULL
$$;

-- Profile picture bytes, with the same visibility rules as the author lookup.
CREATE FUNCTION community_author_avatar(author_id uuid)
  RETURNS TABLE (mime text, data bytea)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u."avatarMime"::text, u."avatarData"
  FROM users u
  WHERE app_current_farmer_id() IS NOT NULL
    AND u.id = author_id
    AND u."disabledAt" IS NULL
    AND u."avatarMime" IS NOT NULL
$$;

REVOKE ALL ON FUNCTION community_author_profiles(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION community_author_profiles(uuid[]) TO app_runtime;
REVOKE ALL ON FUNCTION community_author_avatar(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION community_author_avatar(uuid) TO app_runtime;
