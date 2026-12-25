"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Bell, CalendarClock, ListPlus, SirenOff, TimerOff, type LucideIcon } from "lucide-react";
import { loadNotificationsAction, markNotificationsReadAction } from "@/app/[locale]/community-actions";
import type { NotificationItem } from "@/server/community/community";
import { AuthorAvatar } from "@/components/farmer/author-avatar";
import { FriendRequestButtons } from "@/components/farmer/community-dialogs";
import { Skeleton } from "@/components/ui/skeleton";
import { firstLetter } from "./community-ui";
import { shortTimeParts } from "./short-time";

/** Icons for the notifications the app raises itself; the others show the person who acted. */
const kindIcons: Partial<Record<NotificationItem["kind"], { icon: LucideIcon; tone: string }>> = {
  TASK_NEW: { icon: ListPlus, tone: "bg-task/15 text-task" },
  TASK_OVERDUE: { icon: TimerOff, tone: "bg-destructive/15 text-destructive" },
  ALERT_ENDED: { icon: SirenOff, tone: "bg-warning-soft text-warning-strong" },
};

/** One line describing a notification, shared by the top bar bell and the officer and admin community feed. */
export function useNotificationText() {
  const t = useTranslations("community");
  const tn = useTranslations("notifications");
  return (item: NotificationItem) => {
    const name = item.actor?.fullName ?? "";
    const subject = item.subject ?? "";
    switch (item.kind) {
      case "FRIEND_REQUEST": return t("sentFriendRequest", { name });
      case "FRIEND_ACCEPT": return t("acceptedFriendRequest", { name });
      case "LIKE": return t("likedYourPost", { name });
      case "COMMENT": return t("commentedOnYourPost", { name });
      case "TASK_NEW": return tn("taskNew", { subject });
      case "TASK_OVERDUE": return tn("taskOverdue", { subject });
      case "ALERT_ENDED": return tn("alertEnded", { subject });
      case "MEETING_SOON": return tn("meetingSoon", { name });
    }
  };
}

/**
 * Top bar bell: unread badge, and a panel of likes, comments, friend requests, new and overdue tasks, ended
 * alerts and appointments a day away; opening it marks them read.
 */
export function NotificationsButton() {
  const nav = useTranslations("mobileNav");
  const t = useTranslations("community");
  const tm = useTranslations("communityMobile");
  const locale = useLocale();
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    loadNotificationsAction().then((res) => {
      if (!active) return;
      setFailed(!res.ok);
      if (res.ok) { setItems(res.data.items); setUnread(res.data.unreadCount); }
    });
    return () => { active = false; };
  }, []);

  const onOpenChange = (open: boolean) => {
    if (!open) return;
    setNow(Date.now());
    if (unread > 0) { setUnread(0); void markNotificationsReadAction(); }
  };

  const text = useNotificationText();
  const number = new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en");
  const ago = (iso: string) => {
    const [n, unit] = shortTimeParts(now - new Date(iso).getTime());
    return tm(`time_${unit}`, { n: number.format(n) });
  };

  return (
    <PopoverPrimitive.Root onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger
        aria-label={unread > 0 ? `${nav("notifications")} (${unread})` : nav("notifications")}
        className="relative grid size-11 shrink-0 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted active:bg-muted data-[state=open]:bg-muted"
      >
        <Bell aria-hidden="true" className="size-[1.35rem]" />
        {unread > 0 && (
          <span aria-hidden="true" className="absolute right-1 top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-destructive px-1 text-[0.65rem] font-bold leading-none text-destructive-foreground">
            {unread > 9 ? "9+" : number.format(unread)}
          </span>
        )}
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={8}
          collisionPadding={8}
          className="z-50 flex max-h-[min(70vh,32rem)] w-[min(92vw,24rem)] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <p className="border-b border-border px-4 py-3 text-base font-bold">{nav("notifications")}</p>
          <div className="overflow-y-auto">
            {items === null && !failed && <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}</div>}
            {failed && <p className="px-4 py-6 text-center text-sm text-destructive">{tm("loadFailed")}</p>}
            {items?.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted-foreground">{t("noNotifications")}</p>}
            {items && items.length > 0 && (
              <ul className="divide-y divide-border">
                {items.map((item) => (
                  <li key={item.id} className={`flex gap-3 px-4 py-3 ${item.isRead ? "" : "bg-primary-soft/60"}`}>
                    <NotificationAvatar item={item} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-snug"><span className="font-medium">{text(item)}</span> <span className="text-xs text-muted-foreground">· {ago(item.createdAt)}</span></p>
                      {item.postPreview && <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.postPreview}</p>}
                      {item.friendRequestPending && item.actor && <FriendRequestButtons requesterId={item.actor.id} />}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

function NotificationAvatar({ item }: { item: NotificationItem }) {
  const kind = kindIcons[item.kind];
  if (kind || !item.actor) {
    const Icon = kind?.icon ?? CalendarClock;
    return <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-full ${kind?.tone ?? "bg-primary-soft text-primary"}`}><Icon className="size-5" /></span>;
  }
  return <AuthorAvatar url={item.actor.avatarUrl} fallback={firstLetter(item.actor.fullName)} className="size-10 shrink-0 rounded-full bg-primary text-sm font-bold text-primary-foreground" />;
}
