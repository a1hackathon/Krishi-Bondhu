"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { DropdownMenu as MenuPrimitive, Dialog as DialogPrimitive } from "radix-ui";
import {
  ArrowLeft, Bookmark, Camera, ChevronRight, CircleUserRound, EllipsisVertical, Languages, LoaderCircle, LogOut, Moon,
  Palette, Sun, Trash2, UserRoundCog, Users, type LucideIcon,
} from "lucide-react";
import { signOutAction } from "@/app/[locale]/auth-actions";
import { deleteAccountAction, uploadAvatarAction } from "@/app/[locale]/workspace-actions";
import { AuthorAvatar } from "@/components/farmer/author-avatar";
import { useTheme } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { AccountProfile } from "@/server/profile";
import { centerSquare, MAX_AVATAR_FILE_BYTES } from "./avatar-crop";

/** Profile, Friends and Saved are farmer-only; Krishi Doctors and admins get Account info, language and theme. */
type Links = { onBack: () => void; onOpenAccount: () => void; onOpenProfile?: () => void; onOpenFriends?: () => void; onOpenSaved?: () => void };

/** The "Me" window: back and more options on top, the profile picture with upload, who you are, then the option cards. */
export function MeWindow({ profile, links }: { profile: AccountProfile; links: Links }) {
  const t = useTranslations("profileMobile");
  const w = useTranslations("workspace");
  const farmer = profile.role === "FARMER";
  const locale = useLocale();
  const place = profile.location
    ? [
        profile.location.areaId === null ? null : locale === "bn" ? profile.location.areaBnName : profile.location.areaName,
        locale === "bn" ? profile.location.upazilaBnName : profile.location.upazilaName,
        locale === "bn" ? profile.location.districtBnName : profile.location.districtName,
        locale === "bn" ? profile.location.divisionBnName : profile.location.divisionName,
      ].filter(Boolean).join(" · ")
    : null;
  return (
    <div data-testid="mobile-profile" className="pb-6">
      <div className="-mx-2 flex h-12 items-center justify-between">
        <button type="button" aria-label={t("back")} onClick={links.onBack} className={roundButton}><ArrowLeft aria-hidden="true" className="size-6" /></button>
        <MoreMenu canDelete={farmer} />
      </div>

      {farmer ? <ProfilePicture profile={profile} /> : (
        <AuthorAvatar url={profile.avatarUrl} fallback={profile.fullName.trim().charAt(0).toUpperCase()} className="mx-auto size-32 rounded-full bg-primary text-5xl font-bold text-primary-foreground" />
      )}
      <h2 className="mt-4 text-center text-xl font-bold">{profile.fullName}</h2>
      {!farmer && <p className="mt-1 text-center text-sm font-semibold text-primary">{w(profile.role === "OFFICER" ? "roleOfficer" : "roleAdmin")}</p>}
      <p className="mt-1 text-center text-sm text-muted-foreground">{profile.phoneNumber}</p>
      {place && <p className="mt-0.5 text-center text-sm text-muted-foreground">{place}</p>}

      <ul className="mt-6 space-y-3">
        {links.onOpenProfile && <OptionCard icon={CircleUserRound} label={t("profile")} onClick={links.onOpenProfile} />}
        <OptionCard icon={UserRoundCog} label={t("accountInfo")} onClick={links.onOpenAccount} />
        {links.onOpenFriends && <OptionCard icon={Users} label={t("friends")} onClick={links.onOpenFriends} />}
        {links.onOpenSaved && <OptionCard icon={Bookmark} label={t("saved")} onClick={links.onOpenSaved} />}
        <OptionCard icon={Languages} label={t("language")}><LanguageOptions /></OptionCard>
        <OptionCard icon={Palette} label={t("theme")}><ThemeOptions /></OptionCard>
      </ul>
    </div>
  );
}

const roundButton = "grid size-11 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";
const cardClass = "flex min-h-16 w-full items-center gap-4 rounded-2xl bg-card px-4 py-2 text-left shadow-[0_6px_18px_-14px_oklch(0.3_0.06_150/0.5)]";

/** A card: the icon in a soft primary circle and the label; either a link (chevron) or controls on the right. */
function OptionCard({ icon: Icon, label, onClick, children }: { icon: LucideIcon; label: string; onClick?: () => void; children?: ReactNode }) {
  const inner = (
    <>
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><Icon className="size-5" /></span>
      <span className="min-w-0 flex-1 truncate text-base font-semibold">{label}</span>
    </>
  );
  return (
    <li>
      {onClick ? (
        <button type="button" onClick={onClick} className={`${cardClass} outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring`}>
          {inner}
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        </button>
      ) : (
        <div className={cardClass}>{inner}{children}</div>
      )}
    </li>
  );
}

const segment = "flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
const segmentOn = "bg-primary text-primary-foreground";
const segmentOff = "text-muted-foreground hover:text-foreground";

function LanguageOptions() {
  const t = useTranslations("language");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <div role="group" aria-label={t("label")} className="flex shrink-0 gap-1 rounded-full bg-muted p-1">
      {(["bn", "en"] as const).map((target) => (
        <button key={target} type="button" lang={target} aria-pressed={locale === target} onClick={() => { if (locale !== target) router.replace({ pathname, query: { w: "you" } }, { locale: target }); }} className={`${segment} ${locale === target ? segmentOn : segmentOff}`}>
          {t(target)}
        </button>
      ))}
    </div>
  );
}

function ThemeOptions() {
  const t = useTranslations("profileMobile");
  const [theme, setTheme] = useTheme();
  const options = [{ value: "light", icon: Sun, label: t("themeLight") }, { value: "dark", icon: Moon, label: t("themeDark") }] as const;
  return (
    <div role="group" aria-label={t("theme")} className="flex shrink-0 gap-1 rounded-full bg-muted p-1">
      {options.map(({ value, icon: Icon, label }) => (
        <button key={value} type="button" aria-label={label} aria-pressed={theme === value} onClick={() => setTheme(value)} className={`${segment} w-11 ${theme === value ? segmentOn : segmentOff}`}>
          <Icon aria-hidden="true" className="size-5" />
        </button>
      ))}
    </div>
  );
}

/** Round picture in the centre; the camera button picks an image (1 MB at most) and its centre square is saved. */
function ProfilePicture({ profile }: { profile: AccountProfile }) {
  const t = useTranslations("profileMobile");
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(profile.avatarUrl);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const choose = (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    if (file.size > MAX_AVATAR_FILE_BYTES) { setError(t("photoTooLarge")); return; }
    setError(null);
    startTransition(async () => {
      const square = await centerSquare(file).catch(() => null);
      if (!square) { setError(t("photoInvalid")); return; }
      const form = new FormData();
      form.set("avatar", square, "avatar.jpg");
      const res = await uploadAvatarAction(form);
      if (res.ok) setUrl(res.url);
      else setError(t(res.reason === "size" ? "photoTooLarge" : res.reason === "type" ? "photoInvalid" : "photoFailed"));
    });
  };

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <button type="button" aria-label={t("changePhoto")} onClick={() => fileRef.current?.click()} disabled={pending} className="block rounded-full outline-none ring-offset-4 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring">
          <AuthorAvatar url={url} fallback={profile.fullName.trim().charAt(0).toUpperCase()} className="size-32 rounded-full bg-primary text-5xl font-bold text-primary-foreground" />
          {pending && <span className="absolute inset-0 grid place-items-center rounded-full bg-black/40"><LoaderCircle aria-hidden="true" className="size-8 animate-spin text-white" /></span>}
        </button>
        <button type="button" aria-label={t("uploadPhoto")} onClick={() => fileRef.current?.click()} disabled={pending} className="absolute bottom-1 right-1 grid size-10 place-items-center rounded-full border-4 border-background bg-primary text-primary-foreground outline-none transition hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring">
          <Camera aria-hidden="true" className="size-4.5" />
        </button>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => choose(e.target.files?.[0])} />
      </div>
      {error && <p role="alert" className="mt-3 text-center text-sm text-destructive">{error}</p>}
    </div>
  );
}

/** ⋮ menu: Delete account (farmers, after a confirmation) and Log out. */
function MoreMenu({ canDelete }: { canDelete: boolean }) {
  const t = useTranslations("profileMobile");
  const locale = useLocale();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const logOut = () => startTransition(async () => {
    const form = new FormData();
    form.set("locale", locale);
    await signOutAction(form);
  });
  const remove = () => startTransition(async () => {
    const res = await deleteAccountAction(locale);
    if (res && !res.ok) setFailed(true);
  });
  const item = "flex h-12 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-medium outline-none data-[highlighted]:bg-muted";
  return (
    <>
      <MenuPrimitive.Root>
        <MenuPrimitive.Trigger aria-label={t("moreOptions")} className={`${roundButton} data-[state=open]:bg-muted`}>
          <EllipsisVertical aria-hidden="true" className="size-6" />
        </MenuPrimitive.Trigger>
        <MenuPrimitive.Portal>
          <MenuPrimitive.Content align="end" sideOffset={4} className="z-50 min-w-56 rounded-2xl border border-border bg-card p-1.5 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
            {canDelete && (
              <MenuPrimitive.Item className={`${item} text-destructive`} onSelect={() => { setFailed(false); setConfirming(true); }}>
                <Trash2 aria-hidden="true" className="size-5" />{t("deleteAccount")}
              </MenuPrimitive.Item>
            )}
            <MenuPrimitive.Item className={item} onSelect={logOut}>
              <LogOut aria-hidden="true" className="size-5" />{t("logOut")}
            </MenuPrimitive.Item>
          </MenuPrimitive.Content>
        </MenuPrimitive.Portal>
      </MenuPrimitive.Root>

      <DialogPrimitive.Root open={confirming} onOpenChange={(open) => { if (!pending) setConfirming(open); }}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[min(90vw,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-card p-6 shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:zoom-in-95">
            <DialogPrimitive.Title className="text-lg font-bold">{t("deleteTitle")}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("deleteBody")}</DialogPrimitive.Description>
            {failed && <p role="alert" className="mt-3 text-sm text-destructive">{t("deleteFailed")}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <DialogPrimitive.Close asChild><Button type="button" variant="outline" disabled={pending}>{t("cancel")}</Button></DialogPrimitive.Close>
              <Button type="button" variant="destructive" disabled={pending} onClick={remove}>{t("deleteConfirm")}</Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
