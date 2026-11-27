"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Phone, ShieldCheck } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import {
  addCommentAction,
  loadAuthorContactAction,
  loadCommentsAction,
  reportPostAction,
} from "@/app/[locale]/community-actions";
import type { AuthorContact, CommentItem } from "@/server/community/community";

const overlayClass = "fixed inset-0 z-50 bg-black/45 backdrop-blur-sm";

/** Bottom sheet listing a post's comments, newest last, with a composer. */
export function CommentsSheet({
  postId,
  locale,
  onClose,
  onCommentAdded,
}: {
  postId: string;
  locale: string;
  onClose: () => void;
  onCommentAdded: () => void;
}) {
  const t = useTranslations("community");
  const common = useTranslations("farmer");
  const draftId = useId();
  const [comments, setComments] = useState<CommentItem[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, startSend] = useTransition();

  const reload = () => {
    loadCommentsAction(postId).then((res) => {
      if (res.ok) {
        setComments(res.data);
        setLoadFailed(false);
      } else {
        setLoadFailed(true);
      }
    });
  };

  useEffect(() => {
    let active = true;
    loadCommentsAction(postId).then((res) => {
      if (!active) return;
      if (res.ok) setComments(res.data);
      else setLoadFailed(true);
    });
    return () => {
      active = false;
    };
  }, [postId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    startSend(async () => {
      const res = await addCommentAction(postId, text, locale);
      setStatus({ ok: res.ok, text: res.message });
      if (res.ok) {
        setDraft("");
        onCommentAdded();
        reload();
      }
    });
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col rounded-t-3xl border-t border-border bg-card p-5 shadow-2xl focus:outline-none sm:inset-x-auto sm:left-1/2 sm:w-[min(92vw,34rem)] sm:-translate-x-1/2 sm:rounded-3xl sm:border">
          <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
            <DialogPrimitive.Title className="text-lg font-semibold">{t("commentsTitle")}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label={common("close")}>✕</Button>
            </DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Description className="sr-only">{t("commentsTitle")}</DialogPrimitive.Description>

          <div className="mt-3 min-h-24 flex-1 space-y-3 overflow-y-auto pr-1">
            {!comments && !loadFailed && <div className="h-16 animate-pulse rounded-xl bg-muted" />}
            {loadFailed && (
              <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-center text-sm text-destructive">
                <p>{t("unavailable")}</p>
                <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => { setLoadFailed(false); reload(); }}>
                  {t("retry")}
                </Button>
              </div>
            )}
            {comments && comments.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("noComments")}</p>
            )}
            {comments?.map((comment) => (
              <div key={comment.id} className="rounded-2xl bg-muted/60 p-3">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {comment.author.fullName}
                  {comment.author.isExpert && (
                    <span className="rounded-full bg-success/15 px-2 py-0.5 text-[0.65rem] font-semibold text-success">{t("expert")}</span>
                  )}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{comment.body}</p>
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-2 border-t border-border pt-4">
            <label htmlFor={draftId} className="sr-only">{t("commentPlaceholder")}</label>
            <textarea
              id={draftId}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={300}
              rows={2}
              placeholder={t("commentPlaceholder")}
              className="w-full resize-none rounded-xl border border-input bg-background p-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
            />
            {status && (
              <p role="status" className={`text-xs font-medium ${status.ok ? "text-success" : "text-destructive"}`}>{status.text}</p>
            )}
            <div className="flex justify-end">
              <Button type="submit" disabled={sending || !draft.trim()}>
                {sending ? common("saving") : t("addComment")}
              </Button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Asks for an optional reason and sends a single report for the post. */
export function ReportDialog({
  postId,
  locale,
  onClose,
  onReported,
}: {
  postId: string;
  locale: string;
  onClose: () => void;
  onReported: (message: string) => void;
}) {
  const t = useTranslations("community");
  const common = useTranslations("farmer");
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, startSend] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startSend(async () => {
      const res = await reportPostAction(postId, reason, locale);
      if (res.ok) {
        onReported(res.message);
      } else {
        setStatus({ ok: false, text: res.message });
      }
    });
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-border bg-card p-6 shadow-2xl focus:outline-none">
          <DialogPrimitive.Title className="text-lg font-semibold">{t("reportTitle")}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1 text-xs text-muted-foreground">{t("reportHelp")}</DialogPrimitive.Description>
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label htmlFor={reasonId} className="block text-xs font-medium">{t("reportReason")}</label>
              <textarea
                id={reasonId}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                rows={3}
                className="mt-1.5 w-full resize-none rounded-xl border border-input bg-background p-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
              />
            </div>
            {status && (
              <p role="status" className="rounded-xl bg-destructive/15 px-4 py-2.5 text-xs font-medium text-destructive">{status.text}</p>
            )}
            <div className="flex justify-end gap-2">
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="outline" disabled={sending}>{common("cancel")}</Button>
              </DialogPrimitive.Close>
              <Button type="submit" disabled={sending}>{sending ? common("saving") : t("submitReport")}</Button>
            </div>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Shows the author's name, role and phone number; phone is revealed only here. */
export function AuthorContactDialog({ authorId, onClose }: { authorId: string; onClose: () => void }) {
  const t = useTranslations("community");
  const [contact, setContact] = useState<AuthorContact | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadAuthorContactAction(authorId).then((res) => {
      if (!active) return;
      if (res.ok) setContact(res.data);
      else setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [authorId]);

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-border bg-card p-6 shadow-2xl focus:outline-none">
          <DialogPrimitive.Title className="text-lg font-semibold">{t("contactTitle")}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{t("contactTitle")}</DialogPrimitive.Description>
          <div className="mt-4">
            {!contact && !failed && <div className="h-16 animate-pulse rounded-xl bg-muted" />}
            {failed && <p className="text-sm text-destructive">{t("unavailable")}</p>}
            {contact && (
              <div className="space-y-3">
                <p className="flex flex-wrap items-center gap-2 text-base font-semibold">
                  {contact.fullName}
                  {contact.isExpert && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                      {t("expert")}
                    </span>
                  )}
                </p>
                <p className="text-sm text-muted-foreground">{contact.isExpert ? t("expert") : t("farmer")}</p>
                <div className="flex items-center gap-3 rounded-2xl bg-muted/60 p-4">
                  <Phone className="size-4 text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-muted-foreground">{t("phoneNumber")}</p>
                    <a href={`tel:${contact.phoneNumber}`} className="text-sm font-medium text-foreground underline-offset-4 hover:underline">
                      {contact.phoneNumber}
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="mt-6 flex justify-end">
            <DialogPrimitive.Close asChild>
              <Button variant="outline">✕</Button>
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
