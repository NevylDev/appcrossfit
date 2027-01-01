import { requireRole } from "@/lib/auth/get-profile";

import { getBoxConfig } from "@/lib/box/config";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { AdminMobileNav } from "@/components/layout/admin-mobile-nav";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { AdminTopBanner } from "@/components/layout/admin-top-banner";
import { todayInTimezone } from "@/lib/dates/date-only";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const profile = await requireRole(locale, ["admin", "coach", "box_admin"]);
  const boxConfig = await getBoxConfig(profile.box_id);
  const today = todayInTimezone(boxConfig.timezone);

  return (
    <div className="flex min-h-screen w-full overflow-x-clip">
      <AdminSidebar
        isCoach={profile.rol === "coach"}
        brandLabel={boxConfig.name}
        boxLogoUrl={boxConfig.logoUrl}
        showAthronLink={profile.is_super_admin === true}
      />
      <div className="flex flex-1 flex-col min-h-screen min-w-0 w-full">
        <AdminMobileNav
          isCoach={profile.rol === "coach"}
          brandLabel={boxConfig.name}
          boxLogoUrl={boxConfig.logoUrl}
          showAthronLink={profile.is_super_admin === true}
        />
        <header className="hidden md:flex items-center justify-end border-b border-white/5 px-6 py-3 shrink-0">
          <LanguageSwitcher />
        </header>
        <main className="flex-1 w-full px-4 pt-3 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:pt-7 md:pb-20 md:max-w-6xl md:mx-auto overflow-x-clip">
          <AdminTopBanner locale={locale} today={today} />
          {children}
        </main>
      </div>
    </div>
  );
}
