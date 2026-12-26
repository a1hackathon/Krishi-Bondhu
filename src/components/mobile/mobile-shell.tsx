"use client";

import { createElement, useEffect, useRef, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useLocale, useTranslations } from "next-intl";
import { CalendarClock, House, HandCoins, Map as MapIcon, ListChecks, Menu, Wheat, Siren, Sparkles, Sprout, X, Stethoscope, UserGroup, UserRound, Zap, type LucideIcon } from "lucide-react";
import { useWeather, weatherIcon } from "@/components/weather";
import { AlertList } from "./alert-card";
import { AllAlerts } from "./all-alerts";
import { CashflowWidget } from "./cashflow-widget";
import { CropDeck } from "./crop-deck";
import { FinanceWindow } from "./finance-window";
import { CropTrackerWindow } from "./crop-tracker-window";
import { SuggestionsWindow } from "./suggestions-window";
import { AppointmentsWindow, ConsultWindow } from "./consult-window";
import { CommunityWindow, type Section as CommunitySection } from "./community-window";
import { SavedItemWindow, SavedWindow } from "./saved-window";
import { MeWindow } from "./me-window";
import { FriendsWindow } from "./community-social";
import { AccountInfoWindow } from "./account-info-window";
import { AuthorAvatar } from "@/components/farmer/author-avatar";
import type { SavedItem } from "@/server/farmer/saved";
import { KrishiAiAssistant } from "@/components/farmer/krishi-ai-assistant";
import { ReadingBar } from "@/components/voice/voice";
import { TaskWidget } from "./task-widget";
import { TasksWindow } from "./tasks-window";
import { fabClass } from "./window-toolbar";
import type { AccountProfile } from "@/server/profile";
import { NotificationsButton } from "./notifications-button";
import { LandCard } from "@/components/farmer/land-and-crop-cards";

type Tab = { id: "home" | "suggestions" | "community" | "consult" | "you"; icon: LucideIcon };

// Bottom app bar of the mobile redesign: window title as the label, its icon above it.
// Labels live in the `mobileNav` messages so they can differ from the current workspace's wording.
const tabs: Tab[] = [
  { id: "home", icon: House },
  { id: "suggestions", icon: Zap },
  { id: "community", icon: UserGroup },
  { id: "consult", icon: Stethoscope },
  { id: "you", icon: UserRound },
];

type Window = Tab["id"] | "assistant" | "allAlerts" | "tasks" | "finance" | "cropTracker" | "saved" | "savedItem" | "appointments" | "land" | "accountInfo" | "friends";

// List windows put their own actions (search, selection) in the top bar and their own add FAB.
const listWindows: Window[] = ["tasks", "finance", "cropTracker"];
const noFab: Window[] = ["assistant", "allAlerts", "community", "savedItem", "consult", "appointments", "you", "saved", "accountInfo", "friends"];
// Windows opened from Me; Back on Me skips them and returns to where Me was opened from.
const meChildren: Window[] = ["you", "accountInfo", "friends", "saved", "savedItem"];

/**
 * The farmer app. Phones: top bar, navigation drawer, bottom bar and the Krishi AI FAB.
 * Desktop (lg and up): drawer and bottom bar become one fixed sidebar with a Krishi AI button, and content widens.
 */
export function MobileShell({ profile, weatherPlace, appVersion, startOnMe = false }: { profile: AccountProfile; weatherPlace: string | null; appVersion: string; startOnMe?: boolean }) {
  const t = useTranslations("workspace");
  const nav = useTranslations("mobileNav");
  // Krishi AI opens from the FAB; Alerts, Tasks and Finance from the drawer; none is a bottom bar tab.
  const [active, setActive] = useState<Window>(startOnMe ? "you" : "home");
  // Drop ?w=you once used, so a later reload starts on Home.
  useEffect(() => { if (startOnMe) window.history.replaceState(null, "", window.location.pathname); }, [startOnMe]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // The Tasks and Finance windows put their search and selection actions here, in place of the weather.
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  // A crop tapped on the Home deck, opened in the Crop tracker; a question sent once to Krishi AI.
  const [focusCrop, setFocusCrop] = useState<string | null>(null);
  const [aiPrompt, setAiPrompt] = useState<string | null>(null);
  const [openSaved, setOpenSaved] = useState<{ item: SavedItem; from: Window } | null>(null);
  // A community post sent to Krishi AI as read-only context with Ask AI.
  const [aiPostId, setAiPostId] = useState<string | null>(null);
  // Back from a post opened in Community's Saved tab returns to that tab; other ways in start at the feed.
  const [communityStart, setCommunityStart] = useState<CommunitySection>("feed");
  // A friend's profile or chat opened from the Friends window.
  const [communityTarget, setCommunityTarget] = useState<{ kind: "user" | "thread"; id: string } | null>(null);
  const beforeMe = useRef<Window>("home");
  useEffect(() => () => { if (!meChildren.includes(active)) beforeMe.current = active; }, [active]);
  // A saved item opens inside the Community window.
  const shown = active === "savedItem" ? "community" : active;
  // Windows opened from Me keep Me selected in the bottom bar.
  const tabShown: Window = ["accountInfo", "friends", "saved"].includes(active) ? "you" : shown;
  const askAi = (prompt: string) => { setAiPrompt(prompt); setActive("assistant"); };
  const open = (window: Window) => { setFocusCrop(null); setCommunityStart("feed"); setCommunityTarget(null); setActive(window); };
  const openCommunity = (section: CommunitySection, target: { kind: "user" | "thread"; id: string } | null = null) => {
    setCommunityStart(section); setCommunityTarget(target); setActive("community");
  };

  return (
    <div className="min-h-dvh bg-background">
      {/* Me has its own back and more buttons in place of the top bar on phones. */}
      <header className={`${active === "you" ? "hidden lg:block" : ""} fixed inset-x-0 top-0 z-30 border-b border-border bg-card pt-[env(safe-area-inset-top)] shadow-[0_6px_20px_-14px_oklch(0.3_0.04_140/0.35)]`}>
        <div className="relative mx-auto flex h-16 max-w-lg items-center gap-1 px-2 lg:max-w-none lg:px-4">
          <div className="hidden w-68 shrink-0 items-center gap-3 lg:flex">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Sprout className="size-5" /></span>
            <span className="text-lg font-bold tracking-tight">{nav("appName")}</span>
          </div>
          <button type="button" aria-label={nav("menu")} aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)} className="grid size-11 shrink-0 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted active:bg-muted lg:hidden">
            <Menu aria-hidden="true" className="size-[1.35rem]" />
          </button>
          {/* On desktop the title sits centred over the content column, right of the sidebar. */}
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight lg:pointer-events-none lg:absolute lg:inset-y-0 lg:left-72 lg:right-0 lg:m-auto lg:flex lg:max-w-md lg:items-center lg:justify-center lg:text-xl">{shown === "home" ? <><span className="lg:hidden">{nav("appName")}</span><span className="hidden lg:inline">{nav("home")}</span></> : nav(shown)}</h1>
          <div aria-hidden="true" className="hidden flex-1 lg:block" />
          {listWindows.includes(active) || active === "community" ? <div ref={setToolbar} className="flex items-center" /> : <WeatherLabel place={weatherPlace ?? nav("defaultPlace")} />}
          <NotificationsButton />
          <button type="button" aria-label={nav("you")} onClick={() => open("you")} className="ml-1 hidden shrink-0 rounded-full outline-none ring-offset-2 ring-offset-card transition hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-ring lg:block">
            <AuthorAvatar url={profile.avatarUrl} fallback={profile.fullName.trim().charAt(0).toUpperCase()} className="size-10 rounded-full bg-primary font-semibold text-primary-foreground" />
          </button>
        </div>
      </header>

      <DesktopSidebar appVersion={appVersion} active={tabShown} onSelect={open} />

      <main aria-label={nav(shown)} className="min-h-dvh lg:pl-72">
        {/* Every window, Home included, is one centred column; desktop only widens it a little. */}
        <div className={`mx-auto max-w-lg px-4 pb-40 lg:max-w-2xl lg:px-8 lg:pb-12 lg:pt-24 ${active === "you" ? "pt-[calc(0.5rem+env(safe-area-inset-top))]" : "pt-[calc(5rem+env(safe-area-inset-top))]"}`}>
        {/* AI Help on an alert opens the Krishi AI window. */}
        {active === "home" && (
          <div className="space-y-4">
            <AlertList onAiHelp={askAi} />
            <CropDeck onOpen={(id) => { setFocusCrop(id); setActive("cropTracker"); }} />
            <TaskWidget onSeeAll={() => setActive("tasks")} />
            <CashflowWidget onSeeMore={() => setActive("finance")} />
          </div>
        )}
        {active === "allAlerts" && <AllAlerts onAiHelp={askAi} />}
        {active === "tasks" && <TasksWindow toolbar={toolbar} />}
        {active === "finance" && <FinanceWindow toolbar={toolbar} />}
        {active === "cropTracker" && (
          <CropTrackerWindow toolbar={toolbar} focusId={focusCrop} onAsk={askAi} />
        )}
        {active === "assistant" && (
          <KrishiAiAssistant layout="window" onOpenWindow={open} autoPrompt={aiPrompt} onAutoPromptUsed={() => setAiPrompt(null)} contextPostId={aiPostId} onContextUsed={() => setAiPostId(null)} />
        )}
        {(active === "community" || (active === "savedItem" && openSaved?.item.kind === "post" && openSaved.item.postId)) && (
          <CommunityWindow
            toolbar={toolbar}
            key={active}
            initialSection={communityStart}
            startWith={active === "community" ? communityTarget ?? undefined : undefined}
            savedPost={active === "savedItem" && openSaved?.item.postId ? { savedId: openSaved.item.id, postId: openSaved.item.postId } : undefined}
            onCloseSaved={() => { if (!openSaved) return; setCommunityStart(openSaved.from === "community" ? "saved" : "feed"); setActive(openSaved.from); }}
            onAskAi={(postId) => { setAiPostId(postId); setAiPrompt(nav("askAiAboutPost")); setActive("assistant"); }}
            onOpenSaved={(item) => { setOpenSaved({ item, from: "community" }); setActive("savedItem"); }}
          />
        )}
        {active === "suggestions" && <SuggestionsWindow />}
        {active === "consult" && <ConsultWindow onSeeAppointments={() => setActive("appointments")} />}
        {active === "appointments" && <AppointmentsWindow />}
        {active === "land" && <LandCard />}
        {active === "you" && (
          <MeWindow
            profile={profile}
            links={{
              onBack: () => setActive(beforeMe.current),
              onOpenProfile: () => openCommunity("profile"),
              onOpenAccount: () => setActive("accountInfo"),
              onOpenFriends: () => setActive("friends"),
              onOpenSaved: () => setActive("saved"),
            }}
          />
        )}
        {active === "accountInfo" && <AccountInfoWindow key={`${profile.fullName}|${profile.location ? `${profile.location.upazilaId}-${profile.location.areaId}` : ""}`} profile={profile} />}
        {active === "friends" && <FriendsWindow onOpenUser={(id) => openCommunity("feed", { kind: "user", id })} onMessage={(id) => openCommunity("messages", { kind: "thread", id })} />}
        {active === "saved" && <SavedWindow onOpen={(item) => { setOpenSaved({ item, from: "saved" }); setActive("savedItem"); }} />}
        {active === "savedItem" && openSaved?.item.kind === "suggestion" && <SavedItemWindow item={openSaved.item} onBack={() => { setCommunityStart(openSaved.from === "community" ? "saved" : "feed"); setActive(openSaved.from); }} />}
        </div>
      </main>
      <ReadingBar />

      <NavigationDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        appVersion={appVersion}
        active={active}
        onSelect={(window) => { open(window); setDrawerOpen(false); }}
      />

      {/* Primary action of the screen: open Krishi AI. List windows show their own add FAB; Krishi AI itself needs none. */}
      {/* Suggestions has its own refresh FAB; Community, Consult and Appointments have none. */}
      {!listWindows.includes(active) && !noFab.includes(active) && active !== "suggestions" && (
        <button
          type="button"
          aria-label={nav("assistant")}
          onClick={() => setActive("assistant")}
          className={`${fabClass} lg:hidden`}
        >
          <Sparkles aria-hidden="true" className="size-6" />
        </button>
      )}

      <nav aria-label={t("bottomBar")} className="fixed inset-x-0 bottom-0 z-30 lg:hidden border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_-12px_oklch(0.3_0.04_140/0.3)]">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map(({ id, icon: Icon }) => {
            const selected = id === tabShown;
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={selected ? "page" : undefined}
                  onClick={() => open(id)}
                  className={`flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1 pb-2 pt-2.5 text-[0.7rem] leading-tight outline-none transition-colors focus-visible:bg-muted ${selected ? "font-semibold text-primary" : "font-medium text-muted-foreground hover:text-foreground"}`}
                >
                  <span aria-hidden="true" className={`grid h-8 w-14 place-items-center rounded-full transition-colors duration-200 ${selected ? "bg-primary-soft" : ""}`}>
                    <Icon className="size-[1.35rem]" strokeWidth={selected ? 2.4 : 2} />
                  </span>
                  <span className="max-w-full truncate">{nav(id)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

/** Current temperature (large, bold) over the place it was fetched for (small, dimmed), with a condition icon. */
function WeatherLabel({ place }: { place: string }) {
  const nav = useTranslations("mobileNav");
  const locale = useLocale();
  const { weather, loading } = useWeather();
  const temp = weather ? `${new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-US").format(weather.tempC)}°C` : loading ? "…" : "—";
  const description = weather ? `${temp}, ${weather.conditionText}, ${place}` : loading ? place : `${nav("weatherUnavailable")}, ${place}`;

  return (
    <div role="group" aria-label={description} className="flex min-w-0 shrink items-center gap-2">
      <div aria-hidden="true" className="min-w-0 text-right">
        <p className="text-lg font-bold leading-tight tabular-nums">{temp}</p>
        <p className="truncate text-xs leading-tight text-muted-foreground">{place}</p>
      </div>
      {createElement(weatherIcon(weather?.conditionCode ?? null, weather?.isDay ?? true), { "aria-hidden": true, className: `size-7 shrink-0 ${weather ? "text-info" : "text-muted-foreground"}` })}
    </div>
  );
}

/** Windows reached from the drawer (phones) or the lower part of the sidebar (desktop). */
const drawerItems: { id: Window; icon: LucideIcon }[] = [
  { id: "allAlerts", icon: Siren },
  { id: "tasks", icon: ListChecks },
  { id: "finance", icon: HandCoins },
  { id: "cropTracker", icon: Wheat },
  { id: "land", icon: MapIcon },
  { id: "appointments", icon: CalendarClock },
];

/** Desktop sidebar: Krishi AI first, the bottom bar's tabs, then the drawer's windows; the version at the foot. */
function DesktopSidebar({ appVersion, active, onSelect }: { appVersion: string; active: Window; onSelect: (window: Window) => void }) {
  const nav = useTranslations("mobileNav");
  const item = (id: Window, Icon: LucideIcon) => (
    <li key={id}>
      <button
        type="button"
        aria-current={active === id ? "page" : undefined}
        onClick={() => onSelect(id)}
        className={`flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${active === id ? "bg-primary-soft font-semibold text-primary" : "text-foreground/85 hover:bg-muted hover:text-foreground"}`}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={active === id ? 2.4 : 2} />
        {nav(id)}
      </button>
    </li>
  );
  return (
    <nav aria-label={nav("menu")} className="fixed bottom-0 left-0 top-[calc(4rem+1px)] z-20 hidden w-72 flex-col overflow-y-auto border-r border-border bg-card px-4 py-5 lg:flex">
      <button
        type="button"
        onClick={() => onSelect("assistant")}
        aria-current={active === "assistant" ? "page" : undefined}
        className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-[0_6px_16px_-6px_oklch(0.3_0.08_150/0.5)] outline-none transition hover:bg-primary/90 focus-visible:ring-4 focus-visible:ring-ring/40"
      >
        <Sparkles aria-hidden="true" className="size-5" />
        {nav("assistant")}
      </button>
      <ul className="mt-5 space-y-1">{tabs.map(({ id, icon }) => item(id, icon))}</ul>
      <div className="my-4 border-t border-border" />
      <ul className="space-y-1">{drawerItems.map(({ id, icon }) => item(id, icon))}</ul>
      <p className="mt-auto px-3 pt-6 text-xs text-muted-foreground">{nav("appName")} · {nav("version", { version: appVersion })}</p>
    </nav>
  );
}

/** Left-side navigation drawer: brand banner (a mini version of the desktop sign-in panel), then destinations. */
function NavigationDrawer({ open, onOpenChange, appVersion, active, onSelect }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appVersion: string;
  active: Window;
  onSelect: (window: Window) => void;
}) {
  const nav = useTranslations("mobileNav");
  // Krishi AI leads the drawer, as it leads the desktop sidebar.
  const items: { id: Window; icon: LucideIcon }[] = [{ id: "assistant", icon: Sparkles }, ...drawerItems];
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/45 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-[min(20rem,85vw)] flex-col overflow-y-auto bg-card pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left">
          <DialogPrimitive.Title className="sr-only">{nav("menu")}</DialogPrimitive.Title>
          <div className="relative overflow-hidden bg-brand-panel px-5 pb-5 pt-[calc(1.25rem+env(safe-area-inset-top))] text-brand-panel-foreground">
            {/* The concentric rings of the desktop sign-in panel, scaled down. */}
            <div aria-hidden="true" className="absolute inset-0 opacity-15">
              <div className="absolute -right-12 -top-10 size-44 rounded-full border border-current" />
              <div className="absolute -right-4 top-2 size-32 rounded-full border border-current" />
              <div className="absolute -bottom-24 -left-10 size-52 rounded-full border border-current" />
            </div>
            <DialogPrimitive.Close aria-label={nav("closeMenu")} className="absolute right-2 top-[calc(0.5rem+env(safe-area-inset-top))] grid size-11 place-items-center rounded-full outline-none hover:bg-brand-panel-foreground/10 focus-visible:bg-brand-panel-foreground/15">
              <X aria-hidden="true" className="size-5" />
            </DialogPrimitive.Close>
            <span aria-hidden="true" className="relative grid size-12 place-items-center rounded-2xl bg-brand-panel-foreground/15 ring-1 ring-brand-panel-foreground/25"><Sprout className="size-7" /></span>
            <p className="relative mt-4 text-xl font-semibold tracking-tight">{nav("appName")}</p>
            <p className="relative mt-0.5 text-sm text-brand-panel-foreground/80">{nav("version", { version: appVersion })}</p>
          </div>
          <ul className="space-y-1 p-3">
            {items.map(({ id, icon: Icon }) => (
              <li key={id}>
                <button
                  type="button"
                  aria-current={active === id ? "page" : undefined}
                  onClick={() => onSelect(id)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${active === id ? "bg-primary-soft text-primary" : "text-foreground hover:bg-muted"}`}
                >
                  <Icon aria-hidden="true" className="size-5 shrink-0" />
                  {nav(id)}
                </button>
              </li>
            ))}
          </ul>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
