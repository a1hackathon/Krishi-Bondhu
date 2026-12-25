"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { createCommunityPostAction, type CommunityActionState } from "@/app/[locale]/community-actions";
import { MicField } from "@/components/voice/voice";

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm"];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 4 * 1024 * 1024;

/** New post dialog: text (up to 500 characters), a photo or video, or both. */
export function ComposeDialog({
  locale,
  initialFile = null,
  initialBody = "",
  onClose,
  onPosted,
}: {
  locale: string;
  /** A photo or video picked before the dialog opened; the text then becomes an optional caption. */
  initialFile?: File | null;
  /** Text to start with, from Krishi AI. */
  initialBody?: string;
  onClose: () => void;
  onPosted: (message: string) => void;
}) {
  const t = useTranslations("community");
  const common = useTranslations("farmer");
  const [body, setBody] = useState(initialBody);
  // The chosen file and its preview URL; the URL is made on choice (not in render) so StrictMode cannot revoke it early.
  const [chosen, setChosen] = useState<{ file: File; url: string } | null>(() => initialFile && { file: initialFile, url: URL.createObjectURL(initialFile) });
  const file = chosen?.file ?? null;
  const preview = chosen?.url ?? null;
  const setFile = (next: File | null) => {
    if (chosen) URL.revokeObjectURL(chosen.url);
    setChosen(next && { file: next, url: URL.createObjectURL(next) });
  };
  const [fileError, setFileError] = useState<string | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, startSend] = useTransition();

  // shortcut: the last preview URL is not revoked when the dialog closes; the browser frees it with the page.

  const trimmed = body.trim();

  const handleFile = (selected: File | null) => {
    setFileError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    const isVideo = ALLOWED_VIDEO_TYPES.includes(selected.type);
    if (!(isVideo || ALLOWED_IMAGE_TYPES.includes(selected.type)) || selected.size > (isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
      setFile(null);
      setFileError(t("photoHelp"));
      return;
    }
    setFile(selected);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed && !file) return;
    const form = new FormData();
    form.set("body", trimmed);
    form.set("locale", locale);
    if (file) form.set("image", file);
    startSend(async () => {
      const res: CommunityActionState = await createCommunityPostAction({ ok: false, message: "" }, form);
      if (res.ok) {
        onPosted(res.message);
      } else {
        setStatus({ ok: false, text: res.message });
      }
    });
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(92vw,32rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
            <div>
              <DialogPrimitive.Title className="text-lg font-semibold">{t("composeTitle")}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="mt-1 text-xs text-muted-foreground">{t("composeHelp")}</DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label={common("close")}>✕</Button>
            </DialogPrimitive.Close>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label htmlFor="community-post-body" className="block text-xs font-medium">{t("postBody")}</label>
              <MicField multiline className="mt-1.5"><textarea
                id="community-post-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={500}
                rows={5}
                className="w-full resize-none rounded-xl border border-input bg-field p-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
              /></MicField>
              <p className="mt-1 flex justify-between text-[0.7rem] text-muted-foreground">
                <span>{t("postBodyHelp")}</span>
                <span>{body.length}/500</span>
              </p>
            </div>

            <div>
              <label htmlFor="community-post-image" className="block text-xs font-medium">{t("photo")}</label>
              <input
                id="community-post-image"
                hidden={!!preview}
                type="file"
                accept={[...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES].join(",")}
                onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:py-2 file:text-primary"
              />
              <p className="mt-1 text-[0.7rem] text-muted-foreground">{t("photoHelp")}</p>
              {fileError && <p role="alert" className="mt-1 text-xs text-destructive">{fileError}</p>}
              {preview && (
                <div className="mt-3 space-y-2">
                  {/* Local preview of the chosen file; next/image does not apply to blob URLs. */}
                  {file?.type.startsWith("video/") ? (
                    <video src={preview} controls playsInline className="max-h-72 w-full rounded-xl border border-border bg-black" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={preview} alt="" className="max-h-72 w-full rounded-xl border border-border object-cover" />
                  )}
                  <Button type="button" variant="outline" size="sm" onClick={() => handleFile(null)}>{t("removePhoto")}</Button>
                </div>
              )}
            </div>

            {status && (
              <p role="status" className="rounded-xl bg-destructive-soft px-4 py-2.5 text-xs font-medium text-destructive">{status.text}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="outline" disabled={sending}>{common("cancel")}</Button>
              </DialogPrimitive.Close>
              <Button type="submit" disabled={sending || (!trimmed && !file)}>
                {sending ? common("saving") : t("publish")}
              </Button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
