"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "radix-ui";
import {
  ArrowLeft, Bookmark, BookmarkOff, ChevronRight, CircleUser, Ellipsis, Heart, House, Image as ImageIcon, MessageCircle,
  MessageSquareExclamationPoint, MessagesCircle, Pencil, Phone, Play, Search, X, Sparkle, Trash2, Users, type LucideIcon,
} from "lucide-react";
import {
  deleteCommunityPostAction, editCommunityPostAction, searchCommunityPeopleAction,
  loadCommunityFeedAction, loadAuthorAction, loadConversationsAction, loadFriendsAction, loadGroupsAction, reportPostAction,
  setGroupMembershipAction, setPostLikedAction,
} from "@/app/[locale]/community-actions";
import { removeSavedItemAction, setSavedAction } from "@/app/[locale]/farmer-actions";
import type { AuthorSummary, PostItem } from "@/server/community/community";
import type { GroupItem } from "@/server/community/social";
import type { SavedItem } from "@/server/farmer/saved";
import { AuthorAvatar } from "@/components/farmer/author-avatar";
import { ALLOWED_IMAGE_TYPES, ALLOWED_VIDEO_TYPES, ComposeDialog } from "@/components/farmer/community-compose";
import { AuthorContactDialog, CommentsPanel, CommentsSheet, FriendButton } from "@/components/farmer/community-dialogs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FormDialog } from "@/components/farmer/farmer-shared";
import { MicField } from "@/components/voice/voice";
import { SearchField } from "./window-toolbar";
import { SavedWindow } from "./saved-window";
import { shortTimeParts } from "./short-time";
import { BackBar, firstLetter, iconButton } from "./community-ui";
import { FriendsSection, MessagesSection, ThreadView, YourFriendsView } from "./community-social";
import { timeAgo } from "@/components/farmer/community-feed";
import { useReadAloud } from "@/components/voice/voice";
import { LazyVideo } from "@/components/lazy-video";

export type Section = "feed" | "friends" | "messages" | "profile" | "saved";
const sections: { id: Section; icon: LucideIcon }[] = [
  { id: "feed", icon: House },
  { id: "friends", icon: Users },
  { id: "messages", icon: MessagesCircle },
  { id: "profile", icon: CircleUser },
  { id: "saved", icon: Bookmark },
];
/** A view opened on top of the current section (a profile, a group, your friends, a conversation); Back returns to the one below. */
type Opened = { kind: "user" | "group" | "thread"; id: string } | { kind: "friends" } | { kind: "saved"; savedId: string; postId: string };


/** "1s", "5min", "2hr", "3d", "1m", "2y" — no "ago". */
function useShortTime() {
  const t = useTranslations("communityMobile");
  const locale = useLocale();
  const [now] = useState(() => Date.now());
  const number = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en");
  return (iso: string) => {
    const [n, unit] = shortTimeParts(now - new Date(iso).getTime());
    return t(`time_${unit}`, { n: number.format(n) });
  };
}

/** The Community window: a sub top bar with Feed, Friends, Messages, Profile and Saved. */
export function CommunityWindow({ initialSection = "feed", savedPost, startWith, onCloseSaved, onAskAi, onOpenSaved, toolbar = null, staff = false }: {
  initialSection?: Section;
  /** The shell's top-bar slot, for the Search button. */
  toolbar?: HTMLElement | null;
  /** A Krishi Doctor: no Saved section, Save or Ask AI (farmer features). */
  staff?: boolean;
  /** Opens straight on a saved post; Back from it calls onCloseSaved. */
  savedPost?: { savedId: string; postId: string };
  /** Opens a person's profile or the chat with them on top of `initialSection` (from the Friends window). */
  startWith?: { kind: "user" | "thread"; id: string };
  onCloseSaved?: () => void;
  onAskAi?: (postId: string) => void;
  onOpenSaved?: (item: SavedItem) => void;
}) {
  const t = useTranslations("communityMobile");
  const [query, setQuery] = useState<string | null>(null);
  const [section, setSection] = useState<Section>(initialSection);
  const [stack, setStack] = useState<Opened[]>(savedPost ? [{ kind: "saved", ...savedPost }] : startWith ? [startWith] : []);
  const opened = stack.at(-1);
  const [me, setMe] = useState<AuthorSummary | null>(null);

  useEffect(() => {
    let active = true;
    loadAuthorAction().then((res) => { if (active && res.ok) setMe(res.data); });
    return () => { active = false; };
  }, []);

  // Unread messages for the Messages icon's badge; counted again on each move, so reading a chat clears it.
  const [unreadMessages, setUnreadMessages] = useState(0);
  useEffect(() => {
    let active = true;
    loadConversationsAction().then((res) => {
      if (active && res.ok) setUnreadMessages(res.data.reduce((sum, conversation) => sum + conversation.unread, 0));
    });
    return () => { active = false; };
  }, [section, stack.length]);
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en");

  const go = (next: Section) => { setQuery(null); setStack([]); setSection(next); window.scrollTo({ top: 0 }); };
  const open = (next: Opened) => { setQuery(null); setStack((list) => [...list, next]); window.scrollTo({ top: 0 }); };
  const back = () => (stack.length === 1 && stack[0].kind === "saved" ? onCloseSaved?.() : setStack((list) => list.slice(0, -1)));
  const openThread = (id: string) => open({ kind: "thread", id });
  const openUser = (id: string) => (me && id === me.id ? go("profile") : open({ kind: "user", id }));
  const links: Links = { onAskAi: staff ? undefined : onAskAi, staff, onOpenUser: openUser, onOpenGroup: (id: string) => open({ kind: "group", id }), onMessage: openThread, onSeeAllFriends: () => open({ kind: "friends" }) };

  return (
    <div data-testid="mobile-community" className="-mx-4 -mt-4">
      {toolbar && query === null && stack[0]?.kind !== "saved" && createPortal(
        <button type="button" aria-label={t("searchCommunity")} onClick={() => setQuery("")} className={iconButton}>
          <Search aria-hidden="true" className="size-[1.3rem]" />
        </button>,
        toolbar,
      )}
      <nav aria-label={t("sections")} hidden={stack[0]?.kind === "saved"} className={`sticky top-[calc(4rem+1px+env(safe-area-inset-top))] z-20 grid ${staff ? "grid-cols-4" : "grid-cols-5"} border-b border-border bg-card`}>
        {sections.filter(({ id }) => !(staff && id === "saved")).map(({ id, icon: Icon }) => {
          const selected = !opened && query === null && section === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={id === "messages" && unreadMessages > 0 ? `${t(id)} (${unreadMessages})` : t(id)}
              aria-current={selected ? "page" : undefined}
              onClick={() => go(id)}
              className={`relative grid h-12 place-items-center outline-none transition-colors focus-visible:bg-muted ${selected ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Icon aria-hidden="true" className="size-[1.35rem]" strokeWidth={selected ? 2.4 : 2} />
              {id === "messages" && unreadMessages > 0 && (
                <span aria-hidden="true" className="absolute left-1/2 top-1.5 ml-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-destructive px-1 text-[0.65rem] font-bold leading-none text-destructive-foreground">
                  {unreadMessages > 9 ? "9+" : number.format(unreadMessages)}
                </span>
              )}
              {selected && <span aria-hidden="true" className="absolute inset-x-4 bottom-0 h-[3px] rounded-t-full bg-primary" />}
            </button>
          );
        })}
      </nav>

      {query !== null && !opened && <SearchView query={query} onQuery={setQuery} links={links} />}
      {query === null && opened?.kind === "saved" && (
        <div>
          <SavedPostBar savedId={opened.savedId} onBack={back} />
          <PostList key={opened.postId} postId={opened.postId} links={links} />
        </div>
      )}
      {opened?.kind === "user" && <UserView key={opened.id} userId={opened.id} onBack={back} links={links} />}
      {opened?.kind === "group" && <GroupView key={opened.id} groupId={opened.id} onBack={back} links={links} />}
      {opened?.kind === "friends" && <YourFriendsView onBack={back} onOpenUser={openUser} />}
      {opened?.kind === "thread" && <ThreadView key={opened.id} userId={opened.id} onBack={back} onOpenUser={openUser} />}
      {query === null && !opened && section === "feed" && (
        <PostList links={links} header={(reload) => <FeedComposer me={me} onOpenProfile={() => go("profile")} onPosted={reload} />} />
      )}
      {query === null && !opened && section === "friends" && <FriendsSection onOpenUser={openUser} onOpenFriends={() => open({ kind: "friends" })} />}
      {query === null && !opened && section === "messages" && <MessagesSection onOpen={openThread} />}
      {query === null && !opened && section === "profile" && me && <UserView key={me.id} userId={me.id} links={links} />}
      {query === null && !opened && section === "saved" && onOpenSaved && <div className="px-4 pt-4"><SavedWindow postsOnly onOpen={onOpenSaved} /></div>}
    </div>
  );
}

type Links = {
  /** Absent for Krishi Doctors (Krishi AI is a farmer feature). */
  onAskAi?: (postId: string) => void;
  staff: boolean;
  onOpenUser: (id: string) => void;
  onOpenGroup: (id: string) => void;
  onMessage: (userId: string) => void;
  onSeeAllFriends: () => void;
};

function FeedComposer({ me, onOpenProfile, onPosted }: { me: AuthorSummary | null; onOpenProfile: () => void; onPosted: () => void }) {
  const t = useTranslations("communityMobile");
  const locale = useLocale();
  const fileRef = useRef<HTMLInputElement>(null);
  const [compose, setCompose] = useState<{ file: File | null } | null>(null);
  const [toast, setToast] = useToast();

  return (
    <div className="flex items-center gap-2 px-4 py-3">
      <button type="button" aria-label={t("profile")} onClick={onOpenProfile} className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <AuthorAvatar url={me?.avatarUrl ?? null} fallback={me ? firstLetter(me.fullName) : ""} className="size-10 rounded-full bg-primary text-base font-bold text-primary-foreground" />
      </button>
      <button
        type="button"
        onClick={() => setCompose({ file: null })}
        className="h-10 min-w-0 flex-1 truncate rounded-full border border-border bg-muted/50 px-4 text-left text-sm text-muted-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("whatsOnYourMind")}
      </button>
      <button type="button" aria-label={t("addMedia")} onClick={() => fileRef.current?.click()} className={`${iconButton} text-primary`}>
        <ImageIcon aria-hidden="true" className="size-6" />
      </button>
      <input
        ref={fileRef}
        type="file"
        hidden
        accept={[...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES].join(",")}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) setCompose({ file });
        }}
      />
      {compose && (
        <ComposeDialog
          locale={locale}
          initialFile={compose.file}
          onClose={() => setCompose(null)}
          onPosted={(message) => { setCompose(null); setToast(message); onPosted(); }}
        />
      )}
      {toast}
    </div>
  );
}

function useToast(): [ReactNode, (message: string) => void] {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 3000);
    return () => window.clearTimeout(timer);
  }, [message]);
  const node = message && (
    <p role="status" className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-1/2 lg:bottom-8 lg:left-[calc(50%+9rem)] z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-lg">
      {message}
    </p>
  );
  return [node, setMessage];
}

/** Posts newest first (all, one group's or one farmer's), with load more, comments and the more sheet. */
/** Posts as feed cards. With postId it shows that one post with its comments under it instead of in a sheet. */
function PostList({ links, groupId, authorId, postId, query, header }: { links: Links; groupId?: string; authorId?: string; postId?: string; query?: string; header?: (reload: () => void) => ReactNode }) {
  const t = useTranslations("communityMobile");
  const community = useTranslations("community");
  const locale = useLocale();
  const [posts, setPosts] = useState<PostItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, startMore] = useTransition();
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [moreFor, setMoreFor] = useState<PostItem | null>(null);
  const [toast, setToast] = useToast();

  const [editing, setEditing] = useState<PostItem | null>(null);
  const [deleting, setDeleting] = useState<PostItem | null>(null);
  const fetchFirst = useCallback(() => loadCommunityFeedAction(undefined, groupId, authorId, postId, query).then((res) => {
    setFailed(!res.ok);
    if (!res.ok) return;
    setPosts(res.data.items);
    setCursor(res.data.nextCursor);
  }), [groupId, authorId, postId, query]);
  const load = () => { void fetchFirst(); };
  useEffect(() => { void fetchFirst(); }, [fetchFirst]);

  const update = (id: string, change: (post: PostItem) => PostItem) => setPosts((list) => list && list.map((p) => (p.id === id ? change(p) : p)));

  // Taps on one post can overlap; only the latest tap's reply may set the state.
  const likeTaps = useRef(new Map<string, number>());
  const toggleLike = async (post: PostItem) => {
    const next = !post.likedByMe;
    const tap = (likeTaps.current.get(post.id) ?? 0) + 1;
    likeTaps.current.set(post.id, tap);
    update(post.id, (p) => ({ ...p, likedByMe: next, likeCount: p.likeCount + (next ? 1 : -1) }));
    const res = await setPostLikedAction(post.id, next, locale);
    if (likeTaps.current.get(post.id) !== tap) return;
    update(post.id, (p) => (res.ok ? { ...p, ...res.data } : { ...p, likedByMe: post.likedByMe, likeCount: post.likeCount }));
  };

  const toggleSaved = async (post: PostItem) => {
    setMoreFor(null);
    const next = !post.savedByMe;
    const res = await setSavedAction("post", { id: post.id, saved: next }, locale);
    if (!res.ok) return setToast(res.message);
    update(post.id, (p) => ({ ...p, savedByMe: next }));
    setToast(t(next ? "savedToast" : "unsavedToast"));
  };

  const report = async (post: PostItem) => {
    setMoreFor(null);
    const res = await reportPostAction(post.id, null, locale);
    if (!res.ok) return setToast(res.message);
    update(post.id, (p) => ({ ...p, reportedByMe: true }));
    setToast(t("reportedToast"));
  };

  return (
    <div>
      {header?.(load)}
      {failed && (
        <div className="px-4 py-10 text-center">
          <p className="text-sm text-destructive">{community("unavailable")}</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={load}>{community("retry")}</Button>
        </div>
      )}
      {!posts && !failed && <PostSkeleton />}
      {posts && posts.length === 0 && <p className="px-6 py-12 text-center text-sm text-muted-foreground">{t("noPosts")}</p>}
      {posts && posts.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {posts.map((post) => (
            <li key={post.id}>
              <PostCard
                post={post}
                links={links}
                onLike={() => toggleLike(post)}
                onComments={() => (postId ? document.getElementById("post-comments")?.scrollIntoView({ behavior: "smooth" }) : setCommentsFor(post.id))}
                onMore={() => setMoreFor(post)}
              />
              {postId && (
                <section id="post-comments" aria-label={community("commentsTitle")} className="scroll-mt-32 border-t border-border px-4 pb-6 pt-4">
                  <h3 className="mb-3 text-base font-bold">{community("commentsTitle")}</h3>
                  <CommentsPanel inline postId={post.id} locale={locale} onCountChange={(n) => update(post.id, (p) => ({ ...p, commentCount: p.commentCount + n }))} />
                </section>
              )}
            </li>
          ))}
        </ul>
      )}
      {cursor && (
        <div className="flex justify-center border-t border-border py-4">
          <Button
            type="button"
            variant="outline"
            disabled={loadingMore}
            onClick={() => startMore(async () => {
              const res = await loadCommunityFeedAction(cursor, groupId, authorId, undefined, query);
              if (!res.ok) return setToast(community("unavailable"));
              setPosts((list) => [...(list ?? []), ...res.data.items]);
              setCursor(res.data.nextCursor);
            })}
          >
            {community("loadMore")}
          </Button>
        </div>
      )}

      {commentsFor && (
        <CommentsSheet
          postId={commentsFor}
          locale={locale}
          onClose={() => setCommentsFor(null)}
          onCountChange={(n) => update(commentsFor, (p) => ({ ...p, commentCount: p.commentCount + n }))}
        />
      )}
      <MoreSheet
        post={moreFor}
        canSave={!links.staff}
        onClose={() => setMoreFor(null)}
        onSave={toggleSaved}
        onReport={report}
        onEdit={(post) => { setMoreFor(null); setEditing(post); }}
        onDelete={(post) => { setMoreFor(null); setDeleting(post); }}
      />
      {editing && (
        <EditPostDialog
          post={editing}
          onClose={() => setEditing(null)}
          onSaved={(body) => { update(editing.id, (p) => ({ ...p, body, editedAt: new Date().toISOString() })); setEditing(null); setToast(community("postEdited")); }}
        />
      )}
      {deleting && (
        <DeletePostDialog
          post={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => { setPosts((list) => list && list.filter((p) => p.id !== deleting.id)); setDeleting(null); setToast(community("postDeleted")); }}
        />
      )}
      {toast}
    </div>
  );
}

function PostSkeleton() {
  return (
    <div className="space-y-6 border-t border-border px-4 py-4" aria-hidden="true">
      {[0, 1].map((i) => (
        <div key={i} className="space-y-3">
          <div className="flex items-center gap-3"><Skeleton className="size-10 rounded-full" /><Skeleton className="h-4 w-40" /></div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
        </div>
      ))}
    </div>
  );
}

function PostCard({ post, links, onLike, onComments, onMore }: { post: PostItem; links: Links; onLike: () => void; onComments: () => void; onMore: () => void }) {
  const t = useTranslations("communityMobile");
  const community = useTranslations("community");
  const shortTime = useShortTime();
  const locale = useLocale();
  const [now] = useState(() => Date.now());
  const author = post.author;
  const openAuthor = () => links.onOpenUser(author.id);
  const avatar = (className: string) => (
    <AuthorAvatar url={author.avatarUrl} fallback={firstLetter(author.fullName)} className={`rounded-full bg-primary font-bold text-primary-foreground ${className}`} />
  );
  const expert = author.isExpert && <span className="ml-1.5 rounded-full bg-success-soft px-1.5 py-0.5 align-middle text-[0.65rem] font-semibold text-success">{community("expert")}</span>;
  const textButton = "max-w-full truncate rounded text-left outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";
  const read = useReadAloud();
  const [viewing, setViewing] = useState(false);

  return (
    <article aria-label={t("postBy", { name: author.fullName })} {...read(`post-${post.id}`)} className="bg-background pt-3">
      <header className="flex items-center gap-3 px-4">
        {post.group ? (
          <span className="relative shrink-0">
            <button type="button" aria-label={post.group.name} onClick={() => links.onOpenGroup(post.group!.id)} className="block size-11 overflow-hidden rounded-xl bg-primary-soft outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {/* Static cover photo; the center part shows. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {post.group.coverUrl && <img loading="lazy" decoding="async" src={post.group.coverUrl} alt="" className="size-full object-cover object-center" />}
            </button>
            <button type="button" aria-label={author.fullName} onClick={openAuthor} className="absolute -bottom-1.5 -right-1.5 rounded-full border-2 border-background outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {avatar("size-6 text-[0.65rem]")}
            </button>
          </span>
        ) : (
          <button type="button" aria-label={author.fullName} onClick={openAuthor} className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {avatar("size-11 text-base")}
          </button>
        )}
        <div className="min-w-0 flex-1 leading-tight">
          {post.group ? (
            <>
              <button type="button" onClick={() => links.onOpenGroup(post.group!.id)} className={`${textButton} block text-[0.95rem] font-bold`}>{post.group.name}</button>
              <p className="mt-0.5 flex min-w-0 items-center text-xs text-muted-foreground">
                <button type="button" onClick={openAuthor} className={`${textButton} min-w-0`}>{author.fullName}</button>
                <span aria-hidden="true" className="px-1.5">·</span>
                <time dateTime={post.createdAt} className="shrink-0">{shortTime(post.createdAt)}</time>
              </p>
            </>
          ) : (
            <>
              <p className="flex min-w-0 items-center">
                <button type="button" onClick={openAuthor} className={`${textButton} text-[0.95rem] font-bold`}>{author.fullName}</button>
                {expert}
              </p>
              <time dateTime={post.createdAt} className="mt-0.5 block text-xs text-muted-foreground">
                {timeAgo(post.createdAt, now, locale, community("justNow"))}{post.editedAt && ` · ${t("edited")}`}
              </time>
            </>
          )}
        </div>
        <button type="button" aria-label={t("moreOptions")} aria-haspopup="dialog" onClick={onMore} className={iconButton}>
          <Ellipsis aria-hidden="true" className="size-5" />
        </button>
      </header>

      {post.body && <p className="mt-3 whitespace-pre-wrap px-4 text-[0.95rem] leading-6">{post.body}</p>}
      {post.media.length > 0 && <MediaSlides media={post.media} onOpen={() => setViewing(true)} />}
      {viewing && <PostViewer post={post} onClose={() => setViewing(false)} />}

      {/* Zero counts are hidden; with no likes and no comments the whole row is. */}
      {(post.likeCount > 0 || post.commentCount > 0) && (
        <div className="flex items-center justify-between px-4 pt-3 text-sm text-muted-foreground">
          <span>{post.likeCount > 0 && t("likes", { count: post.likeCount })}</span>
          {post.commentCount > 0 && (
            <button type="button" onClick={onComments} className="rounded outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              {community("comments", { count: post.commentCount })}
            </button>
          )}
        </div>
      )}
      <div className={`grid ${links.onAskAi ? "grid-cols-3" : "grid-cols-2"} gap-1 px-2 pb-1 pt-1`}>
        <ActionButton icon={Heart} label={t("like")} pressed={post.likedByMe} onClick={onLike} />
        <ActionButton icon={MessageCircle} label={t("comment")} onClick={onComments} />
        {links.onAskAi && <ActionButton icon={Sparkle} label={t("askAi")} onClick={() => links.onAskAi?.(post.id)} />}
      </div>
    </article>
  );
}

function ActionButton({ icon: Icon, label, pressed, onClick }: { icon: LucideIcon; label: string; pressed?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring active:bg-muted ${pressed ? "text-red-600 dark:text-red-400" : "text-muted-foreground"}`}
    >
      <Icon aria-hidden="true" className={`size-5 ${pressed ? "fill-current" : ""}`} />
      {label}
    </button>
  );
}

/** One photo or video, or a swipeable slideshow with one dot per item. */
function MediaSlides({ media, onOpen }: { media: PostItem["media"]; onOpen?: () => void }) {
  const t = useTranslations("communityMobile");
  const community = useTranslations("community");
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const many = media.length > 1;
  // In the feed a tap opens the post viewer (the video plays there); in the viewer the whole item shows.
  const fit = onOpen ? (many ? "size-full object-cover" : "max-h-[32rem] object-cover") : (many ? "size-full object-contain" : "max-h-[75dvh] object-contain");
  const view = (m: PostItem["media"][number], i: number) =>
    m.type === "video" ? (
      <LazyVideo src={m.url} controls={!onOpen} muted={Boolean(onOpen)} autoPlay={!onOpen && i === 0} playsInline preload="metadata" aria-label={community("videoAlt")} className={`w-full bg-black ${fit}`} />
    ) : (
      // Served by our authenticated route, so next/image optimization does not apply. White shows through transparent parts.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={m.url} alt={many ? t("mediaOf", { index: i + 1, count: media.length }) : community("imageAlt")} loading="lazy" className={`w-full bg-white ${fit}`} />
    );
  const item = (m: PostItem["media"][number], i: number) =>
    onOpen ? (
      <button type="button" aria-label={t("openPost")} onClick={onOpen} className="relative block size-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {view(m, i)}
        {m.type === "video" && (
          <span aria-hidden="true" className="absolute left-1/2 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white">
            <Play className="size-7 fill-current" />
          </span>
        )}
      </button>
    ) : view(m, i);

  if (!many) return <div className="mt-3">{item(media[0], 0)}</div>;
  return (
    <div className="mt-3">
      <div
        ref={track}
        role="group"
        aria-roledescription="carousel"
        aria-label={t("mediaOf", { index: index + 1, count: media.length })}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto bg-black [scrollbar-width:none]"
      >
        {media.map((m, i) => <div key={m.url} className="h-full w-full shrink-0 snap-center">{item(m, i)}</div>)}
      </div>
      <div className="flex justify-center gap-1.5 pt-2.5">
        {media.map((m, i) => (
          <button
            key={m.url}
            type="button"
            aria-label={t("mediaOf", { index: i + 1, count: media.length })}
            aria-current={i === index}
            onClick={() => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" })}
            className={`h-2 rounded-full outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring ${i === index ? "w-5 bg-primary" : "w-2 bg-muted-foreground/35"}`}
          />
        ))}
      </div>
    </div>
  );
}

/** A post opened from the feed: its photos or videos in full, then the author's name and the caption. */
function PostViewer({ post, onClose }: { post: PostItem; onClose: () => void }) {
  const t = useTranslations("communityMobile");
  const common = useTranslations("farmer");
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content className="fixed inset-0 z-50 overflow-y-auto bg-black text-white focus:outline-none">
          <DialogPrimitive.Description className="sr-only">{t("postBy", { name: post.author.fullName })}</DialogPrimitive.Description>
          <div className="sticky top-0 z-10 flex justify-end p-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
            <DialogPrimitive.Close aria-label={common("close")} className="grid size-11 place-items-center rounded-full bg-white/10 outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white">
              <X aria-hidden="true" className="size-5" />
            </DialogPrimitive.Close>
          </div>
          <div className="mx-auto w-full max-w-3xl pb-10">
            <MediaSlides media={post.media} />
            <div className="px-4 pt-4">
              <DialogPrimitive.Title className="text-base font-bold">{post.author.fullName}</DialogPrimitive.Title>
              {post.body && <p className="mt-1.5 whitespace-pre-wrap text-[0.95rem] leading-6 text-white/90">{post.body}</p>}
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function MoreSheet({ post, canSave, onClose, onSave, onReport, onEdit, onDelete }: {
  post: PostItem | null; canSave: boolean; onClose: () => void;
  onSave: (post: PostItem) => void; onReport: (post: PostItem) => void; onEdit: (post: PostItem) => void; onDelete: (post: PostItem) => void;
}) {
  const t = useTranslations("communityMobile");
  const row = "flex min-h-14 w-full items-center gap-4 rounded-xl px-3 text-left text-base font-medium outline-none transition-colors hover:bg-muted focus-visible:bg-muted disabled:opacity-50";
  return (
    <DialogPrimitive.Root open={!!post} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-lg rounded-t-3xl bg-card px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom">
          <div aria-hidden="true" className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-muted-foreground/30" />
          <DialogPrimitive.Title className="sr-only">{t("moreOptions")}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{post?.body.slice(0, 80)}</DialogPrimitive.Description>
          {post && (
            <>
              {post.isOwn && (
                <>
                  <button type="button" className={row} onClick={() => onEdit(post)}>
                    <Pencil aria-hidden="true" className="size-6" />
                    {t("editPost")}
                  </button>
                  <button type="button" className={`${row} text-destructive`} onClick={() => onDelete(post)}>
                    <Trash2 aria-hidden="true" className="size-6" />
                    {t("deletePost")}
                  </button>
                </>
              )}
              {canSave && (
                <button type="button" className={row} onClick={() => onSave(post)}>
                  {post.savedByMe ? <BookmarkOff aria-hidden="true" className="size-6" /> : <Bookmark aria-hidden="true" className="size-6" />}
                  {t(post.savedByMe ? "unsavePost" : "savePost")}
                </button>
              )}
              {!post.isOwn && (
                <button type="button" className={row} disabled={post.reportedByMe} onClick={() => onReport(post)}>
                  <MessageSquareExclamationPoint aria-hidden="true" className="size-6" />
                  {t(post.reportedByMe ? "reported" : "reportPost")}
                </button>
              )}
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** A farmer's profile: picture, name, friend and contact buttons, then their posts. Without onBack it is the caller's own. */
function UserView({ userId, onBack, links }: { userId: string; onBack?: () => void; links: Links }) {
  const t = useTranslations("communityMobile");
  const [author, setAuthor] = useState<AuthorSummary | null>(null);
  const [contact, setContact] = useState(false);
  // Only the caller's own friends are readable, so the count and the friends row show on the own profile.
  const [friends, setFriends] = useState<AuthorSummary[] | null>(null);
  const own = !onBack;

  useEffect(() => {
    let active = true;
    loadAuthorAction(own ? undefined : userId).then((res) => { if (active && res.ok) setAuthor(res.data); });
    if (own) loadFriendsAction().then((res) => { if (active && res.ok) setFriends(res.data.friends); });
    return () => { active = false; };
  }, [userId, own]);

  return (
    <div>
      {onBack && <BackBar title={author?.fullName ?? ""} onBack={onBack} />}
      <PostList
        links={links}
        authorId={userId}
        header={() => (
          <div className="px-4 pb-4 pt-5">
            <div className="flex flex-col items-center text-center">
              {author ? (
                <AuthorAvatar url={author.avatarUrl} fallback={firstLetter(author.fullName)} className="size-24 rounded-full bg-primary text-4xl font-bold text-primary-foreground" />
              ) : <Skeleton className="size-24 rounded-full" />}
              <h2 className="mt-3 min-h-7 text-xl font-bold">{author?.fullName}</h2>
              {own && <p className="min-h-5 text-sm text-muted-foreground">{friends && t("friendCount", { count: friends.length })}</p>}
              {!own && (
                <div className="mt-3 flex items-center gap-2">
                  <FriendButton userId={userId} />
                  <Button type="button" size="sm" variant="outline" onClick={() => links.onMessage(userId)}>
                    <MessageCircle aria-hidden="true" className="size-4" />
                    {t("message")}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setContact(true)}>
                    <Phone aria-hidden="true" className="size-4" />
                    {t("contact")}
                  </Button>
                </div>
              )}
            </div>
            {own && (
              <section className="mt-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold">{t("yourFriendsTitle")}</h3>
                  <button type="button" onClick={links.onSeeAllFriends} className="-mr-2 inline-flex h-9 items-center gap-0.5 rounded-full px-2 text-sm font-semibold text-primary outline-none hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring">
                    {t("seeAll")}
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </button>
                </div>
                {friends === null ? (
                  <div className="mt-3 grid grid-cols-3 gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-square rounded-2xl" />)}</div>
                ) : friends.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">{t("noFriends")}</p>
                ) : (
                  <ul className="mt-3 grid grid-cols-3 gap-3">
                    {friends.slice(0, 3).map((f) => (
                      <li key={f.id}>
                        <button type="button" onClick={() => links.onOpenUser(f.id)} className="flex w-full flex-col items-center gap-1.5 rounded-2xl p-1 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                          <AuthorAvatar url={f.avatarUrl} fallback={firstLetter(f.fullName)} className="aspect-square w-full rounded-2xl bg-primary text-3xl font-bold text-primary-foreground" />
                          <span className="w-full truncate text-center text-sm font-medium">{f.fullName}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
            <h3 className={own ? "mt-6 text-lg font-bold" : "mt-6 text-sm font-semibold text-muted-foreground"}>{own ? t("yourPosts") : t("posts")}</h3>
          </div>
        )}
      />
      {contact && <AuthorContactDialog authorId={userId} onClose={() => setContact(false)} />}
    </div>
  );
}

/** A group: cover, name, members, join or leave, then the group's posts. */
function GroupView({ groupId, onBack, links }: { groupId: string; onBack: () => void; links: Links }) {
  const t = useTranslations("communityMobile");
  const locale = useLocale();
  const [group, setGroup] = useState<GroupItem | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    loadGroupsAction(locale).then((res) => { if (active && res.ok) setGroup(res.data.find((g) => g.id === groupId) ?? null); });
    return () => { active = false; };
  }, [groupId, locale]);

  const toggle = () => group && startTransition(async () => {
    const res = await setGroupMembershipAction(group.id, !group.isMember);
    if (res.ok) setGroup({ ...group, isMember: !group.isMember, memberCount: group.memberCount + (group.isMember ? -1 : 1) });
  });

  return (
    <div>
      <BackBar title={group?.name ?? ""} onBack={onBack} />
      <PostList
        links={links}
        groupId={groupId}
        header={() => (
          <div className="pb-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {group?.coverUrl ? <img loading="lazy" decoding="async" src={group.coverUrl} alt="" className="aspect-[16/7] w-full object-cover" /> : <div className="aspect-[16/7] w-full bg-primary-soft" />}
            <div className="px-4 pt-3">
              <h2 className="text-xl font-bold">{group?.name}</h2>
              {group && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {group.upazila && <>{group.upazila} · </>}
                  {t("members", { count: group.memberCount })}
                </p>
              )}
              {group?.description && <p className="mt-2 text-sm leading-6">{group.description}</p>}
              {group && (
                <Button type="button" size="sm" variant={group.isMember ? "outline" : "default"} className="mt-3" disabled={pending} onClick={toggle}>
                  {t(group.isMember ? "leave" : "join")}
                </Button>
              )}
            </div>
          </div>
        )}
      />
    </div>
  );
}


/** Saved post page's sub top bar: back, "Saved post", unsave. */
function SavedPostBar({ savedId, onBack }: { savedId: string; onBack: () => void }) {
  const t = useTranslations("profileMobile");
  const locale = useLocale();
  const [removing, startRemove] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const subBarButton = "grid size-11 shrink-0 place-items-center rounded-full text-primary outline-none transition-colors hover:bg-primary/10 focus-visible:bg-primary/10 disabled:opacity-50";
  const unsave = () => startRemove(async () => {
    const res = await removeSavedItemAction(savedId, locale);
    if (res.ok) onBack();
    else setError(res.message);
  });
  return (
    <>
      <div className="sticky top-[calc(4rem+1px+env(safe-area-inset-top))] z-20 flex h-12 items-center border-b border-border bg-background px-1">
        <button type="button" aria-label={t("back")} onClick={onBack} className={subBarButton}>
          <ArrowLeft aria-hidden="true" className="size-5" />
        </button>
        <h2 className="min-w-0 flex-1 truncate px-2 text-center text-sm font-semibold">{t("savedPost")}</h2>
        <button type="button" aria-label={t("unsave")} onClick={unsave} disabled={removing} className={subBarButton}>
          <BookmarkOff aria-hidden="true" className="size-5" />
        </button>
      </div>
      {error && <p role="alert" className="px-4 pt-3 text-sm text-destructive">{error}</p>}
    </>
  );
}

/** Changes the text of your own post; photos and videos stay as they are. */
function EditPostDialog({ post, onClose, onSaved }: { post: PostItem; onClose: () => void; onSaved: (body: string) => void }) {
  const t = useTranslations("communityMobile");
  const common = useTranslations("farmer");
  const locale = useLocale();
  const [body, setBody] = useState(post.body);
  const [error, setError] = useState("");
  const [saving, startSave] = useTransition();
  const save = () => startSave(async () => {
    const res = await editCommunityPostAction(post.id, body, locale);
    if (res.ok) onSaved(body.trim());
    else setError(res.message);
  });
  return (
    <FormDialog title={t("editPost")} onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <label className="block space-y-1.5 text-sm font-medium">
          <span>{t("postText")}</span>
          <MicField multiline>
            <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={500} rows={5} required className="w-full resize-none rounded-xl border border-input bg-field px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </MicField>
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>{common("formCancel")}</Button>
          <Button type="submit" disabled={saving || !body.trim()}>{saving ? common("saving") : common("save")}</Button>
        </div>
      </form>
    </FormDialog>
  );
}

function DeletePostDialog({ post, onClose, onDeleted }: { post: PostItem; onClose: () => void; onDeleted: () => void }) {
  const t = useTranslations("communityMobile");
  const common = useTranslations("farmer");
  const locale = useLocale();
  const [error, setError] = useState("");
  const [deleting, startDelete] = useTransition();
  const remove = () => startDelete(async () => {
    const res = await deleteCommunityPostAction(post.id, locale);
    if (res.ok) onDeleted();
    else setError(res.message);
  });
  return (
    <FormDialog title={t("deletePostTitle")} description={t("deletePostBody")} onClose={onClose}>
      {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>{common("formCancel")}</Button>
        <Button type="button" variant="destructive" disabled={deleting} onClick={remove}>{common("deleteConfirm")}</Button>
      </div>
    </FormDialog>
  );
}

/** Community search: people whose name matches, then posts by text or author. */
function SearchView({ query, onQuery, links }: { query: string; onQuery: (query: string | null) => void; links: Links }) {
  const t = useTranslations("communityMobile");
  const [debounced, setDebounced] = useState("");
  const [people, setPeople] = useState<AuthorSummary[] | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    if (debounced.length < 2) return;
    let active = true;
    searchCommunityPeopleAction(debounced).then((res) => { if (active) setPeople(res.ok ? res.data : []); });
    return () => { active = false; };
  }, [debounced]);
  const ready = debounced.length >= 2;
  return (
    <div>
      <div className="px-4 py-3">
        <SearchField value={query} placeholder={t("searchCommunity")} onChange={onQuery} onClose={() => onQuery(null)} />
      </div>
      {!ready && <p className="px-6 py-10 text-center text-sm text-muted-foreground">{t("searchHint")}</p>}
      {ready && people && people.length > 0 && (
        <section aria-label={t("searchPeople")} className="border-t border-border pb-2">
          <h2 className="px-4 pb-1 pt-3 text-sm font-semibold text-muted-foreground">{t("searchPeople")}</h2>
          <ul>
            {people.map((person) => (
              <li key={person.id}>
                <button type="button" onClick={() => links.onOpenUser(person.id)} className="flex w-full items-center gap-3 px-4 py-2 text-left outline-none hover:bg-muted focus-visible:bg-muted">
                  <AuthorAvatar url={person.avatarUrl} fallback={firstLetter(person.fullName)} className="size-10 rounded-full bg-primary-soft text-base font-bold text-primary" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{person.fullName}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ready && (
        <section aria-label={t("searchPosts")}>
          <h2 className="px-4 pb-2 pt-3 text-sm font-semibold text-muted-foreground">{t("searchPosts")}</h2>
          <PostList key={debounced} links={links} query={debounced} />
        </section>
      )}
    </div>
  );
}
