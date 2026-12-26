import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";
import { loadAuthors, mediaTypeOf } from "@/server/community/community";
import { parseLocalized } from "./suggestions";
import { CROP_GUIDES } from "./crop-guides";
import { VIDEO_TIPS, videoTipCaption, videoTipTitle } from "./video-tips";

export type SavedItem = {
  id: string;
  kind: "post" | "suggestion";
  /** The saved post's id; null for a suggestion. */
  postId: string | null;
  createdAt: string;
  /** Post author's name, or null for a suggestion (shown as Krishi AI). */
  authorName: string | null;
  authorAvatarUrl: string | null;
  text: string;
  /** Post photo or video URL; see mediaType. */
  imageUrl: string | null;
  mediaType: "image" | "video" | null;
};

export async function listSavedItems(userId: string, locale?: string): Promise<SavedItem[]> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const rows = await tx.savedItem.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { post: { select: { id: true, body: true, imageMime: true, authorId: true } } },
    });
    const authors = await loadAuthors(tx, rows.flatMap((row) => (row.post ? [row.post.authorId] : [])));
    return rows.map((row): SavedItem => {
      if (row.post) {
        return {
          id: row.id, kind: "post", postId: row.post.id, createdAt: row.createdAt.toISOString(),
          authorName: authors.get(row.post.authorId)?.fullName ?? "Farmer",
          authorAvatarUrl: authors.get(row.post.authorId)?.hasAvatar ? `/api/v1/users/${row.post.authorId}/avatar` : null,
          text: row.post.body,
          imageUrl: row.post.imageMime ? `/api/v1/community/posts/${row.post.id}/image` : null,
          mediaType: mediaTypeOf(row.post.imageMime),
        };
      }
      const video = VIDEO_TIPS.find((tip) => videoTipTitle(tip) === row.suggestionTitle);
      const title = parseLocalized(row.suggestionTitle ?? "", locale);
      const description = row.suggestionDescription ? parseLocalized(row.suggestionDescription, locale) : "";
      return {
        id: row.id, kind: "suggestion", postId: null, createdAt: row.createdAt.toISOString(), authorName: null, authorAvatarUrl: null,
        text: description ? `${title}\n${description}` : title, imageUrl: video?.src ?? null, mediaType: video ? "video" : null,
      };
    });
  });
}

/** Saves or unsaves a suggestion by copying its stored title and description; false if it is not the farmer's. */
export async function setSuggestionSaved(userId: string, suggestionId: string, saved: boolean): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const tip = VIDEO_TIPS.find((v) => v.id === suggestionId);
    const guide = CROP_GUIDES.find((g) => g.id === suggestionId);
    const suggestion = tip
      ? { title: videoTipTitle(tip), description: videoTipCaption(tip) }
      : guide
      // The saved copy keeps the season summary (the column holds 500 characters); the full guide is in Suggestions.
      ? { title: JSON.stringify(guide.title), description: JSON.stringify(guide.summary) }
      : await tx.aiSuggestion.findFirst({ where: { id: suggestionId, userId }, select: { title: true, description: true } });
    if (!suggestion) return false;
    if (saved) {
      await tx.savedItem.createMany({
        data: [{ userId, suggestionTitle: suggestion.title, suggestionDescription: suggestion.description }],
        skipDuplicates: true,
      });
    } else {
      await tx.savedItem.deleteMany({ where: { userId, suggestionTitle: suggestion.title } });
    }
    return true;
  });
}

/** Saves or unsaves a community post; false if the post does not exist. */
export async function setPostSaved(userId: string, postId: string, saved: boolean): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    if ((await tx.communityPost.count({ where: { id: postId } })) !== 1) return false;
    if (saved) await tx.savedItem.createMany({ data: [{ userId, postId }], skipDuplicates: true });
    else await tx.savedItem.deleteMany({ where: { userId, postId } });
    return true;
  });
}

/** Removes one of the farmer's saved items by its own id; false if it was not theirs. */
export async function removeSavedItem(userId: string, savedId: string): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => (await tx.savedItem.deleteMany({ where: { id: savedId, userId } })).count === 1);
}
