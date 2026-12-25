-- Group cover photos are static files under /community/groups/.
ALTER TABLE "community_groups" ADD COLUMN "coverPath" varchar(100)
  CONSTRAINT "community_groups_cover_check" CHECK ("coverPath" ~ '^/community/groups/[a-z0-9-]+\.(webp|jpg)$');

-- A post's second and later photos or videos; the first stays in community_posts."imageData".
CREATE TABLE "community_post_media" (
  "postId" uuid NOT NULL,
  "position" smallint NOT NULL,
  "mime" varchar(20) NOT NULL,
  "data" bytea NOT NULL,
  CONSTRAINT "community_post_media_pkey" PRIMARY KEY ("postId", "position"),
  CONSTRAINT "community_post_media_postId_fkey" FOREIGN KEY ("postId") REFERENCES "community_posts"("id") ON DELETE CASCADE,
  CONSTRAINT "community_post_media_position_check" CHECK ("position" BETWEEN 1 AND 9),
  CONSTRAINT "community_post_media_data_check" CHECK (
    ("mime" IN ('image/jpeg', 'image/png', 'image/webp') AND octet_length("data") <= 2097152)
    OR ("mime" IN ('video/mp4', 'video/webm') AND octet_length("data") <= 4194304)
  )
);

ALTER TABLE "community_post_media" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "community_post_media_select_farmers" ON "community_post_media" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IS NOT NULL);
GRANT SELECT ON "community_post_media" TO app_runtime;
