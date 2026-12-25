"use client";

import { useEffect, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bell, Bookmark, Flag, MessageSquare, Plus, Sparkles, ThumbsUp, X } from "lucide-react";
import { AuthorAvatar } from "./author-avatar";
import { Button } from "@/components/ui/button";
import {
  loadCommunityFeedAction,
  loadNotificationsAction,
  markNotificationsReadAction,
  setPostLikedAction,
} from "@/app/[locale]/community-actions";
import { setSavedAction } from "@/app/[locale]/farmer-actions";
import type { NotificationItem, PostItem } from "@/server/community/community";
import { AuthorContactDialog, CommentsSheet, FriendRequestButtons, ReportDialog } from "@/components/farmer/community-dialogs";
import { ComposeDialog } from "@/components/farmer/community-compose";

function initials(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}

export function timeAgo(iso: string, now: number, locale: string, justNow: string): string {
  const seconds = (now - new Date(iso).getTime()) / 1000;
  if (seconds < 60) return justNow;
  const formatter = new Intl.RelativeTimeFormat(locale === "bn" ? "bn-BD" : "en", { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [unit, size] of units) {
    if (seconds >= size) return formatter.format(-Math.floor(seconds / size), unit);
  }
  return justNow;
}

export function FarmerCommunity({ onAskAi }: { onAskAi: (postId: string) => void }) {
  const t = useTranslations("community");
  const common = useTranslations("farmer");
  const locale = useLocale();

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [loadingMore, startLoadMore] = useTransition();
  const [now] = useState(() => Date.now());

  const [composeOpen, setComposeOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [reportPostId, setReportPostId] = useState<string | null>(null);
  const [contactAuthorId, setContactAuthorId] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  const applyFirstPage = (res: Awaited<ReturnType<typeof loadCommunityFeedAction>>) => {
    if (res.ok) {
      setPosts(res.data.items);
      setNextCursor(res.data.nextCursor);
      setError(false);
    } else {
      setError(true);
    }
  };

  useEffect(() => {
    let active = true;
    loadCommunityFeedAction().then((res) => {
      if (!active) return;
      applyFirstPage(res);
      setLoading(false);
    });
    loadNotificationsAction().then((res) => {
      if (active && res.ok) setUnreadCount(res.data.unreadCount);
    });
    return () => {
      active = false;
    };
    // applyFirstPage only sets state; it is stable in effect.
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const reloadFeed = () => {
    setLoading(true);
    loadCommunityFeedAction().then((res) => {
      applyFirstPage(res);
      setLoading(false);
    });
  };

  const handleToggleSaved = (post: PostItem) => {
    const next = !post.savedByMe;
    updatePost(post.id, (p) => ({ ...p, savedByMe: next }));
    void setSavedAction("post", { id: post.id, saved: next }, locale).then((outcome) => {
      if (!outcome.ok) updatePost(post.id, (p) => ({ ...p, savedByMe: !next }));
    });
  };

  const updatePost = (postId: string, change: (post: PostItem) => PostItem) => {
    setPosts((current) => current.map((post) => (post.id === postId ? change(post) : post)));
  };

  const handleLoadMore = () => {
    if (!nextCursor) return;
    startLoadMore(async () => {
      const res = await loadCommunityFeedAction(nextCursor);
      if (res.ok) {
        setPosts((current) => [...current, ...res.data.items]);
        setNextCursor(res.data.nextCursor);
      } else {
        setToast(t("unavailable"));
      }
    });
  };

  const handleToggleLike = async (post: PostItem) => {
    const next = !post.likedByMe;
    updatePost(post.id, (p) => ({ ...p, likedByMe: next, likeCount: p.likeCount + (next ? 1 : -1) }));
    const res = await setPostLikedAction(post.id, next, locale);
    if (res.ok) {
      updatePost(post.id, (p) => ({ ...p, likedByMe: res.data.likedByMe, likeCount: res.data.likeCount }));
    } else {
      updatePost(post.id, (p) => ({ ...p, likedByMe: post.likedByMe, likeCount: post.likeCount }));
      setToast(common("sectionError"));
    }
  };

  const handleToggleNotifications = async () => {
    const opening = !notifOpen;
    setNotifOpen(opening);
    if (!opening) return;
    const res = await loadNotificationsAction();
    if (res.ok) {
      setNotifications(res.data.items);
      setUnreadCount(0);
      if (res.data.unreadCount > 0) await markNotificationsReadAction();
    }
  };

  const notificationText = (item: NotificationItem) => {
    const name = item.actor.fullName;
    if (item.kind === "FRIEND_REQUEST") return t("sentFriendRequest", { name });
    if (item.kind === "FRIEND_ACCEPT") return t("acceptedFriendRequest", { name });
    return item.kind === "LIKE" ? t("likedYourPost", { name }) : t("commentedOnYourPost", { name });
  };

  return (
    <div className="space-y-6" data-testid="farmer-community">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-3xl border border-primary/25 bg-primary-soft p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <MessageSquare className="size-4.5" aria-hidden="true" />
            <span>{t("title")}</span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button type="button" onClick={() => setComposeOpen(true)} className="shrink-0">
            <Plus className="size-4" aria-hidden="true" />
            {t("newQuestion")}
          </Button>
          <div className="relative">
            <button
              type="button"
              aria-label={t("notifications")}
              aria-expanded={notifOpen}
              onClick={handleToggleNotifications}
              className="relative grid size-10 place-items-center rounded-xl border border-border bg-card text-foreground transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Bell className="size-5" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-destructive px-1 text-[0.65rem] font-semibold text-destructive-foreground">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
            {notifOpen && (
              <div role="dialog" aria-label={t("notifications")} className="absolute right-0 top-12 z-40 w-[min(90vw,22rem)] rounded-2xl border border-border bg-card p-3 shadow-xl">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold">{t("notifications")}</p>
                  <button type="button" aria-label={common("close")} onClick={() => setNotifOpen(false)} className="grid size-7 place-items-center rounded-lg hover:bg-muted">
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">{t("noNotifications")}</p>
                ) : (
                  <ul className="max-h-80 space-y-2 overflow-y-auto">
                    {notifications.map((item) => (
                      <li key={item.id} className={`rounded-xl p-3 text-sm ${item.isRead ? "bg-muted/40" : "bg-primary-soft"}`}>
                        <p className="font-medium">{notificationText(item)}</p>
                        {item.postPreview && <p className="mt-1 truncate text-xs text-muted-foreground">{item.postPreview}</p>}
                        {item.friendRequestPending && <FriendRequestButtons requesterId={item.actor.id} />}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Feed states */}
      {loading && (
        <div className="space-y-4 animate-pulse">
          <div className="h-40 rounded-2xl bg-muted" />
          <div className="h-40 rounded-2xl bg-muted" />
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-destructive/20 bg-destructive-soft p-6 text-center">
          <p className="text-sm text-destructive">{t("unavailable")}</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={reloadFeed}>
            {t("retry")}
          </Button>
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="rounded-3xl border border-dashed border-border p-8 text-center">
          <MessageSquare className="mx-auto size-10 text-primary" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      )}

      {/* Post feed */}
      {!loading && !error && posts.length > 0 && (
        <ul className="space-y-4">
          {posts.map((post) => (
            <li key={post.id}>
              <article className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setContactAuthorId(post.author.id)}
                  aria-label={`${post.author.fullName} — ${t("contactTitle")}`}
                  className="flex min-w-0 items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <AuthorAvatar url={post.author.avatarUrl} fallback={initials(post.author.fullName)} className="size-10 shrink-0 rounded-full bg-primary-soft text-sm font-semibold text-primary" />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold">{post.author.fullName}</span>
                      {post.author.isExpert && (
                        <span className="rounded-full bg-success-soft px-2 py-0.5 text-[0.65rem] font-semibold text-success">{t("expert")}</span>
                      )}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {timeAgo(post.createdAt, now, locale, t("justNow"))}
                      {post.group && <> · {t("inGroup", { group: post.group.name })}</>}
                    </span>
                  </span>
                </button>

                <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground">{post.body}</p>

                {post.imageUrl && post.mediaType === "video" && (
                  <video src={post.imageUrl} controls playsInline preload="metadata" aria-label={t("videoAlt")} className="mt-3 max-h-96 w-full rounded-xl border border-border bg-black" />
                )}
                {post.imageUrl && post.mediaType !== "video" && (
                  // Served by our authenticated route, so next/image optimization does not apply.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={post.imageUrl}
                    alt={t("imageAlt")}
                    loading="lazy"
                    className="mt-3 max-h-96 w-full rounded-xl border border-border object-cover"
                  />
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(post)}
                    aria-pressed={post.likedByMe}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${post.likedByMe ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                  >
                    <ThumbsUp className="size-3.5" aria-hidden="true" />
                    {post.likedByMe ? t("unlike") : t("like")} · {post.likeCount}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommentPostId(post.id)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
                  >
                    <MessageSquare className="size-3.5" aria-hidden="true" />
                    {t("comments", { count: post.commentCount })}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSaved(post)}
                    aria-pressed={post.savedByMe}
                    aria-label={t(post.savedByMe ? "unsave" : "save")}
                    className={`inline-flex items-center rounded-full px-2.5 py-1.5 transition ${post.savedByMe ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                  >
                    <Bookmark className={`size-3.5 ${post.savedByMe ? "fill-current" : ""}`} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAskAi(post.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary-soft px-3 py-1.5 text-xs font-medium text-primary transition hover:bg-primary hover:text-primary-foreground"
                  >
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    {t("askAi")}
                  </button>
                  {!post.isOwn && (
                    <button
                      type="button"
                      onClick={() => setReportPostId(post.id)}
                      disabled={post.reportedByMe}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-destructive disabled:cursor-default disabled:hover:text-muted-foreground"
                    >
                      <Flag className="size-3.5" aria-hidden="true" />
                      {post.reportedByMe ? t("reported") : t("report")}
                    </button>
                  )}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && nextCursor && (
        <div className="flex justify-center">
          <Button type="button" variant="outline" onClick={handleLoadMore} disabled={loadingMore}>
            {loadingMore ? common("loading") : t("loadMore")}
          </Button>
        </div>
      )}

      {toast && (
        <p role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-foreground px-4 py-2.5 text-xs font-medium text-background shadow-lg md:bottom-8">
          {toast}
        </p>
      )}

      {composeOpen && (
        <ComposeDialog
          locale={locale}
          onClose={() => setComposeOpen(false)}
          onPosted={(message) => {
            setComposeOpen(false);
            setToast(message);
            reloadFeed();
          }}
        />
      )}

      {commentPostId && (
        <CommentsSheet
          postId={commentPostId}
          locale={locale}
          onClose={() => setCommentPostId(null)}
          onCommentAdded={() => updatePost(commentPostId, (p) => ({ ...p, commentCount: p.commentCount + 1 }))}
        />
      )}

      {reportPostId && (
        <ReportDialog
          postId={reportPostId}
          locale={locale}
          onClose={() => setReportPostId(null)}
          onReported={(message) => {
            updatePost(reportPostId, (p) => ({ ...p, reportedByMe: true }));
            setReportPostId(null);
            setToast(message);
          }}
        />
      )}

      {contactAuthorId && <AuthorContactDialog authorId={contactAuthorId} onClose={() => setContactAuthorId(null)} />}
    </div>
  );
}
