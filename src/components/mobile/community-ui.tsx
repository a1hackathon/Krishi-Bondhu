"use client";

import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";

export const firstLetter = (name: string) => name.trim().charAt(0).toUpperCase() || "?";
export const iconButton = "grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

export function BackBar({ title, onBack }: { title: string; onBack: () => void }) {
  const t = useTranslations("communityMobile");
  return (
    <div className="flex h-12 items-center gap-1 px-1">
      <button type="button" aria-label={t("back")} onClick={onBack} className={iconButton}>
        <ArrowLeft aria-hidden="true" className="size-5" />
      </button>
      <p className="min-w-0 truncate font-semibold">{title}</p>
    </div>
  );
}
