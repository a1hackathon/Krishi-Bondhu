"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, House, Sparkles, Stethoscope, UserGroup, UserRound, Zap, type LucideIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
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

/** Mobile-first shell under redesign. Windows are still empty; only the bottom app bar is built. */
export function MobileShell() {
  const t = useTranslations("workspace");
  const nav = useTranslations("mobileNav");
  // The Krishi AI window opens from the FAB rather than a bottom bar tab.
  const [active, setActive] = useState<Tab["id"] | "assistant">("home");

  return (
    <div className="min-h-dvh bg-background">
      <Link href="/" className={buttonVariants({ variant: "ghost", className: "fixed left-3 top-[max(0.75rem,env(safe-area-inset-top))] h-11 gap-1 pl-2 pr-3" })}>
        <ChevronLeft aria-hidden="true" className="size-5" />
        {t("back")}
      </Link>

      <main aria-label={nav(active)} className="min-h-dvh pb-24" />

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
