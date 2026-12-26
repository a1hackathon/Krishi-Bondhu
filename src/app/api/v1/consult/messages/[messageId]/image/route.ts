import { connection } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/server/auth/service";
import { loadThreadMessageImage } from "@/server/consult/consult";
import { logger } from "@/server/logger";
import { mediaResponse } from "@/server/media-response";

/** Serves a Krishi Doctor chat photo only to the farmer or Krishi Doctor in that chat. */
export async function GET(request: Request, context: { params: Promise<{ messageId: string }> }) {
  await connection();
  const { messageId } = await context.params;
  const id = z.string().uuid().safeParse(messageId);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!id.success) return new Response("Not found", { status: 404, headers });

  const user = await getCurrentUser();
  if (!user) return new Response("Not found", { status: 404, headers });

  try {
    const image = await loadThreadMessageImage(user.id, id.data);
    if (!image) return new Response("Not found", { status: 404, headers });
    return mediaResponse(request, image.mime, image.data, headers);
  } catch (error) {
    logger.error("Failed to load chat photo.", { error: error instanceof Error ? error.message : "unknown" });
    return new Response("Unavailable", { status: 503, headers });
  }
}
