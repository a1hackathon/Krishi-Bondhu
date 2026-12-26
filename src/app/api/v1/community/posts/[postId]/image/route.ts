import { connection } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth/service";
import { loadPostImage } from "@/server/community/community";
import { logger } from "@/server/logger";
import { mediaResponse } from "@/server/media-response";

/** Serves a community post photo or video only to a signed-in Farmer who can read the post. */
export async function GET(request: Request, context: { params: Promise<{ postId: string }> }) {
  await connection();
  const { postId } = await context.params;
  const id = z.string().uuid().safeParse(postId);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const index = z.coerce.number().int().min(0).max(9).safeParse(new URL(request.url).searchParams.get("i") ?? 0);
  if (!id.success || !index.success) return new Response("Not found", { status: 404, headers });

  const user = await getCurrentUser();
  if (!user || (user.role !== "FARMER" && user.role !== "OFFICER")) return new Response("Not found", { status: 404, headers });

  try {
    const image = await loadPostImage(user.id, id.data, index.data);
    if (!image) return new Response("Not found", { status: 404, headers });
    // Stored media never changes after upload, so the browser keeps it; errors stay uncached.
    return mediaResponse(request, image.mime, image.data, { ...headers, "Cache-Control": "private, max-age=86400, immutable" });
  } catch (error) {
    logger.error("Failed to load community image.", { error: error instanceof Error ? error.message : "unknown" });
    return new Response("Unavailable", { status: 503, headers });
  }
}
