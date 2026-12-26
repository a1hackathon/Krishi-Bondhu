import { connection } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth/service";
import { loadAuthorAvatar } from "@/server/community/community";
import { logger } from "@/server/logger";
import { mediaResponse } from "@/server/media-response";

/** Serves a user's profile picture to a signed-in Farmer who may see that user as an author. */
export async function GET(request: Request, context: { params: Promise<{ userId: string }> }) {
  await connection();
  const { userId } = await context.params;
  const id = z.string().uuid().safeParse(userId);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!id.success) return new Response("Not found", { status: 404, headers });

  const user = await getCurrentUser();
  if (!user || (user.role !== "FARMER" && user.role !== "OFFICER")) return new Response("Not found", { status: 404, headers });

  try {
    const avatar = await loadAuthorAvatar(user.id, id.data);
    if (!avatar) return new Response("Not found", { status: 404, headers });
    // A new avatar keeps the same address, so the browser keeps it only briefly; errors stay uncached.
    return mediaResponse(request, avatar.mime, avatar.data, { ...headers, "Cache-Control": "private, max-age=300" });
  } catch (error) {
    logger.error("Failed to load profile picture.", { error: error instanceof Error ? error.message : "unknown" });
    return new Response("Unavailable", { status: 503, headers });
  }
}
