"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Phone, ShieldCheck, UserCheck, UserX, UserPlus } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import {
  addCommentAction,
  changeCommentAction,
  friendAction,
  loadAuthorContactAction,
  loadFriendStatusAction,
  loadCommentsAction,
  reportPostAction,
} from "@/app/[locale]/community-actions";
import type { AuthorContact, CommentItem } from "@/server/community/community";
import type { FriendStatus } from "@/server/community/social";
import { MicField } from "@/components/voice/voice";

const overlayClass = "fixed inset-0 z-50 bg-black/45 backdrop-blur-sm";

/** Bottom sheet listing a post's comments, newest last, with a composer. */
/** The comments of a post and the add-comment form; inline on a page or inside CommentsSheet. */
export function CommentsPanel({ postId, locale, onCountChange, inline = false }: { postId: string; locale: string; onCountChange: (delta: number) => void; inline?: boolean }) {
  const t = useTranslations("community");
  const common = useTranslations("farmer");
  const draftId = useId();
  const [comments, setComments] = useState<CommentItem[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, startSend] = useTransition();
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);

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
      const res = await addCommentAction(postId, text, locale, replyTo?.id);
      setStatus({ ok: res.ok, text: res.message });
      if (res.ok) {
        setDraft("");
        setReplyTo(null);
        onCountChange(1);
        reload();
      }
    });
  };

  const saveEdit = () => {
    if (!editing || !editing.text.trim()) return;
    startSend(async () => {
      const res = await changeCommentAction(editing.id, editing.text.trim(), locale);
      setStatus({ ok: res.ok, text: res.message });
      if (res.ok) { setEditing(null); reload(); }
    });
  };
  const remove = (comment: CommentItem) => {
    if (!window.confirm(t("deleteCommentConfirm"))) return;
    const removed = 1 + (comments ?? []).filter((c) => c.parentId === comment.id).length;
    startSend(async () => {
      const res = await changeCommentAction(comment.id, null, locale);
      setStatus({ ok: res.ok, text: res.message });
      if (res.ok) { onCountChange(-removed); reload(); }
    });
  };
  const linkButton = "rounded px-1 py-1 text-xs font-semibold text-muted-foreground outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring";
  const renderComment = (comment: CommentItem) => (
    <div className="rounded-2xl bg-muted p-3">
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        {comment.author.fullName}
        {comment.author.isExpert && (
          <span className="rounded-full bg-success-soft px-2 py-0.5 text-[0.65rem] font-semibold text-success">{t("expert")}</span>
        )}
        {comment.editedAt && <span className="text-xs font-normal text-muted-foreground">· {t("commentEdited")}</span>}
      </p>
      {editing?.id === comment.id ? (
        <div className="mt-2 space-y-2">
          <textarea aria-label={t("editComment")} value={editing.text} onChange={(e) => setEditing({ id: comment.id, text: e.target.value })} maxLength={300} rows={2}
            className="w-full resize-none rounded-xl border border-input bg-field p-2 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>{common("cancel")}</Button>
            <Button type="button" size="sm" disabled={sending || !editing.text.trim()} onClick={saveEdit}>{common("save")}</Button>
          </div>
        </div>
      ) : (
        <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{comment.body}</p>
      )}
      <div className="mt-1 flex gap-2">
        <button type="button" className={linkButton} onClick={() => { setReplyTo(comment); draftRef.current?.focus(); }}>{t("reply")}</button>
        {comment.isOwn && <button type="button" className={linkButton} onClick={() => setEditing({ id: comment.id, text: comment.body })}>{t("editComment")}</button>}
        {comment.isOwn && <button type="button" className={`${linkButton} hover:text-destructive`} onClick={() => remove(comment)}>{t("deleteComment")}</button>}
      </div>
    </div>
  );

  return (
    <>
          <div className={inline ? "space-y-3" : "mt-3 min-h-24 flex-1 space-y-3 overflow-y-auto pr-1"}>
            {!comments && !loadFailed && <div className="h-16 animate-pulse rounded-xl bg-muted" />}
            {loadFailed && (
              <div className="rounded-xl border border-destructive/20 bg-destructive-soft p-4 text-center text-sm text-destructive">
                <p>{t("unavailable")}</p>
                <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => { setLoadFailed(false); reload(); }}>
                  {t("retry")}
                </Button>
              </div>
            )}
            {comments && comments.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("noComments")}</p>
            )}
            {comments?.filter((c) => !c.parentId).map((comment) => (
              <div key={comment.id} className="space-y-2">
                {renderComment(comment)}
                {comments.filter((reply) => reply.parentId === comment.id).map((reply) => (
                  <div key={reply.id} className="ml-6 border-l-2 border-border pl-3">{renderComment(reply)}</div>
                ))}
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-2 border-t border-border pt-4">
            <label htmlFor={draftId} className="sr-only">{t("commentPlaceholder")}</label>
            {replyTo && (
              <p className="flex items-center justify-between gap-2 rounded-xl bg-primary-soft px-3 py-1.5 text-xs font-medium text-primary">
                {t("replyingTo", { name: replyTo.author.fullName })}
                <button type="button" aria-label={t("cancelReply")} onClick={() => setReplyTo(null)} className="rounded-full p-1 outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring">✕</button>
              </p>
            )}
            <MicField multiline><textarea
              ref={draftRef}
              id={draftId}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={300}
              rows={2}
              placeholder={replyTo ? t("replyPlaceholder") : t("commentPlaceholder")}
              className="w-full resize-none rounded-xl border border-input bg-field p-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
            /></MicField>
            {status && (
              <p role="status" className={`text-xs font-medium ${status.ok ? "text-success" : "text-destructive"}`}>{status.text}</p>
            )}
            <div className="flex justify-end">
              <Button type="submit" disabled={sending || !draft.trim()}>
                {sending ? common("saving") : t("addComment")}
              </Button>
            </div>
          </form>
    </>
  );
}

export function CommentsSheet({ postId, locale, onClose, onCountChange }: { postId: string; locale: string; onClose: () => void; onCountChange: (delta: number) => void }) {
  const t = useTranslations("community");
  const common = useTranslations("farmer");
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
          <CommentsPanel postId={postId} locale={locale} onCountChange={onCountChange} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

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
              <MicField multiline className="mt-1.5"><textarea
                id={reasonId}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                rows={3}
                className="w-full resize-none rounded-xl border border-input bg-field p-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
              /></MicField>
            </div>
            {status && (
              <p role="status" className="rounded-xl bg-destructive-soft px-4 py-2.5 text-xs font-medium text-destructive">{status.text}</p>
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
                <div className="flex items-start gap-3">
                <p className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-base font-semibold">
                  {contact.fullName}
                  {contact.isExpert && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                      {t("expert")}
                    </span>
                  )}
                </p>
                {!contact.isExpert && <FriendButton userId={contact.id} />}
                </div>
                <p className="text-sm text-muted-foreground">{contact.isExpert ? t("expert") : t("farmer")}</p>
                <div className="flex items-center gap-3 rounded-2xl bg-muted p-4">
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

/** "Add friend" on a farmer's profile; follows the request through sent, accept and friends. */
export function FriendButton({ userId }: { userId: string }) {
  const t = useTranslations("community");
  const [status, setStatus] = useState<FriendStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    loadFriendStatusAction(userId).then((res) => {
      if (active && res.ok) setStatus(res.data);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  if (!status || status === "self") return null;
  const run = (op: "add" | "accept" | "remove") =>
    startTransition(async () => {
      const res = await friendAction(userId, op);
      setFailed(!res.ok);
      if (res.ok) setStatus(res.data);
    });

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      {status === "none" && (
        <Button type="button" size="sm" disabled={pending} onClick={() => run("add")}>
          <UserPlus aria-hidden="true" className="size-4" />
          {t("addFriend")}
        </Button>
      )}
      {status === "outgoing" && (
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-primary">{t("requestSent")}</span>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run("remove")}>
            <UserX aria-hidden="true" className="size-4" />
            {t("cancelRequestShort")}
          </Button>
        </div>
      )}
      {status === "incoming" && (
        <Button type="button" size="sm" disabled={pending} onClick={() => run("accept")}>
          <UserCheck aria-hidden="true" className="size-4" />
          {t("acceptFriend")}
        </Button>
      )}
      {status === "friends" && (
        <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-sm font-medium text-primary">
          <UserCheck aria-hidden="true" className="size-4" />
          {t("friends")}
        </span>
      )}
      {failed && <p role="alert" className="text-xs text-destructive">{t("friendFailed")}</p>}
    </div>
  );
}

/** Accept / Decline under a friend-request notification. */
export function FriendRequestButtons({ requesterId }: { requesterId: string }) {
  const t = useTranslations("community");
  const [result, setResult] = useState<"accepted" | "declined" | "failed" | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (op: "accept" | "decline") =>
    startTransition(async () => {
      const res = await friendAction(requesterId, op);
      setResult(res.ok ? (op === "accept" ? "accepted" : "declined") : "failed");
    });
  if (result === "accepted") return <p className="mt-2 text-xs font-semibold text-primary">{t("nowFriends")}</p>;
  if (result === "declined") return <p className="mt-2 text-xs text-muted-foreground">{t("requestDeclined")}</p>;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" disabled={pending} onClick={() => run("accept")}>{t("acceptFriend")}</Button>
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run("decline")}>{t("declineFriend")}</Button>
      {result === "failed" && <p role="alert" className="text-xs text-destructive">{t("friendFailed")}</p>}
    </div>
  );
}
