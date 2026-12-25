import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";
import { loadAuthors, summarize, type AuthorSummary } from "./community";

export type Conversation = { with: AuthorSummary; lastBody: string; lastAt: string; lastFromMe: boolean; unread: number };
export type DirectMessageItem = { id: string; body: string; createdAt: string; fromMe: boolean };

/** One row per person the caller has messaged with, newest conversation first. */
export async function listConversations(userId: string): Promise<Conversation[]> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const rows = await tx.$queryRaw<{ other: string; body: string; created_at: Date; from_me: boolean; unread: number }[]>`
      SELECT DISTINCT ON (other) other, body, created_at, from_me,
             (SELECT count(*)::integer FROM direct_messages u
              WHERE u."recipientId" = ${userId}::uuid AND u."senderId" = other AND u."readAt" IS NULL) AS unread
      FROM (
        SELECT CASE WHEN "senderId" = ${userId}::uuid THEN "recipientId" ELSE "senderId" END AS other,
               body, "createdAt" AS created_at, "senderId" = ${userId}::uuid AS from_me
        FROM direct_messages
      ) m
      ORDER BY other, created_at DESC`;
    rows.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
    const authors = await loadAuthors(tx, rows.map((r) => r.other));
    return rows.map((r) => ({
      with: summarize(authors.get(r.other)),
      lastBody: r.body,
      lastAt: r.created_at.toISOString(),
      lastFromMe: r.from_me,
      unread: r.unread,
    }));
  });
}

/** The latest 100 messages with one person, oldest first; marks the ones sent to the caller as read. */
export async function openThread(userId: string, otherId: string): Promise<{ with: AuthorSummary; messages: DirectMessageItem[] }> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const rows = await tx.directMessage.findMany({
      where: { OR: [{ senderId: userId, recipientId: otherId }, { senderId: otherId, recipientId: userId }] },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    await tx.directMessage.updateMany({ where: { senderId: otherId, recipientId: userId, readAt: null }, data: { readAt: new Date() } });
    const authors = await loadAuthors(tx, [otherId]);
    return {
      with: summarize(authors.get(otherId)),
      messages: rows.reverse().map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt.toISOString(), fromMe: m.senderId === userId })),
    };
  });
}

export async function sendDirectMessage(userId: string, recipientId: string, body: string): Promise<DirectMessageItem> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const m = await tx.directMessage.create({ data: { senderId: userId, recipientId, body } });
    return { id: m.id, body: m.body, createdAt: m.createdAt.toISOString(), fromMe: true };
  });
}
