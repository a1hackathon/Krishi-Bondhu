"use client";

import { createElement, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Bell, ChevronLeft, House, Menu, Sparkles, Stethoscope, UserGroup, UserRound, Zap, type LucideIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useWeather, weatherIcon } from "@/components/weather";
import { AlertList } from "./alert-card";
import { Link } from "@/i18n/navigation";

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

/** Mobile-first shell under redesign: top and bottom app bars and the Krishi AI FAB. Windows are still empty. */
export function MobileShell({ weatherPlace }: { weatherPlace: string | null }) {
  const t = useTranslations("workspace");
  const nav = useTranslations("mobileNav");
  // The Krishi AI window opens from the FAB rather than a bottom bar tab.
  const [active, setActive] = useState<Tab["id"] | "assistant">("home");

  return (
    <div className="min-h-dvh bg-background">
      <header className="fixed inset-x-0 top-0 z-30 border-b border-border bg-card pt-[env(safe-area-inset-top)] shadow-[0_6px_20px_-14px_oklch(0.3_0.04_140/0.35)]">
        <div className="mx-auto flex h-16 max-w-lg items-center gap-1 px-2">
          <button type="button" aria-label={nav("menu")} className="grid size-11 shrink-0 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted active:bg-muted">
            <Menu aria-hidden="true" className="size-[1.35rem]" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight">{nav(active)}</h1>
          <WeatherLabel place={weatherPlace ?? nav("defaultPlace")} />
          <button type="button" aria-label={nav("notifications")} className="grid size-11 shrink-0 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted active:bg-muted">
            <Bell aria-hidden="true" className="size-[1.35rem]" />
          </button>
        </div>
      </header>

      <main aria-label={nav(active)} className="mx-auto min-h-dvh max-w-lg px-4 pb-40 pt-[calc(5rem+env(safe-area-inset-top))]">
        {/* AI Help on an alert opens the Krishi AI window (the assistant itself is not built here yet). */}
        {active === "home" && <AlertList onAiHelp={() => setActive("assistant")} />}
      </main>

      {/* Temporary way back to the current Home while the redesign is in progress. */}
      <Link href="/" className={buttonVariants({ variant: "outline", className: "fixed left-1/2 top-1/2 h-11 -translate-x-1/2 -translate-y-1/2 gap-1 pl-2 pr-4" })}>
        <ChevronLeft aria-hidden="true" className="size-5" />
        {t("back")}
      </Link>

      {/* Primary action of the screen: open Krishi AI. Sits above the bottom app bar, clear of the home indicator. */}
      <button
        type="button"
        aria-label={nav("assistant")}
        aria-current={active === "assistant" ? "page" : undefined}
        onClick={() => setActive("assistant")}
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-30 grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_6px_16px_-4px_oklch(0.3_0.08_150/0.45)] outline-none transition-transform duration-150 hover:bg-primary/90 focus-visible:ring-4 focus-visible:ring-ring/40 active:scale-95"
      >
        <Sparkles aria-hidden="true" className="size-6" />
      </button>

      <nav aria-label={t("bottomBar")} className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_-12px_oklch(0.3_0.04_140/0.3)]">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map(({ id, icon: Icon }) => {
            const selected = id === active;
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={selected ? "page" : undefined}
                  onClick={() => setActive(id)}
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
