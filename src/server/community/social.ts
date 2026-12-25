import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";
import { insertNotification, loadAuthors, summarize, type AuthorSummary } from "./community";

export type FriendStatus = "self" | "none" | "outgoing" | "incoming" | "friends";
export type GroupItem = {
  id: string;
  name: string;
  description: string | null;
  /** Set for a local group: the upazila name in the caller's language. */
  upazila: string | null;
  memberCount: number;
  isMember: boolean;
  coverUrl: string | null;
};

type Tx = Parameters<Parameters<typeof withAuthRlsContext>[1]>[0];

async function findPair(tx: Tx, a: string, b: string) {
  return tx.friendship.findFirst({
    where: { OR: [{ requesterId: a, addresseeId: b }, { requesterId: b, addresseeId: a }] },
  });
}

function statusOf(userId: string, row: { requesterId: string; status: string } | null): FriendStatus {
  if (!row) return "none";
  if (row.status === "ACCEPTED") return "friends";
  return row.requesterId === userId ? "outgoing" : "incoming";
}

export async function getFriendStatus(userId: string, otherId: string): Promise<FriendStatus> {
  if (userId === otherId) return "self";
  return withAuthRlsContext({ userId }, async (tx) => statusOf(userId, await findPair(tx, userId, otherId)));
}

/**
 * "Add friend": sends a request and notifies the other farmer. If they had already asked, this accepts instead.
 * Returns null when the other user is not an active farmer.
 */
export async function sendFriendRequest(userId: string, otherId: string): Promise<FriendStatus | null> {
  if (userId === otherId) return null;
  return withAuthRlsContext({ userId }, async (tx) => {
    const existing = await findPair(tx, userId, otherId);
    if (existing) {
      if (existing.status === "PENDING" && existing.addresseeId === userId) return acceptIn(tx, userId, otherId);
      return statusOf(userId, existing);
    }
    const [{ ok }] = await tx.$queryRaw<{ ok: boolean }[]>`SELECT is_active_farmer(${otherId}::uuid) AS ok`;
    if (!ok) return null;
    await tx.friendship.create({ data: { requesterId: userId, addresseeId: otherId } });
    await insertNotification(tx, { recipientId: otherId, actorId: userId, postId: null, kind: "FRIEND_REQUEST" });
    return "outgoing";
  });
}

async function acceptIn(tx: Tx, userId: string, requesterId: string): Promise<FriendStatus | null> {
  const { count } = await tx.friendship.updateMany({
    where: { requesterId, addresseeId: userId, status: "PENDING" },
    data: { status: "ACCEPTED", respondedAt: new Date() },
  });
  if (count !== 1) return null;
  await insertNotification(tx, { recipientId: requesterId, actorId: userId, postId: null, kind: "FRIEND_ACCEPT" });
  return "friends";
}

/** Accepts or declines a request from requesterId; null if there is no pending request. */
export async function respondFriendRequest(userId: string, requesterId: string, accept: boolean): Promise<FriendStatus | null> {
  return withAuthRlsContext({ userId }, async (tx) => {
    if (accept) return acceptIn(tx, userId, requesterId);
    const { count } = await tx.friendship.deleteMany({ where: { requesterId, addresseeId: userId, status: "PENDING" } });
    return count === 1 ? "none" : null;
  });
}

/** Cancels a sent request or unfriends. */
export async function removeFriend(userId: string, otherId: string): Promise<void> {
  await withAuthRlsContext({ userId }, (tx) =>
    tx.friendship.deleteMany({
      where: { OR: [{ requesterId: userId, addresseeId: otherId }, { requesterId: otherId, addresseeId: userId }] },
    }),
  );
}

/** The caller's friends and requests they have not answered yet, newest first. */
export async function listFriends(userId: string): Promise<{ friends: AuthorSummary[]; incoming: AuthorSummary[] }> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const rows = await tx.friendship.findMany({
      where: { OR: [{ requesterId: userId }, { addresseeId: userId, status: "ACCEPTED" }, { addresseeId: userId, status: "PENDING" }] },
      orderBy: { createdAt: "desc" },
    });
    const visible = rows.filter((r) => r.status === "ACCEPTED" || r.addresseeId === userId);
    const otherOf = (r: (typeof rows)[number]) => (r.requesterId === userId ? r.addresseeId : r.requesterId);
    const authors = await loadAuthors(tx, visible.map(otherOf));
    const summary = (id: string) => summarize(authors.get(id));
    return {
      friends: visible.filter((r) => r.status === "ACCEPTED").map((r) => summary(otherOf(r))),
      incoming: visible.filter((r) => r.status === "PENDING").map((r) => summary(r.requesterId)),
    };
  });
}

/** All groups, the caller's own first, then by size. */
export async function listGroups(userId: string, locale?: string): Promise<GroupItem[]> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; name: string; description: string | null; upazila: string | null; upazila_bn: string | null; cover: string | null; members: bigint; is_member: boolean }[]>`
      SELECT g.id::text, g.name, g.description, g."coverPath" AS cover, u.name AS upazila, u.bn_name AS upazila_bn,
             (SELECT count(*) FROM community_group_members m WHERE m."groupId" = g.id) AS members,
             EXISTS (SELECT 1 FROM community_group_members m WHERE m."groupId" = g.id AND m."userId" = ${userId}::uuid) AS is_member
      FROM community_groups g LEFT JOIN upazilas u ON u.id = g."upazilaId"
      ORDER BY is_member DESC, members DESC, g.name`;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      upazila: locale === "bn" ? row.upazila_bn : row.upazila,
      memberCount: Number(row.members),
      isMember: row.is_member,
      coverUrl: row.cover,
    }));
  });
}

/** Joins or leaves a group; false if the group does not exist. */
export async function setGroupMembership(userId: string, groupId: string, join: boolean): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    if ((await tx.communityGroup.count({ where: { id: groupId } })) !== 1) return false;
    if (join) await tx.communityGroupMember.createMany({ data: [{ groupId, userId }], skipDuplicates: true });
    else await tx.communityGroupMember.deleteMany({ where: { groupId, userId } });
    return true;
  });
}

export type FriendSuggestion = AuthorSummary & { reason: "MUTUAL" | "GROUP" | "LOCATION"; mutual: number };

/** "People you may know": friends of friends first, then group members, then farmers of the same upazila. */
export async function listFriendSuggestions(userId: string): Promise<FriendSuggestion[]> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const rows = await tx.$queryRaw<{ id: string; reason: FriendSuggestion["reason"]; mutual: number }[]>`SELECT * FROM community_friend_suggestions()`;
    const authors = await loadAuthors(tx, rows.map((r) => r.id));
    return rows.map((r) => ({ ...summarize(authors.get(r.id)), reason: r.reason, mutual: r.mutual }));
  });
}

/** Hides a person from the caller's suggestions. */
export async function dismissFriendSuggestion(userId: string, dismissedId: string): Promise<void> {
  await withAuthRlsContext({ userId }, async (tx) => {
    await tx.friendSuggestionDismissal.upsert({
      where: { userId_dismissedId: { userId, dismissedId } },
      create: { userId, dismissedId },
      update: {},
    });
  });
}
