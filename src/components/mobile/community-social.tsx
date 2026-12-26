"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MessageCircle, Search, SendHorizontal, UserRoundX } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  dismissFriendSuggestionAction, friendAction, loadConversationsAction, loadFriendSuggestionsAction, loadFriendsAction,
  openThreadAction, sendDirectMessageAction,
} from "@/app/[locale]/community-actions";
import type { AuthorSummary } from "@/server/community/community";
import type { Conversation, DirectMessageItem } from "@/server/community/messages";
import type { FriendSuggestion } from "@/server/community/social";
import { AuthorAvatar } from "@/components/farmer/author-avatar";
import { FriendRequestButtons } from "@/components/farmer/community-dialogs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BackBar, firstLetter } from "./community-ui";
import { messageTime } from "./short-time";
import { MicField } from "@/components/voice/voice";

/** Loads once on mount; null while loading, "failed" on error. */
function useLoad<T>(load: () => Promise<{ ok: true; data: T } | { ok: false }>): T | null | "failed" {
  const [state, setState] = useState<T | null | "failed">(null);
  useEffect(() => {
    let active = true;
    load().then((res) => { if (active) setState(res.ok ? res.data : "failed"); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per mount
  }, []);
  return state;
}

function ListSkeleton() {
  return <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}</div>;
}

function Failed() {
  const t = useTranslations("communityMobile");
  return <p className="px-6 py-12 text-center text-sm text-destructive">{t("loadFailed")}</p>;
}

/** A person: picture and bold name (opens the profile), an optional line under the name, and buttons on the right. */
function PersonRow({ person, detail, onOpen, children }: { person: AuthorSummary; detail?: string; onOpen: () => void; children?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <AuthorAvatar url={person.avatarUrl} fallback={firstLetter(person.fullName)} className="size-12 shrink-0 rounded-full bg-primary text-lg font-bold text-primary-foreground" />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{person.fullName}</span>
          {detail && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
        </span>
      </button>
      {children}
    </li>
  );
}

const sectionTitle = "px-4 pb-1 pt-4 text-sm font-semibold text-muted-foreground";

/** Friends tab: title, "Your Friends" chip, friend requests and people you may know. */
export function FriendsSection({ onOpenUser, onOpenFriends }: { onOpenUser: (id: string) => void; onOpenFriends: () => void }) {
  const t = useTranslations("communityMobile");
  const friends = useLoad(loadFriendsAction);
  const suggestions = useLoad(loadFriendSuggestionsAction);

  return (
    <div className="pb-4">
      <div className="px-4 pt-4">
        <button type="button" onClick={onOpenFriends} className="h-9 rounded-full bg-muted px-4 text-sm font-semibold outline-none transition-colors hover:bg-primary-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
          {t("yourFriendsChip")}
        </button>
      </div>

      <h2 className={sectionTitle}>{t("friendRequests")}</h2>
      {friends === null ? <ListSkeleton /> : friends === "failed" ? <Failed /> : friends.incoming.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">{t("noRequests")}</p>
      ) : (
        <ul>{friends.incoming.map((p) => <PersonRow key={p.id} person={p} onOpen={() => onOpenUser(p.id)}><FriendRequestButtons requesterId={p.id} /></PersonRow>)}</ul>
      )}

      <h2 className={sectionTitle}>{t("peopleYouMayKnow")}</h2>
      {suggestions === null ? <ListSkeleton /> : suggestions === "failed" ? <Failed /> : <Suggestions initial={suggestions} onOpenUser={onOpenUser} />}
    </div>
  );
}

function Suggestions({ initial, onOpenUser }: { initial: FriendSuggestion[]; onOpenUser: (id: string) => void }) {
  const t = useTranslations("communityMobile");
  const community = useTranslations("community");
  const [list, setList] = useState(initial);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const add = (id: string) => startTransition(async () => {
    const res = await friendAction(id, "add");
    setFailed(res.ok ? null : id);
    if (res.ok) setSent((s) => new Set(s).add(id));
  });
  const cancel = (id: string) => startTransition(async () => {
    const res = await friendAction(id, "remove");
    setFailed(res.ok ? null : id);
    if (res.ok) setSent((s) => { const next = new Set(s); next.delete(id); return next; });
  });
  const remove = (id: string) => startTransition(async () => {
    const res = await dismissFriendSuggestionAction(id);
    setFailed(res.ok ? null : id);
    if (res.ok) setList((l) => l.filter((p) => p.id !== id));
  });
  const reason = (p: FriendSuggestion) => (p.reason === "MUTUAL" ? t("reasonMutual", { count: p.mutual }) : p.reason === "GROUP" ? t("reasonGroup") : t("reasonLocation"));

  if (list.length === 0) return <p className="px-4 py-3 text-sm text-muted-foreground">{t("noSuggestions")}</p>;
  return (
    <ul>
      {list.map((p) => (
        <PersonRow key={p.id} person={p} detail={reason(p)} onOpen={() => onOpenUser(p.id)}>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {sent.has(p.id) ? (
              <>
                <p className="text-xs font-semibold text-primary">{community("requestSent")}</p>
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => cancel(p.id)}>{community("cancelRequestShort")}</Button>
              </>
            ) : (
              <>
                <Button type="button" size="sm" disabled={pending} onClick={() => add(p.id)}>{community("addFriend")}</Button>
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => remove(p.id)}>{t("remove")}</Button>
              </>
            )}
            {failed === p.id && <p role="alert" className="text-xs text-destructive">{community("friendFailed")}</p>}
          </div>
        </PersonRow>
      ))}
    </ul>
  );
}

/** "Your friends" window, opened from the chip. */
export function YourFriendsView({ onBack, onOpenUser }: { onBack: () => void; onOpenUser: (id: string) => void }) {
  const t = useTranslations("communityMobile");
  const friends = useLoad(loadFriendsAction);
  return (
    <div>
      <BackBar title={t("yourFriendsTitle")} onBack={onBack} />
      {friends === null ? <ListSkeleton /> : friends === "failed" ? <Failed /> : friends.friends.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">{t("noFriends")}</p>
      ) : (
        <ul>{friends.friends.map((p) => <PersonRow key={p.id} person={p} onOpen={() => onOpenUser(p.id)} />)}</ul>
      )}
    </div>
  );
}

/** The Friends window (from Me): every friend, with Chat and Unfriend (after a confirmation) on each row. */
export function FriendsWindow({ onOpenUser, onMessage }: { onOpenUser: (id: string) => void; onMessage: (id: string) => void }) {
  const t = useTranslations("communityMobile");
  const loaded = useLoad(loadFriendsAction);
  const [removed, setRemoved] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<AuthorSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const friends = loaded && loaded !== "failed" ? loaded.friends.filter((p) => !removed.includes(p.id)) : [];
  const unfriend = (person: AuthorSummary) => startTransition(async () => {
    const res = await friendAction(person.id, "remove");
    setFailed(!res.ok);
    if (res.ok) { setRemoved((list) => [...list, person.id]); setConfirm(null); }
  });
  const iconButton = "grid size-11 shrink-0 place-items-center rounded-full outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div data-testid="mobile-friends" className="-mx-4 -mt-4">
      {loaded === null ? <ListSkeleton /> : loaded === "failed" ? <Failed /> : friends.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">{t("noFriends")}</p>
      ) : (
        <ul>
          {friends.map((p) => (
            <PersonRow key={p.id} person={p} onOpen={() => onOpenUser(p.id)}>
              <button type="button" aria-label={t("chatWith", { name: p.fullName })} onClick={() => onMessage(p.id)} className={`${iconButton} text-primary`}>
                <MessageCircle aria-hidden="true" className="size-5" />
              </button>
              <button type="button" aria-label={t("unfriendName", { name: p.fullName })} onClick={() => { setFailed(false); setConfirm(p); }} className={`${iconButton} text-destructive`}>
                <UserRoundX aria-hidden="true" className="size-5" />
              </button>
            </PersonRow>
          ))}
        </ul>
      )}
      <DialogPrimitive.Root open={confirm !== null} onOpenChange={(open) => { if (!open) setConfirm(null); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[min(90vw,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-card p-6 shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:zoom-in-95">
            <DialogPrimitive.Title className="text-lg font-bold">{t("unfriendTitle", { name: confirm?.fullName ?? "" })}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-sm text-muted-foreground">{t("unfriendBody")}</DialogPrimitive.Description>
            {failed && <p role="alert" className="mt-3 text-sm text-destructive">{t("loadFailed")}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <DialogPrimitive.Close asChild><Button type="button" variant="outline">{t("cancel")}</Button></DialogPrimitive.Close>
              <Button type="button" variant="destructive" disabled={pending} onClick={() => confirm && unfriend(confirm)}>{t("unfriend")}</Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}

/** Messages tab: one item per conversation, newest first. */
export function MessagesSection({ onOpen }: { onOpen: (userId: string) => void }) {
  const t = useTranslations("communityMobile");
  const locale = useLocale();
  const [now] = useState(() => Date.now());
  const list = useLoad(loadConversationsAction);
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase();
  const shown = list && list !== "failed" ? list.filter((c) => !q || c.with.fullName.toLocaleLowerCase().includes(q) || c.lastBody.toLocaleLowerCase().includes(q)) : [];
  return (
    <div className="pb-4">
      <div role="search" className="px-4 pb-2 pt-4">
        <label className="flex h-11 items-center gap-2 rounded-full bg-muted px-4 focus-within:ring-2 focus-within:ring-ring">
          <Search aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
          <span className="sr-only">{t("search")}</span>
          <MicField className="min-w-0 flex-1"><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search")} className="h-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" /></MicField>
        </label>
      </div>
      {list === null ? <ListSkeleton /> : list === "failed" ? <Failed /> : list.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">{t("noMessages")}</p>
      ) : shown.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">{t("noSearchResults")}</p>
      ) : (
        <ul>
          {shown.map((c: Conversation) => (
            <li key={c.with.id}>
              <button type="button" onClick={() => onOpen(c.with.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors hover:bg-muted focus-visible:bg-muted">
                <AuthorAvatar url={c.with.avatarUrl} fallback={firstLetter(c.with.fullName)} className="size-14 shrink-0 rounded-full bg-primary text-xl font-bold text-primary-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{c.with.fullName}</span>
                  <span className={`block truncate text-sm ${c.unread > 0 ? "font-medium text-foreground" : "text-muted-foreground"}`}>
                    {c.lastFromMe && t("you")}{c.lastBody}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5 self-start pt-1">
                  <time dateTime={c.lastAt} className={`text-xs ${c.unread > 0 ? "font-semibold text-primary" : "text-muted-foreground"}`}>{messageTime(c.lastAt, now, locale)}</time>
                  {c.unread > 0 && (
                    <span aria-label={t("unread", { count: c.unread })} className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[0.7rem] font-bold text-primary-foreground">
                      {new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en").format(c.unread)}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A conversation with one person. Simple until the chat design arrives: bubbles and a send box. */
export function ThreadView({ userId, onBack, onOpenUser }: { userId: string; onBack: () => void; onOpenUser: (id: string) => void }) {
  const t = useTranslations("communityMobile");
  const thread = useLoad(() => openThreadAction(userId));
  const [sent, setSent] = useState<DirectMessageItem[]>([]);
  const [draft, setDraft] = useState("");
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  const messages = thread && thread !== "failed" ? [...thread.messages, ...sent] : [];

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages.length]);

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    startTransition(async () => {
      const res = await sendDirectMessageAction(userId, body);
      setFailed(!res.ok);
      if (res.ok) { setSent((list) => [...list, res.data]); setDraft(""); }
    });
  };

  return (
    <div>
      <div className="flex items-center">
        <div className="min-w-0 flex-1"><BackBar title={thread && thread !== "failed" ? thread.with.fullName : ""} onBack={onBack} /></div>
        {thread && thread !== "failed" && (
          <button type="button" aria-label={thread.with.fullName} onClick={() => onOpenUser(userId)} className="mr-3 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <AuthorAvatar url={thread.with.avatarUrl} fallback={firstLetter(thread.with.fullName)} className="size-8 rounded-full bg-primary text-sm font-bold text-primary-foreground" />
          </button>
        )}
      </div>
      {thread === null ? <ListSkeleton /> : thread === "failed" ? <Failed /> : (
        <ol className="flex min-h-[50vh] flex-col gap-1.5 px-4 pb-4 pt-2">
          {messages.map((m) => (
            <li key={m.id} className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-[0.95rem] leading-6 ${m.fromMe ? "self-end rounded-br-md bg-primary text-primary-foreground" : "self-start rounded-bl-md bg-muted"}`}>
              {m.body}
            </li>
          ))}
        </ol>
      )}
      <div ref={endRef} />
      <form onSubmit={send} className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-0 flex items-center gap-2 border-t border-border bg-background px-3 py-2">
        <label htmlFor="dm-draft" className="sr-only">{t("messagePlaceholder")}</label>
        <MicField className="min-w-0 flex-1"><input
          id="dm-draft"
          value={draft}
          maxLength={1000}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("messagePlaceholder")}
          className="h-11 rounded-full border border-border bg-card px-4 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/25"
        /></MicField>
        <button type="submit" aria-label={t("send")} disabled={pending || !draft.trim()} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground outline-none disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-ring">
          <SendHorizontal aria-hidden="true" className="size-5" />
        </button>
      </form>
      {failed && <p role="alert" className="px-4 pb-2 text-xs text-destructive">{t("sendFailed")}</p>}
    </div>
  );
}
