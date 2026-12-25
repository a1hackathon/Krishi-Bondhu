-- Farmers set their own profile picture (users_self_update limits the row to their own).
GRANT UPDATE ("avatarData", "avatarMime") ON "users" TO app_runtime;

-- Deleting an account anonymises it rather than dropping the row, so appointment and moderation history stay
-- consistent. The phone number is freed for a new signup, the name, picture, password and location are cleared,
-- posts (with their comments, likes and media) and friendships are removed, and every session ends.
CREATE FUNCTION delete_own_farmer_account() RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := app_current_farmer_id();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Only a signed-in farmer can delete their account.';
  END IF;
  DELETE FROM community_posts WHERE "authorId" = uid;
  DELETE FROM friendships WHERE "requesterId" = uid OR "addresseeId" = uid;
  DELETE FROM auth_sessions WHERE "userId" = uid;
  UPDATE users SET
    "fullName" = 'Deleted user',
    "phoneNumber" = 'deleted-' || left(replace(uid::text, '-', ''), 12),
    "passwordHash" = NULL,
    "avatarData" = NULL,
    "avatarMime" = NULL,
    "upazilaId" = NULL,
    "areaId" = NULL,
    "disabledAt" = now(),
    "updatedAt" = now()
  WHERE id = uid;
END
$$;

REVOKE ALL ON FUNCTION delete_own_farmer_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION delete_own_farmer_account() TO app_runtime;
