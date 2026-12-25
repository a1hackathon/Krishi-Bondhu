import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { withAuthRlsContext } from "@/server/auth/rls";
import { getFarmerShadowCopy } from "./shadow-copy";
import { generateAiReply, type AiResponse } from "./ai-provider";
import {
  PRE_SUGGESTED_PROMPTS,
  type ChatMessageItem,
  type ConversationDetail,
  type ConversationSummary,
} from "./ai-types";

export { PRE_SUGGESTED_PROMPTS };
export type { ChatMessageItem, ConversationDetail, ConversationSummary };

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export async function listFarmerConversations(userId: string): Promise<ConversationSummary[]> {
  const now = new Date();
  return withAuthRlsContext({ userId }, async (tx) => {
    const rows = await tx.aiConversation.findMany({
      where: {
        userId,
        expiresAt: { gt: now },
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
    }));
  });
}

export async function getFarmerConversation(
  userId: string,
  conversationId: string
): Promise<ConversationDetail | null> {
  const now = new Date();
  return withAuthRlsContext({ userId }, async (tx) => {
    const conv = await tx.aiConversation.findFirst({
      where: {
        id: conversationId,
        userId,
        expiresAt: { gt: now },
      },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          take: 100,
        },
      },
    });

    if (!conv) return null;

    return {
      id: conv.id,
      title: conv.title,
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.updatedAt.toISOString(),
      messages: conv.messages.map((m) => ({
        id: m.id,
        role: m.role as "user" | "assistant",
        content: m.content,
        options: Array.isArray(m.options) ? (m.options as string[]) : undefined,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  });
}

export async function deleteFarmerConversation(
  userId: string,
  conversationId: string
): Promise<boolean> {
  return withAuthRlsContext({ userId }, async (tx) => {
    const res = await tx.aiConversation.deleteMany({
      where: { id: conversationId, userId },
    });
    return res.count === 1;
  });
}

function generateTitleFromPrompt(prompt: string): string {
  const cleaned = prompt.trim().replace(/\s+/g, " ");
  if (cleaned.length <= 40) return cleaned;
  return cleaned.slice(0, 37) + "...";
}

function updateContextIncrementally(
  existingContext: string,
  userPrompt: string,
  aiContent: string
): string {
  const excerpt = aiContent.slice(0, 100).replace(/\n/g, " ");
  const line = `- Farmer inquired: "${userPrompt.slice(0, 80)}". Guidance given on: "${excerpt}".`;
  if (!existingContext) return line;
  const lines = existingContext.split("\n");
  if (lines.length > 8) {
    // Keep initial summary + latest 7 turns to bound context size
    return [lines[0], ...lines.slice(-6), line].join("\n");
  }
  return `${existingContext}\n${line}`;
}

export async function sendFarmerMessage(
  userId: string,
  input: {
    conversationId?: string;
    prompt: string;
    locale?: string;
    /** Read-only community post text, used only as initial context for a new chat. */
    contextNote?: string | null;
    /** A checked photo (data URL) for this message only; it is not stored, the message is marked with 📷. */
    image?: string;
  }
): Promise<{
  conversationId: string;
  conversationTitle: string;
  userMessage: ChatMessageItem;
  assistantMessage: ChatMessageItem;
}> {
  const prompt = input.prompt.trim();
  if (!prompt) {
    throw new Error("Prompt cannot be empty");
  }

  const shadowCopy = await getFarmerShadowCopy(userId);
  const now = new Date();

  return withAuthRlsContext({ userId }, async (tx) => {
    let conversationId = input.conversationId;
    let conversationTitle = "";
    let conversationContext = "";
    let recentMessages: Array<{ role: "user" | "assistant"; content: string }> = [];

    if (conversationId) {
      const existing = await tx.aiConversation.findFirst({
        where: { id: conversationId, userId, expiresAt: { gt: now } },
        include: {
          messages: {
            orderBy: { createdAt: "desc" },
            take: 4,
          },
        },
      });

      if (existing) {
        conversationTitle = existing.title;
        conversationContext = existing.context;
        recentMessages = existing.messages
          .reverse()
          .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
      } else {
        // Expired or not found: start fresh
        conversationId = undefined;
      }
    }

    if (!conversationId) {
      conversationTitle = generateTitleFromPrompt(prompt);
      // Initialize context with shadow copy key facts + initial inquiry topic
      const initialTopic = `Initial inquiry: "${prompt.slice(0, 100)}"${input.contextNote ? `\n${input.contextNote}` : ""}`;
      const conv = await tx.aiConversation.create({
        data: {
          userId,
          title: conversationTitle,
          context: initialTopic,
          expiresAt: new Date(Date.now() + SEVEN_DAYS_MS),
        },
      });
      conversationId = conv.id;
      conversationContext = initialTopic;
    }

    // Save user message
    const userRow = await tx.aiMessage.create({
      data: {
        conversationId,
        userId,
        role: "user",
        content: input.image ? `📷 ${prompt}` : prompt,
      },
    });

    const userMessage: ChatMessageItem = {
      id: userRow.id,
      role: "user",
      content: userRow.content,
      createdAt: userRow.createdAt.toISOString(),
    };

    // Generate AI response
    const aiResult: AiResponse = await generateAiReply({
      prompt,
      conversationContext,
      shadowCopy,
      recentMessages,
      locale: input.locale,
      image: input.image,
    });

    // Update conversation context incrementally
    const updatedContext = updateContextIncrementally(
      conversationContext,
      prompt,
      aiResult.content
    );

    // Save assistant message
    const assistantRow = await tx.aiMessage.create({
      data: {
        conversationId,
        userId,
        role: "assistant",
        content: aiResult.content,
        options: aiResult.options ? (aiResult.options as unknown as Prisma.InputJsonValue) : undefined,
      },
    });

    // Update conversation timestamp and context
    await tx.aiConversation.update({
      where: { id: conversationId },
      data: {
        updatedAt: new Date(),
        context: updatedContext,
      },
    });

    const assistantMessage: ChatMessageItem = {
      id: assistantRow.id,
      role: "assistant",
      content: assistantRow.content,
      options: aiResult.options,
      action: aiResult.action,
      createdAt: assistantRow.createdAt.toISOString(),
    };

    return {
      conversationId,
      conversationTitle,
      userMessage,
      assistantMessage,
    };
  });
}
