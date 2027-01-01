import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";

import { requireAdmin } from "@/lib/auth/get-profile";
import { getAdminDashboardData } from "@/lib/queries/admin-dashboard";
import { ActivityFeedExplorer } from "@/components/admin/actividad/activity-feed-explorer";
import { Link } from "@/i18n/routing";

export const dynamic = "force-dynamic";

export default async function AdminActividadPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requireAdmin(locale);
  const td = await getTranslations("adminDashboard");
  const tn = await getTranslations("nav");

  const data = await getAdminDashboardData(undefined, locale);

  return (
    <div className="space-y-5 md:space-y-7 max-w-4xl">
      <div className="space-y-1.5">
        <Link
          href="/admin/dashboard"
          className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          {tn("backToDashboard")}
        </Link>
        <h1 className="hidden md:block text-2xl md:text-3xl font-black brand-text">
          {td("activity.pageTitle")}
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground">
          {td("activity.pageSubtitle")}
        </p>
      </div>

      <ActivityFeedExplorer
        events={data.recentActivity}
        today={data.today}
        locale={locale}
        labels={{
          title: td("today.title"),
          subtitle: td("today.subtitle"),
          empty: td("today.empty"),
          searchPlaceholder: td("activity.searchPlaceholder"),
          noResults: td("activity.noResults"),
          filterAll: td("activity.filterAll"),
          clearFilters: td("activity.clearFilters"),
          today: td("today.todayLabel"),
          yesterday: td("today.yesterdayLabel"),
          types: {
            reserva: td("today.types.reserva"),
            asistencia: td("today.types.asistencia"),
            pr: td("today.types.pr"),
            skill: td("today.types.skill"),
            membresia: td("today.types.membresia"),
          },
        }}
      />
    </div>
  );
}
