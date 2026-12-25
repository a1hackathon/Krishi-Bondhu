import "server-only";

import { getCurrentUser } from "@/server/auth/service";
import { isSameOriginMutation } from "@/server/auth/csrf";
import { consumeRateLimit } from "@/server/auth/rate-limit";
import { logger } from "@/server/logger";
import { VoiceError } from "@/server/voice/voice";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export const voiceJson = (status: number, body: object) => Response.json(body, { status, headers });

/** A signed-in user (Krishi Doctors share the chat and search fields), from this site, within 120 voice requests per 10 minutes; otherwise the error response. */
export async function voiceCaller(request: Request): Promise<{ id: string } | Response> {
  if (!isSameOriginMutation(request)) return voiceJson(403, { error: "origin" });
  const user = await getCurrentUser();
  if (!user) return voiceJson(401, { error: "session" });
  const limit = await consumeRateLimit("voice", user.id, 120, 600);
  if (!limit.allowed) return voiceJson(429, { error: "busy" });
  return user;
}

/** The error as `{ error: code }`; details are logged by kind only, never the farmer's words. */
export function voiceFailure(error: unknown, what: string): Response {
  if (error instanceof VoiceError) {
    if (error.status >= 500) logger.error(`${what} failed.`, { error: error.code });
    return voiceJson(error.status, { error: error.code });
  }
  logger.error(`${what} failed.`, { error: error instanceof Error ? error.name : "unknown" });
  return voiceJson(500, { error: "failed" });
}
