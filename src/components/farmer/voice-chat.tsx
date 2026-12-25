"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Bot, LoaderCircle, Mic, Square } from "lucide-react";
import { Markdown } from "@/components/farmer/markdown";
import { useSpeak, useSpeech, useSpeechToText } from "@/components/voice/voice";
import { setVoiceGender, voiceGender, type VoiceGender } from "@/components/voice/speech-player";
import type { ChatMessageItem } from "@/server/farmer/ai-types";

/** Markdown reply as plain words, for copying and reading aloud. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+])\s+/gm, "")
    .replace(/[*_`~]+/g, "")
    .trim();
}

/**
 * Krishi AI's voice chat: tap the mic and speak, the words become text and go to Krishi AI,
 * and the reply is read aloud. It shares the conversation with the text chat.
 */
export function VoiceChat({ messages, sending, error, onAsk }: {
  messages: ChatMessageItem[];
  sending: boolean;
  error: string;
  onAsk: (text: string) => void;
}) {
  const t = useTranslations("assistant");
  const v = useTranslations("voice");
  const speak = useSpeak();
  const speech = useSpeech();
  const [gender, setGender] = useState<VoiceGender>(voiceGender);
  // Set when the farmer asks; the next reply after it is read aloud.
  const askedAt = useRef<number | null>(null);
  const { status, seconds, error: micError, start, stop, cancel } = useSpeechToText((text) => {
    askedAt.current = messages.length;
    onAsk(text);
  });

  const lastReply = [...messages].reverse().find((m) => m.role === "assistant" && !m.id.startsWith("temp-"));
  const lastAsked = [...messages].reverse().find((m) => m.role === "user");
  const speaking = speech.id === `voice-${lastReply?.id}` && speech.status !== "idle";

  useEffect(() => {
    if (sending || askedAt.current === null || !lastReply) return;
    if (messages.length <= askedAt.current) return;
    askedAt.current = null;
    void speak(plainText(lastReply.content), `voice-${lastReply.id}`);
  }, [messages, sending, lastReply, speak]);

  const recording = status === "recording";
  const hearing = status === "starting" || status === "transcribing";
  const state = recording ? "voiceListening" : hearing ? "voiceHearing" : sending ? "voiceThinking" : speaking ? "voiceSpeaking" : "voiceTapToTalk";

  function tap() {
    if (recording) return stop();
    if (hearing) return cancel();
    if (speaking) return speak("", `voice-${lastReply?.id}`); // the same id stops it
    if (sending) return;
    void start();
  }

  function chooseGender(next: VoiceGender) {
    setVoiceGender(next);
    setGender(next);
  }

  return (
    <section aria-label={t("voiceChat")} className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {!lastAsked && <p className="pt-6 text-center text-sm text-muted-foreground">{t("voiceIntro")}</p>}
        {lastAsked && (
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-none bg-primary px-4 py-3 text-sm text-primary-foreground">
            <p className="whitespace-pre-line">{lastAsked.content}</p>
          </div>
        )}
        {lastReply && lastAsked && messages.indexOf(lastReply) > messages.indexOf(lastAsked) && (
          <div className="flex gap-3">
            <div className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><Bot aria-hidden="true" className="size-4" /></div>
            <div className="min-w-0 flex-1 rounded-2xl rounded-tl-none border border-border bg-card px-4 py-3 text-sm shadow-sm"><Markdown text={lastReply.content} /></div>
          </div>
        )}
        {(error || micError) && <p role="alert" className="rounded-xl bg-destructive-soft p-3 text-center text-xs text-destructive">{micError || error}</p>}
      </div>

      <div className="flex flex-col items-center gap-3 border-t border-border px-4 pb-5 pt-4">
        <p role="status" className="text-sm font-medium text-muted-foreground">
          {t(state)}{recording ? ` · ${seconds}s` : ""}
        </p>
        <button
          type="button"
          onClick={tap}
          disabled={sending && !speaking}
          aria-label={recording ? v("stopRecording") : speaking ? v("stop") : v("speak")}
          aria-pressed={recording}
          className={`grid size-20 place-items-center rounded-full shadow-lg outline-none transition focus-visible:ring-4 focus-visible:ring-ring/40 disabled:opacity-60 ${recording ? "bg-destructive text-white animate-pulse" : "bg-primary text-primary-foreground hover:opacity-90"}`}
        >
          {hearing || (sending && !speaking) ? <LoaderCircle aria-hidden="true" className="size-8 animate-spin" />
            : recording || speaking ? <Square aria-hidden="true" className="size-7 fill-current" />
            : <Mic aria-hidden="true" className="size-9" />}
        </button>
        <div role="group" aria-label={v("voice")} className="flex rounded-full bg-muted p-1 text-xs font-semibold">
          {(["female", "male"] as const).map((g) => (
            <button key={g} type="button" aria-pressed={gender === g} onClick={() => chooseGender(g)}
              className={`rounded-full px-4 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring ${gender === g ? "bg-background text-primary shadow-sm" : "text-muted-foreground"}`}>
              {v(g)}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
