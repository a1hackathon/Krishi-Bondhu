import { connection } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth/service";
import { loadPostImage } from "@/server/community/community";
import { logger } from "@/server/logger";

/** Serves a community post image only to a signed-in Farmer who can read the post. */
export async function GET(_request: Request, context: { params: Promise<{ postId: string }> }) {
  await connection();
  const { postId } = await context.params;
  const id = z.string().uuid().safeParse(postId);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!id.success) return new Response("Not found", { status: 404, headers });

  const user = await getCurrentUser();
  if (!user || user.role !== "FARMER") return new Response("Not found", { status: 404, headers });

  try {
    const image = await loadPostImage(user.id, id.data);
    if (!image) return new Response("Not found", { status: 404, headers });
    return new Response(new Uint8Array(image.data), {
      headers: { ...headers, "Content-Type": image.mime, "Content-Length": String(image.data.length) },
    });
  } catch (error) {
    logger.error("Failed to load community image.", { error: error instanceof Error ? error.message : "unknown" });
    return new Response("Unavailable", { status: 503, headers });
  }
}
