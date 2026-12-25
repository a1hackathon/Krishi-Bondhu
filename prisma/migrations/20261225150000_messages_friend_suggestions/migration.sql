-- Direct messages between farmers, and friend suggestions ("People you may know").

CREATE TABLE "direct_messages" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "senderId" uuid NOT NULL,
  "recipientId" uuid NOT NULL,
  "body" varchar(1000) NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  "readAt" timestamptz(6),
  CONSTRAINT "direct_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "direct_messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "direct_messages_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "direct_messages_not_self_check" CHECK ("senderId" <> "recipientId"),
  CONSTRAINT "direct_messages_body_check" CHECK (length(btrim("body")) > 0)
);
CREATE INDEX "direct_messages_sender_idx" ON "direct_messages" ("senderId", "recipientId", "createdAt" DESC);
CREATE INDEX "direct_messages_recipient_idx" ON "direct_messages" ("recipientId", "senderId", "createdAt" DESC);

ALTER TABLE "direct_messages" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "direct_messages_select_party" ON "direct_messages" FOR SELECT TO app_runtime
  USING (app_current_farmer_id() IN ("senderId", "recipientId"));
CREATE POLICY "direct_messages_insert_own" ON "direct_messages" FOR INSERT TO app_runtime
  WITH CHECK ("senderId" = app_current_farmer_id() AND "readAt" IS NULL AND is_active_farmer("recipientId"));
-- Only the recipient marks messages read; only "readAt" is updatable.
CREATE POLICY "direct_messages_update_recipient" ON "direct_messages" FOR UPDATE TO app_runtime
  USING ("recipientId" = app_current_farmer_id()) WITH CHECK ("recipientId" = app_current_farmer_id());
GRANT SELECT, INSERT ON "direct_messages" TO app_runtime;
GRANT UPDATE ("readAt") ON "direct_messages" TO app_runtime;

-- People a farmer removed from "People you may know".
CREATE TABLE "friend_suggestion_dismissals" (
  "userId" uuid NOT NULL,
  "dismissedId" uuid NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "friend_suggestion_dismissals_pkey" PRIMARY KEY ("userId", "dismissedId"),
  CONSTRAINT "friend_suggestion_dismissals_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "friend_suggestion_dismissals_dismissedId_fkey" FOREIGN KEY ("dismissedId") REFERENCES "users"("id") ON DELETE CASCADE
);
ALTER TABLE "friend_suggestion_dismissals" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "friend_suggestion_dismissals_own" ON "friend_suggestion_dismissals" FOR ALL TO app_runtime
  USING ("userId" = app_current_farmer_id()) WITH CHECK ("userId" = app_current_farmer_id());
GRANT SELECT, INSERT, DELETE ON "friend_suggestion_dismissals" TO app_runtime;

-- Suggestions for the calling farmer: friends of friends (with the mutual count), members of the caller's groups,
-- and farmers of the caller's upazila. Excludes the caller, anyone already asked or befriended, and removed ones.
-- Definer rights: the caller cannot read other people's friendships or locations directly.
CREATE FUNCTION community_friend_suggestions()
  RETURNS TABLE (id text, reason text, mutual integer)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (SELECT app_current_farmer_id() AS id),
  friends AS (
    SELECT CASE WHEN f."requesterId" = me.id THEN f."addresseeId" ELSE f."requesterId" END AS uid
    FROM friendships f, me WHERE f.status = 'ACCEPTED' AND me.id IN (f."requesterId", f."addresseeId")
  ),
  mutuals AS (
    SELECT CASE WHEN f."requesterId" = fr.uid THEN f."addresseeId" ELSE f."requesterId" END AS uid, count(*)::integer AS n
    FROM friendships f JOIN friends fr ON fr.uid IN (f."requesterId", f."addresseeId")
    WHERE f.status = 'ACCEPTED' GROUP BY 1
  ),
  groupmates AS (
    SELECT DISTINCT m2."userId" AS uid FROM community_group_members m1
    JOIN community_group_members m2 ON m2."groupId" = m1."groupId", me WHERE m1."userId" = me.id
  ),
  locals AS (
    SELECT u.id AS uid FROM users u, users mine, me WHERE mine.id = me.id AND u."upazilaId" = mine."upazilaId"
  ),
  candidates AS (SELECT uid FROM mutuals UNION SELECT uid FROM groupmates UNION SELECT uid FROM locals)
  SELECT u.id::text,
         CASE WHEN mu.n IS NOT NULL THEN 'MUTUAL' WHEN g.uid IS NOT NULL THEN 'GROUP' ELSE 'LOCATION' END,
         coalesce(mu.n, 0)
  FROM candidates c
  JOIN users u ON u.id = c.uid AND u.role = 'FARMER' AND u.status = 'ACTIVE' AND u."disabledAt" IS NULL
  CROSS JOIN me
  LEFT JOIN mutuals mu ON mu.uid = c.uid
  LEFT JOIN groupmates g ON g.uid = c.uid
  WHERE me.id IS NOT NULL AND c.uid <> me.id
    AND NOT EXISTS (SELECT 1 FROM friendships f WHERE (f."requesterId" = me.id AND f."addresseeId" = c.uid) OR (f."requesterId" = c.uid AND f."addresseeId" = me.id))
    AND NOT EXISTS (SELECT 1 FROM friend_suggestion_dismissals d WHERE d."userId" = me.id AND d."dismissedId" = c.uid)
  ORDER BY coalesce(mu.n, 0) DESC, (g.uid IS NOT NULL) DESC, u."createdAt"
  LIMIT 20
$$;
REVOKE ALL ON FUNCTION community_friend_suggestions() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION community_friend_suggestions() TO app_runtime;
