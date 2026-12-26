"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { isSameOriginAction } from "@/server/auth/csrf";
import { getCurrentUser } from "@/server/auth/service";
import { logger } from "@/server/logger";
import { dhakaDateKey } from "@/server/consult/schedule";
import { syncStageTasks } from "@/server/farmer/crop-stage-tasks";
import {
  addComment, deleteComment, editComment, createCommunityPost, deleteCommunityPost, detectMediaMime, editCommunityPost, searchCommunityPeople, listComments, listCommunityPosts, loadAuthorSummary, listNotifications,
  loadAuthorContact, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, markNotificationsRead, reportPost, setPostLiked,
  type AuthorContact, type AuthorSummary, type CommentItem, type ImageInput, type NotificationItem, type PostItem,
} from "@/server/community/community";
import {
  dismissFriendSuggestion, getFriendStatus, listFriendSuggestions, listFriends, listGroups, removeFriend, respondFriendRequest, sendFriendRequest, setGroupMembership,
  type FriendStatus, type FriendSuggestion, type GroupItem,
} from "@/server/community/social";
import {
  listConversations, openThread, sendDirectMessage, type Conversation, type DirectMessageItem,
} from "@/server/community/messages";

export type CommunityActionState = { ok: boolean; message: string };
export type CommunitySectionResult<T> = { ok: true; data: T } | { ok: false };

const messages = {
  en: {
    origin: "This request could not be verified. Refresh and try again.",
    session: "Your session has ended. Sign in again.",
    farmerOnly: "Only Farmer and Krishi Doctor accounts can use the community.",
    postEdited: "Your post has been updated.",
    commentEdited: "Comment updated.",
    commentDeleted: "Comment deleted.",
    postDeleted: "Your post has been deleted.",
    invalid: "Check the highlighted fields and try again.",
    posted: "Your post has been shared.",
    commented: "Your comment has been added.",
    reported: "Thank you. The post has been sent for review.",
    alreadyReported: "You have already reported this post.",
    ownPost: "You cannot report your own post.",
    notFound: "This post could not be found. It may have been removed.",
    imageType: "Upload a JPEG, PNG or WebP photo, or an MP4 or WebM video.",
    imageSize: "Photos must be 2 MB or smaller and videos 4 MB or smaller.",
    failed: "Could not save. Please try again.",
  },
  bn: {
    origin: "অনুরোধটি যাচাই করা যায়নি। পৃষ্ঠাটি রিফ্রেশ করে আবার চেষ্টা করুন।",
    session: "আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।",
    farmerOnly: "শুধুমাত্র কৃষক ও কৃষি ডাক্তার অ্যাকাউন্ট কমিউনিটিতে অংশ নিতে পারবে।",
    postEdited: "আপনার পোস্ট বদলানো হয়েছে।",
    commentEdited: "মন্তব্য বদলানো হয়েছে।",
    commentDeleted: "মন্তব্য মুছে ফেলা হয়েছে।",
    postDeleted: "আপনার পোস্ট মুছে ফেলা হয়েছে।",
    invalid: "চিহ্নিত ঘরগুলো দেখে আবার চেষ্টা করুন।",
    posted: "আপনার পোস্ট প্রকাশ হয়েছে।",
    commented: "আপনার মন্তব্য যোগ হয়েছে।",
    reported: "ধন্যবাদ। পোস্টটি পর্যালোচনার জন্য পাঠানো হয়েছে।",
    alreadyReported: "আপনি এই পোস্টটি আগেই রিপোর্ট করেছেন।",
    ownPost: "আপনি নিজের পোস্ট রিপোর্ট করতে পারবেন না।",
    notFound: "এই পোস্টটি খুঁজে পাওয়া যায়নি। এটি মুছে ফেলা হয়ে থাকতে পারে।",
    imageType: "JPEG, PNG বা WebP ছবি অথবা MP4 বা WebM ভিডিও আপলোড করুন।",
    imageSize: "ছবি ২ MB এবং ভিডিও ৪ MB বা তার কম হতে হবে।",
    failed: "সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।",
  },
} as const;

function copyFor(locale: string) {
  return locale === "bn" ? messages.bn : messages.en;
}

// A post may be only a photo or video; text-only posts need at least one character (checked after the file).
const postBodySchema = z.string().trim().max(500);
const searchSchema = z.string().trim().min(2).max(60);
const commentBodySchema = z.string().trim().min(1).max(300);
const reasonSchema = z.string().trim().max(300).transform((value) => value || null);
const uuidSchema = z.string().uuid();

async function canMutate(): Promise<boolean> {
  return isSameOriginAction(await headers());
}

/** Resolves the signed-in community member (a Farmer or Krishi Doctor; RLS also requires a verified doctor), or the reason it was refused. */
async function currentFarmer(): Promise<{ id: string } | "session" | "role"> {
  const user = await getCurrentUser();
  if (!user) return "session";
  if (user.role !== "FARMER" && user.role !== "OFFICER") return "role";
  return { id: user.id };
}

function refusal(t: ReturnType<typeof copyFor>, reason: "session" | "role"): CommunityActionState {
  return { ok: false, message: reason === "session" ? t.session : t.farmerOnly };
}

export async function loadCommunityFeedAction(before?: string, groupId?: string, authorId?: string, postId?: string, query?: string): Promise<CommunitySectionResult<{ items: PostItem[]; nextCursor: string | null }>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  const cursor = before ? z.string().datetime().safeParse(before) : null;
  if (cursor && !cursor.success) return { ok: false };
  const group = groupId ? uuidSchema.safeParse(groupId) : null;
  if (group && !group.success) return { ok: false };
  const author = authorId ? uuidSchema.safeParse(authorId) : null;
  if (author && !author.success) return { ok: false };
  const post = postId ? uuidSchema.safeParse(postId) : null;
  if (post && !post.success) return { ok: false };
  const search = query ? searchSchema.safeParse(query) : null;
  if (search && !search.success) return { ok: false };
  try {
    return { ok: true, data: await listCommunityPosts(farmer.id, { before: cursor?.data, groupId: group?.data, authorId: author?.data, postId: post?.data, query: search?.data }) };
  } catch (error) {
    logger.error("Failed to load community feed.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

/** Creates a post from a multipart form: `body` text, an optional `image` file (photo or video) and an optional `groupId`. */
export async function createCommunityPostAction(_previous: CommunityActionState, formData: FormData): Promise<CommunityActionState> {
  const locale = String(formData.get("locale") ?? "en");
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const parsedBody = postBodySchema.safeParse(formData.get("body"));
  if (!parsedBody.success) return { ok: false, message: t.invalid };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return refusal(t, farmer);
  const groupField = formData.get("groupId");
  const groupId = groupField ? uuidSchema.safeParse(groupField) : null;
  if (groupId && !groupId.success) return { ok: false, message: t.invalid };

  let image: ImageInput | null = null;
  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_VIDEO_BYTES) return { ok: false, message: t.imageSize };
    const data = Buffer.from(await file.arrayBuffer());
    const mime = detectMediaMime(data);
    if (!mime) return { ok: false, message: t.imageType };
    if (!mime.startsWith("video/") && file.size > MAX_IMAGE_BYTES) return { ok: false, message: t.imageSize };
    image = { mime, data };
  }
  if (!parsedBody.data && !image) return { ok: false, message: t.invalid };

  try {
    await createCommunityPost(farmer.id, { body: parsedBody.data, image, groupId: groupId?.data });
    return { ok: true, message: t.posted };
  } catch (error) {
    logger.error("Failed to create community post.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

export async function setPostLikedAction(postId: unknown, liked: boolean, locale: string): Promise<CommunitySectionResult<{ likedByMe: boolean; likeCount: number }>> {
  const id = uuidSchema.safeParse(postId);
  if (!id.success || !(await canMutate())) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const result = await setPostLiked(farmer.id, id.data, liked);
    return result ? { ok: true, data: result } : { ok: false };
  } catch (error) {
    logger.error("Failed to update like.", { error: error instanceof Error ? error.message : "unknown", locale });
    return { ok: false };
  }
}

export async function loadCommentsAction(postId: unknown): Promise<CommunitySectionResult<CommentItem[]>> {
  const id = uuidSchema.safeParse(postId);
  if (!id.success) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const data = await listComments(farmer.id, id.data);
    return data ? { ok: true, data } : { ok: false };
  } catch (error) {
    logger.error("Failed to load comments.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function addCommentAction(postId: unknown, body: unknown, locale: string, parentId?: unknown): Promise<CommunityActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const id = uuidSchema.safeParse(postId);
  const parent = uuidSchema.nullable().safeParse(parentId ?? null);
  const text = commentBodySchema.safeParse(body);
  if (!id.success || !text.success || !parent.success) return { ok: false, message: t.invalid };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return refusal(t, farmer);
  try {
    const added = await addComment(farmer.id, id.data, text.data, parent.data);
    return added ? { ok: true, message: t.commented } : { ok: false, message: t.notFound };
  } catch (error) {
    logger.error("Failed to add comment.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

export async function reportPostAction(postId: unknown, reason: unknown, locale: string): Promise<CommunityActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const id = uuidSchema.safeParse(postId);
  const parsedReason = reasonSchema.safeParse(reason ?? "");
  if (!id.success || !parsedReason.success) return { ok: false, message: t.invalid };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return refusal(t, farmer);
  try {
    const outcome = await reportPost(farmer.id, id.data, parsedReason.data);
    switch (outcome) {
      case "reported": return { ok: true, message: t.reported };
      case "already-reported": return { ok: false, message: t.alreadyReported };
      case "own-post": return { ok: false, message: t.ownPost };
      default: return { ok: false, message: t.notFound };
    }
  } catch (error) {
    logger.error("Failed to report post.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

export async function loadNotificationsAction(): Promise<CommunitySectionResult<{ items: NotificationItem[]; unreadCount: number }>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    // Same crop stage check the Tasks list runs, so a stage's new task and its notification show up here first too.
    await syncStageTasks(farmer.id, dhakaDateKey(Date.now()));
    return { ok: true, data: await listNotifications(farmer.id) };
  } catch (error) {
    logger.error("Failed to load notifications.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function markNotificationsReadAction(): Promise<CommunitySectionResult<null>> {
  if (!(await canMutate())) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    await markNotificationsRead(farmer.id);
    return { ok: true, data: null };
  } catch (error) {
    logger.error("Failed to mark notifications read.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function loadAuthorContactAction(authorId: unknown): Promise<CommunitySectionResult<AuthorContact>> {
  const id = uuidSchema.safeParse(authorId);
  if (!id.success) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    const data = await loadAuthorContact(farmer.id, id.data);
    return data ? { ok: true, data } : { ok: false };
  } catch (error) {
    logger.error("Failed to load author contact.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function loadFriendStatusAction(otherId: unknown): Promise<CommunitySectionResult<FriendStatus>> {
  const id = uuidSchema.safeParse(otherId);
  if (!id.success) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    return { ok: true, data: await getFriendStatus(farmer.id, id.data) };
  } catch (error) {
    logger.error("Failed to load friend status.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

const friendOpSchema = z.enum(["add", "accept", "decline", "remove"]);

/** Add friend, accept or decline a request, or cancel/unfriend. Returns the new status. */
export async function friendAction(otherId: unknown, op: unknown): Promise<CommunitySectionResult<FriendStatus>> {
  const id = uuidSchema.safeParse(otherId);
  const kind = friendOpSchema.safeParse(op);
  if (!id.success || !kind.success || !(await canMutate())) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string" || farmer.id === id.data) return { ok: false };
  try {
    let status: FriendStatus | null = "none";
    if (kind.data === "add") status = await sendFriendRequest(farmer.id, id.data);
    else if (kind.data === "remove") await removeFriend(farmer.id, id.data);
    else status = await respondFriendRequest(farmer.id, id.data, kind.data === "accept");
    return status ? { ok: true, data: status } : { ok: false };
  } catch (error) {
    logger.error("Failed to update friendship.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function loadGroupsAction(locale: string): Promise<CommunitySectionResult<GroupItem[]>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    return { ok: true, data: await listGroups(farmer.id, locale) };
  } catch (error) {
    logger.error("Failed to load groups.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function setGroupMembershipAction(groupId: unknown, join: boolean): Promise<CommunitySectionResult<null>> {
  const id = uuidSchema.safeParse(groupId);
  if (!id.success || typeof join !== "boolean" || !(await canMutate())) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    return (await setGroupMembership(farmer.id, id.data, join)) ? { ok: true, data: null } : { ok: false };
  } catch (error) {
    logger.error("Failed to update group membership.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function loadFriendsAction(): Promise<CommunitySectionResult<{ friends: AuthorSummary[]; incoming: AuthorSummary[] }>> {
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    return { ok: true, data: await listFriends(farmer.id) };
  } catch (error) {
    logger.error("Failed to load friends.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

/** A farmer's (or officer's) name and picture; without an id, the signed-in farmer's own. */
export async function loadAuthorAction(authorId?: unknown): Promise<CommunitySectionResult<AuthorSummary>> {
  const id = authorId === undefined ? null : uuidSchema.safeParse(authorId);
  if (id && !id.success) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    return { ok: true, data: await loadAuthorSummary(farmer.id, id?.data ?? farmer.id) };
  } catch (error) {
    logger.error("Failed to load own profile.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

/** Runs a farmer-only read or write and logs failures; writes also need a same-origin request. */
async function asFarmer<T>(what: string, write: boolean, run: (farmerId: string) => Promise<T>): Promise<CommunitySectionResult<T>> {
  if (write && !(await canMutate())) return { ok: false };
  const farmer = await currentFarmer();
  if (typeof farmer === "string") return { ok: false };
  try {
    return { ok: true, data: await run(farmer.id) };
  } catch (error) {
    logger.error(`Failed to ${what}.`, { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false };
  }
}

export async function loadFriendSuggestionsAction(): Promise<CommunitySectionResult<FriendSuggestion[]>> {
  return asFarmer("load friend suggestions", false, listFriendSuggestions);
}

export async function dismissFriendSuggestionAction(otherId: unknown): Promise<CommunitySectionResult<null>> {
  const id = uuidSchema.safeParse(otherId);
  if (!id.success) return { ok: false };
  return asFarmer("dismiss friend suggestion", true, async (me) => { await dismissFriendSuggestion(me, id.data); return null; });
}

export async function loadConversationsAction(): Promise<CommunitySectionResult<Conversation[]>> {
  return asFarmer("load conversations", false, listConversations);
}

export async function openThreadAction(otherId: unknown): Promise<CommunitySectionResult<{ with: AuthorSummary; messages: DirectMessageItem[] }>> {
  const id = uuidSchema.safeParse(otherId);
  if (!id.success) return { ok: false };
  // Opening marks messages read, so it counts as a write.
  return asFarmer("open conversation", true, (me) => openThread(me, id.data));
}

const messageBodySchema = z.string().trim().min(1).max(1000);

export async function sendDirectMessageAction(otherId: unknown, body: unknown): Promise<CommunitySectionResult<DirectMessageItem>> {
  const id = uuidSchema.safeParse(otherId);
  const text = messageBodySchema.safeParse(body);
  if (!id.success || !text.success) return { ok: false };
  return asFarmer("send message", true, (me) => (me === id.data ? Promise.reject(new Error("self")) : sendDirectMessage(me, id.data, text.data)));
}


/** People whose name contains the words, for Community search. */
export async function searchCommunityPeopleAction(query: unknown): Promise<CommunitySectionResult<AuthorSummary[]>> {
  const search = searchSchema.safeParse(query);
  if (!search.success) return { ok: false };
  return asFarmer("search people", false, (memberId) => searchCommunityPeople(memberId, search.data));
}

/** Changes the text of the caller's own post. */
export async function editCommunityPostAction(postId: unknown, body: unknown, locale: string): Promise<CommunityActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const id = uuidSchema.safeParse(postId);
  const text = postBodySchema.safeParse(body);
  if (!id.success || !text.success || !text.data) return { ok: false, message: t.invalid };
  const member = await currentFarmer();
  if (typeof member === "string") return refusal(t, member);
  try {
    return (await editCommunityPost(member.id, id.data, text.data)) ? { ok: true, message: t.postEdited } : { ok: false, message: t.failed };
  } catch (error) {
    logger.error("Failed to edit community post.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

/** Edits (body given) or deletes (body null) the caller's own comment. */
export async function changeCommentAction(commentId: unknown, body: unknown, locale: string): Promise<CommunityActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const id = uuidSchema.safeParse(commentId);
  const text = commentBodySchema.nullable().safeParse(body);
  if (!id.success || !text.success) return { ok: false, message: t.invalid };
  const member = await currentFarmer();
  if (typeof member === "string") return refusal(t, member);
  try {
    const done = text.data === null ? await deleteComment(member.id, id.data) : await editComment(member.id, id.data, text.data);
    return done ? { ok: true, message: text.data === null ? t.commentDeleted : t.commentEdited } : { ok: false, message: t.failed };
  } catch (error) {
    logger.error("Failed to change comment.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}

/** Deletes the caller's own post. */
export async function deleteCommunityPostAction(postId: unknown, locale: string): Promise<CommunityActionState> {
  const t = copyFor(locale);
  if (!(await canMutate())) return { ok: false, message: t.origin };
  const id = uuidSchema.safeParse(postId);
  if (!id.success) return { ok: false, message: t.invalid };
  const member = await currentFarmer();
  if (typeof member === "string") return refusal(t, member);
  try {
    return (await deleteCommunityPost(member.id, id.data)) ? { ok: true, message: t.postDeleted } : { ok: false, message: t.failed };
  } catch (error) {
    logger.error("Failed to delete community post.", { error: error instanceof Error ? error.message : "unknown" });
    return { ok: false, message: t.failed };
  }
}
