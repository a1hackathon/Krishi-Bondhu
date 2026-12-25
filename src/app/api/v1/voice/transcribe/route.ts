import { transcribe } from "@/server/voice/voice";
import { voiceCaller, voiceFailure, voiceJson } from "../shared";

const MAX_BYTES = 4 * 1024 * 1024;

/** POST raw recorded audio, `?language=bn-BD|en-US`; returns `{ text }`. */
export async function POST(request: Request) {
  const caller = await voiceCaller(request);
  if (caller instanceof Response) return caller;
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return voiceJson(413, { error: "tooLong" });
  try {
    const audio = Buffer.from(await request.arrayBuffer());
    if (audio.length > MAX_BYTES) return voiceJson(413, { error: "tooLong" });
    const text = await transcribe(audio, new URL(request.url).searchParams.get("language") ?? "");
    return voiceJson(200, { text });
  } catch (error) {
    return voiceFailure(error, "Speech to text");
  }
}
