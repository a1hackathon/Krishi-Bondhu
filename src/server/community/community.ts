import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";
import { raiseDueNotifications } from "@/server/farmer/notifications";

export const POST_PAGE_SIZE = 20;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
// Vercel caps a request body at 4.5 MB, so videos stay under that.
export const MAX_VIDEO_BYTES = 4 * 1024 * 1024;

export type AuthorSummary = { id: string; fullName: string; isExpert: boolean; avatarUrl: string | null };
export type AuthorContact = AuthorSummary & { phoneNumber: string };

export type PostItem = {
  id: string;
  body: string;
  createdAt: string;
  /** When the author last changed the text, or null. */
  editedAt: string | null;
  author: AuthorSummary;
  isOwn: boolean;
  /** Photo or video URL; see mediaType. */
  imageUrl: string | null;
  mediaType: "image" | "video" | null;
  /** Every photo and video of the post in order, the first being imageUrl. */
  media: { url: string; type: "image" | "video" }[];
  /** The group the post was shared in; null for the open feed. */
  group: { id: string; name: string; coverUrl: string | null } | null;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  reportedByMe: boolean;
  savedByMe: boolean;
};

export type CommentItem = { id: string; body: string; createdAt: string; editedAt: string | null; parentId: string | null; author: AuthorSummary; isOwn: boolean };

export type NotificationItem = {
  id: string;
  kind: "LIKE" | "COMMENT" | "FRIEND_REQUEST" | "FRIEND_ACCEPT" | "TASK_NEW" | "TASK_OVERDUE" | "ALERT_ENDED" | "MEETING_SOON";
  /** For FRIEND_REQUEST: the request is still waiting for an answer. */
  friendRequestPending: boolean;
  createdAt: string;
  isRead: boolean;
  /** Null for task and alert notifications, which the app raises itself. */
  actor: AuthorSummary | null;
  postId: string | null;
  postPreview: string | null;
  /** The task or alert title, for TASK_NEW, TASK_OVERDUE and ALERT_ENDED. */
  subject: string | null;
};

export type ImageInput = { mime: "image/jpeg" | "image/png" | "image/webp" | "video/mp4" | "video/webm"; data: Buffer };

type AuthorRow = { id: string; fullName: string; isExpert: boolean; hasAvatar?: boolean };
type AuthorContactRow = AuthorRow & { phoneNumber: string };

export function mediaTypeOf(mime: string | null): PostItem["mediaType"] {
  return mime ? (mime.startsWith("video/") ? "video" : "image") : null;
}

/** Detects the photo or video type from its leading bytes; the client-supplied type is never trusted. */
export function detectMediaMime(data: Uint8Array): ImageInput["mime"] | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => data[index] === byte)) return "image/png";
  if (
    data.length >= 12 &&
    String.fromCharCode(...data.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...data.slice(8, 12)) === "WEBP"
  ) return "image/webp";
  if (data.length >= 12 && String.fromCharCode(...data.slice(4, 8)) === "ftyp") return "video/mp4";
  if (data.length >= 4 && [0x1a, 0x45, 0xdf, 0xa3].every((byte, index) => data[index] === byte)) return "video/webm";
  return null;
}

export async function loadAuthors(tx: Parameters<Parameters<typeof withAuthRlsContext>[1]>[0], ids: string[]): Promise<Map<string, AuthorRow>> {
  const unique = [...new Set(ids)];
  const map = new Map<string, AuthorRow>();
  if (unique.length === 0) return map;
  const rows = await tx.$queryRaw<AuthorRow[]>`SELECT * FROM community_author_profiles(${unique}::uuid[])`;
  for (const row of rows) map.set(row.id, row);
  return map;
}

/**
 * Inserts a notification without RETURNING. Prisma's create() reads the new row back, and the
 * notifications SELECT policy only lets the recipient read, so the actor's insert would be rejected.
 * The INSERT policy still requires actorId = caller and recipientId <> caller.
 */
export async function insertNotification(
  tx: Parameters<Parameters<typeof withAuthRlsContext>[1]>[0],
  input: { recipientId: string; actorId: string; postId: string | null; kind: NotificationItem["kind"] },
): Promise<void> {
  await tx.$executeRaw`INSERT INTO "notifications" ("recipientId", "actorId", "postId", "kind")
    VALUES (${input.recipientId}::uuid, ${input.actorId}::uuid, ${input.postId}::uuid, ${input.kind})`;
}

async function loadAuthorContactRow(tx: Parameters<Parameters<typeof withAuthRlsContext>[1]>[0], authorId: string): Promise<AuthorContactRow | undefined> {
  const rows = await tx.$queryRaw<AuthorContactRow[]>`SELECT * FROM community_author_contact(${authorId}::uuid)`;
  return rows[0];
}

/** A Krishi Doctor's name always starts with Dr. (ডা. for a Bangla name), so members can tell doctors apart. */
export function doctorName(fullName: string): string {
  if (/^\s*(dr\.?|ডা\.|ডাঃ|ডাক্তার)(\s|$)/i.test(fullName)) return fullName;
  return `${/[\u0980-\u09FF]/.test(fullName) ? "ডা." : "Dr."} ${fullName}`;
}

export function summarize(row: AuthorRow | undefined): AuthorSummary {
  const id = row?.id ?? "";
  const name = row?.fullName ?? "Farmer";
  return { id, fullName: row?.isExpert ? doctorName(name) : name, isExpert: row?.isExpert ?? false, avatarUrl: row?.hasAvatar ? `/api/v1/users/${id}/avatar` : null };
}

/** Members whose name contains the words, for Community search. */
export async function searchCommunityPeople(userId: string, query: string): Promise<AuthorSummary[]> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const rows = await tx.$queryRaw<AuthorRow[]>`SELECT * FROM community_search_people(${query})`;
    return rows.map(summarize);
  });
}

/**
 * Newest posts first; with groupId, only that group's posts; with authorId, that member's; with postId, that one post;
 * with query, posts whose text or author's name contains it.
 */
export async function listCommunityPosts(
  userId: string,
  { before, groupId, authorId, postId, query }: { before?: string; groupId?: string; authorId?: string; postId?: string; query?: string } = {},
): Promise<{ items: PostItem[]; nextCursor: string | null }> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const matchingAuthors = query ? (await tx.$queryRaw<AuthorRow[]>`SELECT * FROM community_search_people(${query})`).map((row) => row.id) : [];
    const rows = await tx.communityPost.findMany({
      where: {
        ...(before ? { createdAt: { lt: new Date(before) } } : {}), ...(groupId ? { groupId } : {}), ...(authorId ? { authorId } : {}), ...(postId ? { id: postId } : {}),
        ...(query ? { OR: [{ body: { contains: query, mode: "insensitive" as const } }, { authorId: { in: matchingAuthors } }] } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: POST_PAGE_SIZE + 1,
      select: {
        id: true,
        authorId: true,
        body: true,
        imageMime: true,
        createdAt: true,
        editedAt: true,
        _count: { select: { likes: true, comments: true } },
        likes: { where: { userId }, select: { userId: true } },
        reports: { where: { reporterId: userId }, select: { id: true } },
        savedBy: { where: { userId }, select: { id: true } },
        group: { select: { id: true, name: true, coverPath: true } },
        media: { select: { position: true, mime: true }, orderBy: { position: "asc" } },
      },
    });
    const pageRows = rows.slice(0, POST_PAGE_SIZE);
    const authors = await loadAuthors(tx, pageRows.map((row) => row.authorId));
    const items = pageRows.map((row): PostItem => ({
      id: row.id,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      editedAt: row.editedAt?.toISOString() ?? null,
      author: summarize(authors.get(row.authorId)),
      isOwn: row.authorId === userId,
      imageUrl: row.imageMime ? `/api/v1/community/posts/${row.id}/image` : null,
      mediaType: mediaTypeOf(row.imageMime),
      media: [
        ...(row.imageMime ? [{ url: `/api/v1/community/posts/${row.id}/image`, type: mediaTypeOf(row.imageMime)! }] : []),
        ...row.media.map((m) => ({ url: `/api/v1/community/posts/${row.id}/image?i=${m.position}`, type: mediaTypeOf(m.mime)! })),
      ],
      group: row.group && { id: row.group.id, name: row.group.name, coverUrl: row.group.coverPath },
      likeCount: row._count.likes,
      commentCount: row._count.comments,
      likedByMe: row.likes.length > 0,
      reportedByMe: row.reports.length > 0,
      savedByMe: row.savedBy.length > 0,
    }));
    const last = pageRows.at(-1);
    return {
      items,
      nextCursor: rows.length > POST_PAGE_SIZE && last ? last.createdAt.toISOString() : null,
    };
  });
}

/** Changes the text of the caller's own post (RLS allows only the author). */
export async function editCommunityPost(userId: string, postId: string, body: string): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const { count } = await tx.communityPost.updateMany({ where: { id: postId, authorId: userId }, data: { body, editedAt: new Date() } });
    return count === 1;
  });
}

/** Deletes the caller's own post with its likes, comments, reports and saves (RLS allows only the author). */
export async function deleteCommunityPost(userId: string, postId: string): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => (await tx.communityPost.deleteMany({ where: { id: postId, authorId: userId } })).count === 1);
}

/** Creates a post; with groupId the author must be a member (enforced by RLS). */
export async function createCommunityPost(userId: string, input: { body: string; image: ImageInput | null; groupId?: string | null }): Promise<string> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const row = await tx.communityPost.create({
      data: {
        authorId: userId,
        groupId: input.groupId ?? null,
        body: input.body,
        imageData: input.image ? new Uint8Array(input.image.data) : null,
        imageMime: input.image ? input.image.mime : null,
      },
      select: { id: true },
    });
    return row.id;
  });
}

/** Returns the post's photo or video bytes (index 0 is the first) if the caller can read the post; null otherwise. */
export async function loadPostImage(userId: string, postId: string, index = 0): Promise<ImageInput | null> {
  return withAuthRlsContext({ userId }, async (tx) => {
    if (index > 0) {
      const media = await tx.communityPostMedia.findUnique({ where: { postId_position: { postId, position: index } }, select: { mime: true, data: true } });
      return media && { mime: media.mime as ImageInput["mime"], data: Buffer.from(media.data) };
    }
    const row = await tx.communityPost.findFirst({
      where: { id: postId, imageMime: { not: null } },
      select: { imageData: true, imageMime: true },
    });
    if (!row || !row.imageData || !row.imageMime) return null;
    return { mime: row.imageMime as ImageInput["mime"], data: Buffer.from(row.imageData) };
  });
}

/** Name and picture of one farmer or officer the caller may see (used for the caller's own profile button). */
export async function loadAuthorSummary(userId: string, authorId: string): Promise<AuthorSummary> {
  return withAuthRlsContext({ userId }, async (tx) => summarize((await loadAuthors(tx, [authorId])).get(authorId)));
}

/** Returns the author's profile picture if the caller may see the author; null otherwise. */
export async function loadAuthorAvatar(userId: string, authorId: string): Promise<{ mime: string; data: Buffer } | null> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const rows = await tx.$queryRaw<{ mime: string; data: Uint8Array }[]>`SELECT * FROM community_author_avatar(${authorId}::uuid)`;
    return rows[0] ? { mime: rows[0].mime, data: Buffer.from(rows[0].data) } : null;
  });
}

/** Sets the caller's like on a post; returns null when the post is not visible. */
export async function setPostLiked(userId: string, postId: string, liked: boolean): Promise<{ likedByMe: boolean; likeCount: number } | null> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const post = await tx.communityPost.findFirst({ where: { id: postId }, select: { id: true, authorId: true } });
    if (!post) return null;
    const key = { postId_userId: { postId, userId } };
    if (liked) {
      const existing = await tx.communityPostLike.findUnique({ where: key, select: { postId: true } });
      if (!existing) {
        await tx.communityPostLike.create({ data: { postId, userId } });
        if (post.authorId !== userId) {
          await insertNotification(tx, { recipientId: post.authorId, actorId: userId, postId, kind: "LIKE" });
        }
      }
    } else {
      await tx.communityPostLike.deleteMany({ where: { postId, userId } });
    }
    const likeCount = await tx.communityPostLike.count({ where: { postId } });
    return { likedByMe: liked, likeCount };
  });
}

export async function listComments(userId: string, postId: string): Promise<CommentItem[] | null> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const post = await tx.communityPost.findFirst({ where: { id: postId }, select: { id: true } });
    if (!post) return null;
    const rows = await tx.communityComment.findMany({
      where: { postId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 200,
      select: { id: true, authorId: true, body: true, createdAt: true, editedAt: true, parentId: true },
    });
    const authors = await loadAuthors(tx, rows.map((row) => row.authorId));
    return rows.map((row) => ({
      id: row.id,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      editedAt: row.editedAt?.toISOString() ?? null,
      parentId: row.parentId,
      author: summarize(authors.get(row.authorId)),
      isOwn: row.authorId === userId,
    }));
  });
}

/** Adds a comment, or a reply when parentId is given; a reply to a reply joins the same top-level thread. */
export async function addComment(userId: string, postId: string, body: string, parentId: string | null = null): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const post = await tx.communityPost.findFirst({ where: { id: postId }, select: { id: true, authorId: true } });
    if (!post) return false;
    let threadId: string | null = null;
    if (parentId) {
      const parent = await tx.communityComment.findFirst({ where: { id: parentId, postId }, select: { id: true, parentId: true } });
      if (!parent) return false;
      threadId = parent.parentId ?? parent.id;
    }
    await tx.communityComment.create({ data: { postId, authorId: userId, body, parentId: threadId } });
    if (post.authorId !== userId) {
      await insertNotification(tx, { recipientId: post.authorId, actorId: userId, postId, kind: "COMMENT" });
    }
    return true;
  });
}

export type ReportOutcome = "reported" | "already-reported" | "own-post" | "not-found";

export async function reportPost(userId: string, postId: string, reason: string | null): Promise<ReportOutcome> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const post = await tx.communityPost.findFirst({ where: { id: postId }, select: { id: true, authorId: true } });
    if (!post) return "not-found";
    if (post.authorId === userId) return "own-post";
    const existing = await tx.communityReport.findUnique({
      where: { postId_reporterId: { postId, reporterId: userId } },
      select: { id: true },
    });
    if (existing) return "already-reported";
    await tx.communityReport.create({ data: { postId, reporterId: userId, reason } });
    return "reported";
  });
}

export async function listNotifications(userId: string): Promise<{ items: NotificationItem[]; unreadCount: number }> {
  return withAuthRlsContext({ userId }, async (tx) => {
    await raiseDueNotifications(tx, userId);
    const [rows, unreadCount] = await Promise.all([
      tx.appNotification.findMany({
        where: { recipientId: userId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 30,
        select: {
          id: true, kind: true, actorId: true, postId: true, subject: true, readAt: true, createdAt: true,
          post: { select: { body: true } },
        },
      }),
      tx.appNotification.count({ where: { recipientId: userId, readAt: null } }),
    ]);
    const authors = await loadAuthors(tx, rows.flatMap((row) => (row.actorId ? [row.actorId] : [])));
    const pending = new Set(
      (await tx.friendship.findMany({ where: { addresseeId: userId, status: "PENDING" }, select: { requesterId: true } })).map((row) => row.requesterId),
    );
    return {
      unreadCount,
      items: rows.map((row) => ({
        id: row.id,
        kind: row.kind as NotificationItem["kind"],
        friendRequestPending: row.kind === "FRIEND_REQUEST" && row.actorId !== null && pending.has(row.actorId),
        createdAt: row.createdAt.toISOString(),
        isRead: row.readAt !== null,
        actor: row.actorId ? summarize(authors.get(row.actorId)) : null,
        postId: row.postId,
        postPreview: row.post ? row.post.body.slice(0, 80) : null,
        subject: row.subject,
      })),
    };
  });
}

export async function markNotificationsRead(userId: string): Promise<void> {
  await withAuthRlsContext({ userId }, (tx) => tx.appNotification.updateMany({
    where: { recipientId: userId, readAt: null },
    data: { readAt: new Date() },
  }));
}

/** Contact card for the profile dialog. Phone is shown only here, as the flow specifies. */
export async function loadAuthorContact(userId: string, authorId: string): Promise<AuthorContact | null> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const row = await loadAuthorContactRow(tx, authorId);
    if (!row) return null;
    return { ...summarize(row), phoneNumber: row.phoneNumber };
  });
}

/** Read-only text for the Krishi AI context, or null if the post is not visible to the caller. */
export async function loadPostForAssistant(userId: string, postId: string): Promise<string | null> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const post = await tx.communityPost.findFirst({ where: { id: postId }, select: { body: true, authorId: true } });
    if (!post) return null;
    const authors = await loadAuthors(tx, [post.authorId]);
    const author = summarize(authors.get(post.authorId));
    const role = author.isExpert ? "verified officer" : "farmer";
    return `Community post by ${author.fullName} (${role}), read-only: "${post.body.slice(0, 500)}"`;
  });
}

/** Edits the caller's own comment; false if it is not theirs. */
export async function editComment(userId: string, commentId: string, body: string): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const { count } = await tx.communityComment.updateMany({ where: { id: commentId, authorId: userId }, data: { body, editedAt: new Date() } });
    return count === 1;
  });
}

/** Deletes the caller's own comment and its replies; false if it is not theirs. */
export async function deleteComment(userId: string, commentId: string): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const { count } = await tx.communityComment.deleteMany({ where: { id: commentId, authorId: userId } });
    return count === 1;
  });
}
