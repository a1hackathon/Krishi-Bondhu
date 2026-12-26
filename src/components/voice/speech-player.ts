"use client";

/**
 * One text-to-speech player for the whole app, so only one thing is read aloud at a time.
 * Plays 16-bit mono PCM from /api/v1/voice/speak while the server is still making it (ported from the voice demo).
 */

export type SpeechState = { status: "idle" | "loading" | "playing"; id: string | null; error: string | null };
export type VoiceGender = "female" | "male";

const SAMPLE_RATE = 24_000;
const BUFFER_SECONDS = 0.3; // hides small delays while audio is still arriving
export const MAX_SPEECH_CHARACTERS = 2000;
const GENDER_KEY = "krishi-voice";

let state: SpeechState = { status: "idle", id: null, error: null };
const listeners = new Set<() => void>();
let current: { request: AbortController; context: AudioContext; onEnd?: () => void } | null = null;

function set(next: Partial<SpeechState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

export const speechStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  get: () => state,
  idle: { status: "idle", id: null, error: null } as SpeechState,
};

export function voiceGender(): VoiceGender {
  try { return localStorage.getItem(GENDER_KEY) === "male" ? "male" : "female"; } catch { return "female"; }
}
export function setVoiceGender(gender: VoiceGender) {
  try { localStorage.setItem(GENDER_KEY, gender); } catch { /* private mode: keep the default */ }
  listeners.forEach((listener) => listener());
}

/** Stops whatever is being read. */
export function stopSpeaking() {
  const job = current;
  current = null;
  if (!job) return;
  job.request.abort();
  void job.context.close().catch(() => {});
  set({ status: "idle", id: null });
  job.onEnd?.();
}

/**
 * Reads `text` aloud; `id` names what is being read (a message or widget) so its button can show Stop.
 * Calling it again with the same id while that is reading stops it instead.
 * `widget` (the app language) asks the server to make a card's short text into full sentences first.
 */
export async function speakText(text: string, id: string, options: { onEnd?: () => void; errorText: string; widget?: "bn" | "en" }) {
  const sameAsNow = state.id === id && state.status !== "idle";
  stopSpeaking();
  if (sameAsNow) return;
  const words = text.replace(/\s+/g, " ").trim().slice(0, MAX_SPEECH_CHARACTERS);
  if (!/[\p{L}\p{N}]/u.test(words)) return;

  // Made inside the tap, so the browser lets it play.
  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
  const job = { request: new AbortController(), context, onEnd: options.onEnd };
  current = job;
  set({ status: "loading", id, error: null });

  let endsAt = 0;
  let pending = 0;
  let streamDone = false;
  let leftover: Uint8Array | null = null;
  const finishIfDone = () => {
    if (current === job && streamDone && pending === 0) stopSpeaking();
  };
  const play = (bytes: Uint8Array) => {
    const samples = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
    const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) channel[i] = samples[i] / 32768;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    if (endsAt < context.currentTime) endsAt = context.currentTime + BUFFER_SECONDS;
    source.start(endsAt);
    endsAt += buffer.duration;
    pending += 1;
    source.onended = () => { pending -= 1; finishIfDone(); };
    if (state.status === "loading") set({ status: "playing" });
  };

  try {
    const response = await fetch("/api/v1/voice/speak", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: words, voice: voiceGender(), widget: options.widget }),
      signal: job.request.signal,
    });
    if (!response.ok || !response.body) throw new Error("speak failed");
    const reader = response.body.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done || current !== job) break;
      // Samples are 2 bytes; a network chunk can end halfway through one.
      let bytes = value;
      if (leftover) { bytes = new Uint8Array(leftover.length + value.length); bytes.set(leftover); bytes.set(value, leftover.length); leftover = null; }
      if (bytes.length % 2) { leftover = bytes.slice(-1); bytes = bytes.slice(0, -1); }
      if (bytes.length) play(bytes.slice());
    }
    streamDone = true;
    finishIfDone();
  } catch {
    if (current !== job) return; // stopped on purpose
    stopSpeaking();
    set({ error: options.errorText });
    window.setTimeout(() => { if (state.error === options.errorText) set({ error: null }); }, 4000);
  }
}

/** The text a person sees in an element, in reading order, without hidden parts, button labels or parts marked data-no-read. */
export function visibleText(element: HTMLElement): string {
  const lines: string[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      // Button labels ("Mark done", "See all") are actions, not content; read as content they mislead the rewrite.
      if (!parent || parent.closest('[aria-hidden="true"], [data-no-read], script, style, button:not([data-read-through])')) return NodeFilter.FILTER_REJECT;
      return node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  while (walker.nextNode()) lines.push(walker.currentNode.textContent!.trim());
  return lines.join("\n");
}
