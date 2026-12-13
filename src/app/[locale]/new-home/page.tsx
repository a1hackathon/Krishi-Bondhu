import { Suspense } from "react";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { MobileShell } from "@/components/mobile/mobile-shell";
import packageJson from "../../../../package.json";
import { routing } from "@/i18n/routing";
import { getCurrentUser } from "@/server/auth/service";
import { getAccountProfile } from "@/server/profile";

/**
 * Canvas for the mobile-first redesign: the new app bars and windows are built here (see MobileShell),
 * separate from the current workspace. The back button returns to the current Home.
 */
export default function NewHome({ params }: { params: Promise<{ locale: string }> }) {
  return <Suspense fallback={<main className="min-h-dvh bg-background" />}><NewHomeContent params={params} /></Suspense>;
}

async function NewHomeContent({ params }: { params: Promise<{ locale: string }> }) {
  await connection();
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  // Same audience as the current Home: signed-out visitors go to sign-in.
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}`);
  // Weather is fetched for the user's district (Dhaka when unset), so the top bar names that place.
  const location = (await getAccountProfile(user.id))?.location;
  const weatherPlace = location ? (locale === "bn" ? location.districtBnName : location.districtName) : null;
  return <MobileShell weatherPlace={weatherPlace} appVersion={packageJson.version} isFarmer={user.role === "FARMER"} />;
}
