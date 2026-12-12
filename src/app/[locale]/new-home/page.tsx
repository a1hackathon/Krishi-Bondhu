import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { getCurrentUser } from "@/server/auth/service";

/**
 * Blank canvas for the mobile-first Home redesign. It deliberately has no app bars:
 * the new top and bottom bars will be designed here. The back button returns to the current Home.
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
  if (!(await getCurrentUser())) redirect(`/${locale}`);
  const t = await getTranslations("workspace");

  return (
    <main className="min-h-dvh bg-background">
      <Link href="/" className={buttonVariants({ variant: "ghost", className: "fixed left-3 top-[max(0.75rem,env(safe-area-inset-top))] h-11 gap-1 pl-2 pr-3" })}>
        <ChevronLeft aria-hidden="true" className="size-5" />
        {t("back")}
      </Link>
    </main>
  );
}
