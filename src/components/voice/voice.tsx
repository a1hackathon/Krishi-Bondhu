"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LoaderCircle, Mic, Square, Volume2 } from "lucide-react";
import { speakText, speechStore, stopSpeaking, visibleText } from "./speech-player";

export const MAX_RECORDING_SECONDS = 60;
const TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];

/** Text-style icon button: no fill, the icon in the theme colour. */
export const textIconButton = "grid size-10 shrink-0 place-items-center rounded-full text-primary outline-none transition-colors hover:bg-primary/10 focus-visible:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

export function useSpeech() {
  return useSyncExternalStore(speechStore.subscribe, speechStore.get, () => speechStore.idle);
}

/** Speaks text in the app's language; the same id again stops it. */
export function useSpeak() {
  const t = useTranslations("voice");
  return useCallback((text: string, id: string, onEnd?: () => void) => speakText(text, id, { onEnd, errorText: t("speakFailed") }), [t]);
}

// The last tap on a readable widget, to spot a second tap on the same one.
let lastTap = { id: "", at: 0 };
const DOUBLE_TAP_MS = 400;

/**
 * Double tap (or double click) a widget to hear its text in the app's language; double tap again to stop.
 * Returns props for a widget's root element: `{...read("alert-12")}`. Taps on controls inside it do not count,
 * except elements marked data-read-through (a list row's body button).
 */
export type ReadAloudProps = { "data-reading": "" | undefined; onClick: (event: MouseEvent<HTMLElement>) => void };

export function useReadAloud(): (id: string) => ReadAloudProps {
  const t = useTranslations("voice");
  const widget = useLocale() === "bn" ? "bn" : "en";
  const speech = useSpeech();
  return (id: string) => ({
    "data-reading": speech.id === id && speech.status !== "idle" ? "" : undefined,
    onClick: (event: MouseEvent<HTMLElement>) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, a[href], [role=button], button:not([data-read-through])")) return;
      const now = event.timeStamp;
      if (lastTap.id !== id || now - lastTap.at > DOUBLE_TAP_MS) {
        lastTap = { id, at: now };
        return;
      }
      lastTap = { id: "", at: 0 };
      window.getSelection()?.removeAllRanges(); // a double click selects a word
      void speakText(visibleText(event.currentTarget), id, { errorText: t("speakFailed"), widget });
    },
  });
}

/** A small bar while something is read aloud, with Stop; also shows a read-aloud error for a moment. */
export function ReadingBar() {
  const t = useTranslations("voice");
  const speech = useSpeech();
  const error = speech.error;
  if (speech.status === "idle" && !error) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 lg:bottom-6 lg:left-72">
      {speech.status === "idle" ? (
        <p className="rounded-full bg-destructive px-4 py-2 text-sm font-medium text-white shadow-lg">{error}</p>
      ) : (
        <div className="flex items-center gap-2 rounded-full bg-primary py-1 pl-4 pr-1 text-sm font-medium text-primary-foreground shadow-lg">
          {speech.status === "loading" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Volume2 aria-hidden="true" className="size-4" />}
          {t(speech.status === "loading" ? "preparing" : "reading")}
          <button type="button" onClick={stopSpeaking} className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 outline-none hover:bg-primary-foreground/25 focus-visible:ring-2 focus-visible:ring-primary-foreground">
            <Square aria-hidden="true" className="size-3.5 fill-current" />{t("stop")}
          </button>
        </div>
      )}
    </div>
  );
}

/** Speaker button for one piece of text, e.g. under a Krishi AI reply. */
export function SpeakButton({ text, id, className = textIconButton }: { text: string; id: string; className?: string }) {
  const t = useTranslations("voice");
  const speak = useSpeak();
  const speech = useSpeech();
  const mine = speech.id === id && speech.status !== "idle";
  return (
    <button type="button" aria-label={t(mine ? "stop" : "listen")} aria-pressed={mine} onClick={() => void speak(text, id)} className={className}>
      {mine && speech.status === "loading" ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : mine ? <Square aria-hidden="true" className="size-3.5 fill-current" /> : <Volume2 aria-hidden="true" className="size-4" />}
    </button>
  );
}

type RecordingStatus = "idle" | "starting" | "recording" | "transcribing";

/**
 * Records speech and turns it into text in the app's language. `onText` gets the words; nothing is sent by itself.
 * Ported from the voice demo's useSpeechToText.
 */
export function useSpeechToText(onText: (text: string) => void) {
  const t = useTranslations("voice");
  const locale = useLocale();
  const [status, setStatus] = useState<RecordingStatus>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const current = useRef<{ request: AbortController; recorder?: MediaRecorder; mic?: MediaStream; timer?: number } | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => { onTextRef.current = onText; });

  const release = (job: NonNullable<typeof current.current>) => {
    window.clearInterval(job.timer);
    job.mic?.getTracks().forEach((track) => track.stop());
  };
  const cancel = useCallback(() => {
    const job = current.current;
    current.current = null;
    if (!job) return;
    job.request.abort();
    if (job.recorder?.state === "recording") job.recorder.stop();
    release(job);
    setStatus("idle");
  }, []);
  useEffect(() => cancel, [cancel]);

  const start = useCallback(async () => {
    cancel();
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return setError(t("noRecorder"));
    stopSpeaking(); // do not record the app's own voice
    const job: NonNullable<typeof current.current> = { request: new AbortController() };
    current.current = job;
    const active = () => current.current === job;
    const fail = (message: string) => {
      if (!active()) return;
      release(job);
      current.current = null;
      setStatus("idle");
      setError(message);
    };
    setStatus("starting");
    try {
      job.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!active()) return release(job);
      const recorder = new MediaRecorder(job.mic, { mimeType: TYPES.find((type) => MediaRecorder.isTypeSupported(type)), audioBitsPerSecond: 32_000 });
      job.recorder = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        release(job);
        if (!active()) return;
        setStatus("transcribing");
        try {
          const response = await fetch(`/api/v1/voice/transcribe?language=${locale === "bn" ? "bn-BD" : "en-US"}`, {
            method: "POST",
            headers: { "content-type": "application/octet-stream" },
            body: new Blob(chunks, { type: recorder.mimeType }),
            signal: job.request.signal,
          });
          const body = await response.json().catch(() => ({}));
          if (!active()) return;
          if (!response.ok) return fail(t(response.status === 422 ? "noSpeech" : response.status === 429 ? "busy" : "hearFailed"));
          current.current = null;
          setStatus("idle");
          onTextRef.current(String(body.text ?? ""));
        } catch {
          fail(t("hearFailed"));
        }
      };
      recorder.start();
      setSeconds(0);
      setStatus("recording");
      const startedAt = Date.now();
      job.timer = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setSeconds(elapsed);
        if (elapsed >= MAX_RECORDING_SECONDS && recorder.state === "recording") recorder.stop();
      }, 250);
    } catch (e) {
      fail(t((e as Error).name === "NotAllowedError" ? "micBlocked" : (e as Error).name === "NotFoundError" ? "noMic" : "micFailed"));
    }
  }, [cancel, locale, t]);

  const stop = useCallback(() => {
    const recorder = current.current?.recorder;
    if (recorder?.state === "recording") recorder.stop();
  }, []);

  return { status, seconds, error, start, stop, cancel, clearError: () => setError("") };
}

/** Mic button: tap to speak, tap again to stop. The words go to `onText`. */
export function MicButton({ onText, className = textIconButton, showError = true }: { onText: (text: string) => void; className?: string; showError?: boolean }) {
  const t = useTranslations("voice");
  const { status, seconds, error, start, stop, cancel } = useSpeechToText(onText);
  const recording = status === "recording";
  const busy = status === "starting" || status === "transcribing";
  return (
    <>
      <button
        type="button"
        aria-label={t(recording ? "stopRecording" : busy ? "listening" : "speak")}
        aria-pressed={recording}
        onClick={() => (recording ? stop() : busy ? cancel() : void start())}
        className={`${className} ${recording ? "!bg-destructive !text-white" : ""}`}
      >
        {busy ? <LoaderCircle aria-hidden="true" className="size-5 animate-spin" /> : recording ? <Square aria-hidden="true" className="size-4 fill-current" /> : <Mic aria-hidden="true" className="size-5" />}
      </button>
      {recording && <span className="sr-only" role="status">{t("recordingFor", { seconds })}</span>}
      {showError && error && <span role="alert" className="absolute right-0 top-full z-10 mt-1 max-w-64 rounded-lg bg-destructive px-2.5 py-1.5 text-xs font-medium text-white shadow-md">{error}</span>}
    </>
  );
}

/** Puts spoken words into an input or textarea, after any text already there, as if typed (React sees the change). */
export function appendSpoken(field: HTMLInputElement | HTMLTextAreaElement | null, spoken: string) {
  if (!field || !spoken) return;
  const before = field.value.trimEnd();
  let next = before ? `${before} ${spoken}` : spoken;
  if (field.maxLength > 0) next = next.slice(0, field.maxLength);
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")?.set;
  setter?.call(field, next);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.focus();
}

/**
 * Wraps one text input or textarea and puts a mic button at its right side.
 * The field keeps its own styling; it gets room on the right for the button.
 */
export function MicField({ children, multiline = false, className = "" }: { children: ReactNode; multiline?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className={`relative [&>input]:w-full [&>input]:pr-12 [&>textarea]:w-full [&>textarea]:pr-12 ${className}`}>
      {children}
      <div className={`absolute right-1 ${multiline ? "bottom-1.5" : "top-1/2 -translate-y-1/2"}`}>
        <MicButton onText={(text) => appendSpoken(box.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input:not([type=file]), textarea") ?? null, text)} />
      </div>
    </div>
  );
}
