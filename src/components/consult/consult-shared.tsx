"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loadThreadAction, sendThreadMessageAction } from "@/app/[locale]/consult-actions";
import type { ThreadDetail } from "@/server/consult/consult";
import { MicField } from "@/components/voice/voice";

/** All consultation times and dates are shown in Asia/Dhaka, whatever the device time zone is. */
export const DHAKA_TIME_ZONE = "Asia/Dhaka";
export const overlayClass = "fixed inset-0 z-50 bg-black/45 backdrop-blur-sm";

export function formatDhaka(iso: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { timeZone: DHAKA_TIME_ZONE, ...options }).format(new Date(iso));
}

/** Dhaka calendar date as YYYY-MM-DD, used to group bookings by day. */
export function dhakaDateKey(iso: string | number | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: DHAKA_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(iso));
}

export function formatDhakaTime(iso: string, locale: string): string {
  return formatDhaka(iso, locale, { hour: "numeric", minute: "2-digit" });
}

export function formatDhakaDay(iso: string, locale: string): string {
  return formatDhaka(iso, locale, { weekday: "short", day: "numeric", month: "short" });
}

/** Bottom sheet for one chat. Loads on open and after each send; there is no realtime push. */
export function ChatSheet({
  threadId,
  title,
  onClose,
}: {
  threadId: string;
  title: string;
  onClose: () => void;
}) {
  const t = useTranslations("consult");
  const locale = useLocale();
  const draftId = useId();
  const [thread, setThread] = useState<ThreadDetail | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "failed" | "missing">("loading");
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  const [sending, startSend] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);

  const reload = async () => {
    const res = await loadThreadAction(threadId);
    if (!res.ok) return setLoadState("failed");
    if (!res.data) return setLoadState("missing");
    setThread(res.data);
    setLoadState("ready");
  };

  useEffect(() => {
    let active = true;
    loadThreadAction(threadId).then((res) => {
      if (!active) return;
      if (!res.ok) setLoadState("failed");
      else if (!res.data) setLoadState("missing");
      else {
        setThread(res.data);
        setLoadState("ready");
      }
    });
    return () => {
      active = false;
    };
  }, [threadId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [thread]);

  function choosePhoto(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) return setNotice(t("photoInvalid"));
    setNotice("");
    setPhoto({ file, url: URL.createObjectURL(file) });
  }

  function send() {
    const body = draft.trim();
    if (!body && !photo) return;
    startSend(async () => {
      let form: FormData | undefined;
      if (photo) { form = new FormData(); form.set("image", photo.file); }
      const res = await sendThreadMessageAction(threadId, body, locale, form);
      if (res.ok) {
        setDraft("");
        setPhoto(null);
        setNotice("");
        await reload();
      } else {
        setNotice(res.message);
      }
    });
  }

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 flex h-[80vh] flex-col rounded-t-3xl border-t border-border bg-card p-5 shadow-2xl focus:outline-none sm:inset-x-auto sm:left-1/2 sm:w-[min(92vw,36rem)] sm:-translate-x-1/2 sm:rounded-3xl sm:border">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
            <div className="min-w-0">
              <DialogPrimitive.Title className="truncate text-lg font-semibold">{title}</DialogPrimitive.Title>
              {thread?.counterpart && (
                <DialogPrimitive.Description className="truncate text-sm text-muted-foreground">{thread.counterpart.phoneNumber}</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={t("close")}><X aria-hidden="true" /></Button>
            </DialogPrimitive.Close>
          </div>

          <div ref={listRef} className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1" aria-live="polite">
            {loadState === "loading" && <p className="text-sm text-muted-foreground">{t("loading")}</p>}
            {loadState === "failed" && <p className="text-sm text-destructive">{t("chatLoadFailed")}</p>}
            {loadState === "missing" && <p className="text-sm text-muted-foreground">{t("chatUnavailable")}</p>}
            {loadState === "ready" && thread?.messages.length === 0 && <p className="text-sm text-muted-foreground">{t("chatEmpty")}</p>}
            {thread?.messages.map((message) => (
              <div key={message.id} className={`flex ${message.isOwn ? "justify-end" : "justify-start"}`}>
                <p className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${message.isOwn ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                  {message.imageUrl && (
                    <a href={message.imageUrl} target="_blank" rel="noreferrer" className="mb-1.5 block">
                      {/* eslint-disable-next-line @next/next/no-img-element -- private, session-only image route */}
                      <img loading="lazy" decoding="async" src={message.imageUrl} alt={t("chatPhoto")} className="max-h-60 w-full rounded-xl object-cover" />
                    </a>
                  )}
                  {message.body}
                  <span className="mt-1 block text-[0.65rem]">{formatDhakaTime(message.createdAt, locale)}</span>
                </p>
              </div>
            ))}
          </div>

          {notice && <p role="status" className="mt-2 text-sm text-destructive">{notice}</p>}
          {photo && (
            <div className="mt-3 flex items-center gap-3 rounded-2xl bg-muted p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file */}
              <img src={photo.url} alt={t("chatPhoto")} className="size-14 rounded-xl object-cover" />
              <span className="min-w-0 flex-1 truncate text-sm">{photo.file.name}</span>
              <Button type="button" variant="ghost" size="icon" aria-label={t("photoRemove")} onClick={() => setPhoto(null)}><X aria-hidden="true" /></Button>
            </div>
          )}
          <form
            className="mt-3 flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true"
              onChange={(event) => { choosePhoto(event.target.files?.[0]); event.target.value = ""; }} />
            <button type="button" aria-label={t("photoAdd")} disabled={sending || loadState !== "ready"} onClick={() => photoInput.current?.click()}
              className="grid size-11 shrink-0 place-items-center rounded-full text-primary outline-none transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
              <ImagePlus aria-hidden="true" className="size-5" />
            </button>
            <label htmlFor={draftId} className="sr-only">{t("messageLabel")}</label>
            <MicField multiline className="min-w-0 flex-1"><textarea
              id={draftId}
              value={draft}
              maxLength={500}
              rows={2}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t("messagePlaceholder")}
              className="min-h-11 resize-none rounded-xl border border-input bg-field px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            /></MicField>
            <Button type="submit" disabled={sending || (!draft.trim() && !photo) || loadState !== "ready"}>
              {sending ? t("sending") : t("send")}
            </Button>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
