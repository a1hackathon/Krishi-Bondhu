import { checkSpeech, speak, spokenSentences } from "@/server/voice/voice";
import { voiceCaller, voiceFailure } from "../shared";

/** POST `{ text, voice: "female" | "male", widget?: "bn" | "en" }` (widget: make the card text into sentences first); streams 16-bit mono PCM at 24 kHz while it is made. */
export async function POST(request: Request) {
  const caller = await voiceCaller(request);
  if (caller instanceof Response) return caller;
  try {
    const body = await request.json().catch(() => null);
    const { text, voiceName } = checkSpeech(body?.text, body?.voice);
    const widget = body?.widget === "bn" || body?.widget === "en" ? body.widget : null;
    const words = widget ? await spokenSentences(text, widget) : text;
    const audio = speak(words, voiceName, request.signal);
    // The first chunk is awaited here, so a failure before any audio still answers as JSON.
    const first = await audio.next();
    if (first.done) return request.signal.aborted ? new Response(null, { status: 499 }) : voiceFailure(new Error("no audio"), "Text to speech");
    const stream = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array(first.value)); },
      async pull(controller) {
        try {
          const next = await audio.next();
          if (next.done) controller.close();
          else controller.enqueue(new Uint8Array(next.value));
        } catch {
          controller.error(new Error("voice stopped"));
        }
      },
      cancel() { void audio.return(undefined); },
    });
    return new Response(stream, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
  } catch (error) {
    return voiceFailure(error, "Text to speech");
  }
}
