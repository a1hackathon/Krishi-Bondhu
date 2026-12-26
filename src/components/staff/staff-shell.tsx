"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { CalendarDays, ClipboardList, House, MessageCircle, Search, Siren, Sprout, UserGroup, UserRound, Users, type LucideIcon } from "lucide-react";
import { loadOpenReportCountAction } from "@/app/[locale]/workspace-actions";
import { AccountDirectory, AdminHome, AlertDirectory, ReportDirectory } from "@/components/admin/admin-workspace";
import { AuthorAvatar } from "@/components/farmer/author-avatar";
import { AccountInfoWindow } from "@/components/mobile/account-info-window";
import { MeWindow } from "@/components/mobile/me-window";
import { CommunityWindow } from "@/components/mobile/community-window";
import { SearchField } from "@/components/mobile/window-toolbar";
import type { AccountListRole } from "@/server/admin-workspace";
import { OfficerHome, OfficerMessages, OfficerScheduleView } from "@/components/officer/officer-workspace";
import { OfficerVerificationPanel } from "./officer-verification";
import type { AccountProfile } from "@/server/profile";

type Window = "home" | "schedule" | "messages" | "community" | "accounts" | "alerts" | "reports" | "you" | "accountInfo";
type Tab = { id: Window; icon: LucideIcon };

const tabsByRole: Record<"OFFICER" | "ADMIN", Tab[]> = {
  OFFICER: [
    { id: "home", icon: House },
    { id: "schedule", icon: CalendarDays },
    { id: "messages", icon: MessageCircle },
    { id: "community", icon: UserGroup },
    { id: "you", icon: UserRound },
  ],
  ADMIN: [
    { id: "home", icon: House },
    { id: "accounts", icon: Users },
    { id: "alerts", icon: Siren },
    { id: "reports", icon: ClipboardList },
    { id: "you", icon: UserRound },
  ],
};

/**
 * The Krishi Doctor and admin app, built like the farmer app: top bar with the window title, bottom bar on phones,
 * a fixed sidebar on desktop (lg and up), and one centred column of cards.
 */
export function StaffShell({ profile, appVersion, startOnMe = false }: { profile: AccountProfile & { role: "OFFICER" | "ADMIN" }; appVersion: string; startOnMe?: boolean }) {
  const t = useTranslations("workspace");
  const nav = useTranslations("mobileNav");
  const tabs = tabsByRole[profile.role];
  const [active, setActive] = useState<Window>(startOnMe ? "you" : "home");
  // Drop ?w=you once used, so a later reload starts on Home.
  useEffect(() => { if (startOnMe) window.history.replaceState(null, "", window.location.pathname); }, [startOnMe]);
  const beforeMe = useRef<Window>("home");
  useEffect(() => () => { if (active !== "you" && active !== "accountInfo") beforeMe.current = active; }, [active]);
  const tabShown: Window = active === "accountInfo" ? "you" : active;
  const label = (id: Window) => (id === "you" || id === "accountInfo" || id === "community" ? nav(id) : t(id));
  // Accounts: which list, chosen there or by a Home tile; the top bar's search slot (Accounts and Community).
  const [accountsRole, setAccountsRole] = useState<AccountListRole>("FARMER");
  const openAccounts = (role: AccountListRole) => { setAccountsRole(role); setActive("accounts"); };
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);

  // Open reports, shown as a badge on the Reports tab.
  const [openReports, setOpenReports] = useState<number | null>(null);
  useEffect(() => {
    if (profile.role !== "ADMIN") return;
    let alive = true;
    loadOpenReportCountAction().then((count) => { if (alive) setOpenReports(count); }).catch(() => {});
    return () => { alive = false; };
  }, [profile.role]);
  const badge = (id: Window) => (id === "reports" && openReports ? openReports : null);

  return (
    <div className="min-h-dvh bg-background">
      {/* Me has its own back and more buttons in place of the top bar on phones. */}
      <header className={`${active === "you" ? "hidden lg:block" : ""} fixed inset-x-0 top-0 z-30 border-b border-border bg-card pt-[env(safe-area-inset-top)] shadow-[0_6px_20px_-14px_oklch(0.3_0.04_140/0.35)]`}>
        <div className="relative mx-auto flex h-16 max-w-lg items-center gap-3 px-4 lg:max-w-none">
          <div className="flex shrink-0 items-center gap-3 lg:w-68">
            <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Sprout className="size-5" /></span>
            <span className="hidden text-lg font-bold tracking-tight lg:inline">{nav("appName")}</span>
          </div>
          {/* On desktop the title sits centred over the content column, right of the sidebar. */}
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight lg:pointer-events-none lg:absolute lg:inset-y-0 lg:left-72 lg:right-0 lg:m-auto lg:flex lg:max-w-md lg:items-center lg:justify-center lg:text-xl">
            {active === "home" ? <><span className="lg:hidden">{nav("appName")}</span><span className="hidden lg:inline">{t("home")}</span></> : label(active)}
          </h1>
          <div aria-hidden="true" className="hidden flex-1 lg:block" />
          {(active === "accounts" || active === "community") && <div ref={setToolbar} className="flex shrink-0 items-center" />}
          <button type="button" aria-label={nav("you")} onClick={() => setActive("you")} className="hidden shrink-0 rounded-full outline-none ring-offset-2 ring-offset-card transition hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-ring lg:block">
            <AuthorAvatar url={profile.avatarUrl} fallback={profile.fullName.trim().charAt(0).toUpperCase()} className="size-10 rounded-full bg-primary font-semibold text-primary-foreground" />
          </button>
        </div>
      </header>

      <nav aria-label={nav("menu")} className="fixed bottom-0 left-0 top-[calc(4rem+1px)] z-20 hidden w-72 flex-col overflow-y-auto border-r border-border bg-card px-4 py-5 lg:flex">
        <ul className="space-y-1">
          {tabs.map(({ id, icon: Icon }) => (
            <li key={id}>
              <button
                type="button"
                aria-current={tabShown === id ? "page" : undefined}
                onClick={() => setActive(id)}
                className={`flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${tabShown === id ? "bg-primary-soft font-semibold text-primary" : "text-foreground/85 hover:bg-muted hover:text-foreground"}`}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={tabShown === id ? 2.4 : 2} />
                <span className="flex-1">{label(id)}</span>
                {badge(id) && <span aria-hidden="true" className="min-w-5 rounded-full bg-destructive px-1.5 text-center text-xs font-semibold leading-5 text-destructive-foreground">{badge(id)}</span>}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-auto px-3 pt-6 text-xs text-muted-foreground">{nav("appName")} · {nav("version", { version: appVersion })}</p>
      </nav>

      <main aria-label={label(active)} className="min-h-dvh lg:pl-72">
        <div className={`mx-auto max-w-lg px-4 pb-40 lg:max-w-2xl lg:px-8 lg:pb-12 lg:pt-24 ${active === "you" ? "pt-[calc(0.5rem+env(safe-area-inset-top))]" : "pt-[calc(5rem+env(safe-area-inset-top))]"}`}>
          {active === "home" && (profile.role === "OFFICER" ? <OfficerHome name={profile.fullName} onSeeSchedule={() => setActive("schedule")} /> : <AdminHome name={profile.fullName} onOpenReports={() => setActive("reports")} onOpenAccounts={openAccounts} />)}
          {active === "schedule" && <OfficerScheduleView />}
          {active === "messages" && <OfficerMessages />}
          {active === "accounts" && <AccountsWindow role={accountsRole} onRole={setAccountsRole} toolbar={toolbar} />}
          {active === "community" && <CommunityWindow toolbar={toolbar} staff />}
          {active === "alerts" && <AlertDirectory />}
          {active === "reports" && <ReportDirectory onCountChange={setOpenReports} />}
          {active === "you" && <MeWindow profile={profile} links={{ onBack: () => setActive(beforeMe.current), onOpenAccount: () => setActive("accountInfo") }} />}
          {active === "accountInfo" && (
            <AccountInfoWindow key={`${profile.fullName}|${profile.location ? `${profile.location.upazilaId}-${profile.location.areaId}` : ""}`} profile={profile} />
          )}
        </div>
      </main>

      <nav aria-label={t("bottomBar")} className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_-12px_oklch(0.3_0.04_140/0.3)] lg:hidden">
        <ul className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map(({ id, icon: Icon }) => {
            const selected = id === tabShown;
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={selected ? "page" : undefined}
                  onClick={() => setActive(id)}
                  className={`relative flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1 pb-2 pt-2.5 text-[0.7rem] leading-tight outline-none transition-colors focus-visible:bg-muted ${selected ? "font-semibold text-primary" : "font-medium text-muted-foreground hover:text-foreground"}`}
                >
                  <span aria-hidden="true" className={`grid h-8 w-14 place-items-center rounded-full transition-colors duration-200 ${selected ? "bg-primary-soft" : ""}`}>
                    <Icon className="size-[1.35rem]" strokeWidth={selected ? 2.4 : 2} />
                  </span>
                  <span className="max-w-full truncate">{label(id)}</span>
                  {badge(id) && <span aria-hidden="true" className="absolute left-1/2 top-1.5 ml-2 min-w-4.5 rounded-full bg-destructive px-1 text-center text-[0.65rem] font-bold leading-4.5 text-destructive-foreground">{badge(id)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

/** Admin accounts: Farmers or Krishi Doctors (with those waiting for verification first), chosen by a segmented bar. */
function AccountsWindow({ role, onRole: setRole, toolbar }: { role: AccountListRole; onRole: (role: AccountListRole) => void; toolbar: HTMLElement | null }) {
  const t = useTranslations("workspace");
  const [query, setQuery] = useState<string | null>(null);
  const digits = (query ?? "").replace(/\D/g, "");
  if (query !== null) {
    return (
      <div className="space-y-5">
        <SearchField value={query} placeholder={t("searchPhone")} onChange={setQuery} onClose={() => setQuery(null)} />
        {digits.length >= 3 ? <AccountDirectory key={digits} role={role} phone={digits} /> : <p className="px-2 py-8 text-center text-sm text-muted-foreground">{t("searchPhoneHint")}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-5">
      {toolbar && createPortal(
        <button type="button" aria-label={t("searchPhone")} onClick={() => setQuery("")} className="grid size-11 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
          <Search aria-hidden="true" className="size-[1.3rem]" />
        </button>,
        toolbar,
      )}
      <div role="group" aria-label={t("accounts")} className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
        {(["FARMER", "OFFICER"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={role === value}
            onClick={() => setRole(value)}
            className={`h-10 rounded-full text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${role === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t(value === "FARMER" ? "farmers" : "officers")}
          </button>
        ))}
      </div>
      {role === "OFFICER" && <OfficerVerificationPanel />}
      <AccountDirectory key={role} role={role} />
    </div>
  );
}
