import { getTranslations } from "next-intl/server";
import { getBoxConfig } from "@/lib/box/get-box-config";
import { canUseFeature } from "@/lib/entitlements/permissions";
import { getCurrentWeekRange, getTodayInBox } from "@/lib/reporte-semanal/week-range";
import { DashboardWeeklyReportCard } from "@/components/admin/dashboard/dashboard-weekly-report-card";
import type { BoxEntitlements } from "@/lib/entitlements/types";

export async function DashboardWeeklyReportSection({
  boxId,
  entitlements,
  locale = "es",
}: {
  boxId: string;
  entitlements: BoxEntitlements;
  locale?: string;
}) {
  if (!canUseFeature(entitlements, "resumen_semanal")) {
    return null;
  }

  const [box, td] = await Promise.all([
    getBoxConfig(boxId),
    getTranslations("adminDashboard"),
  ]);

  const defaults = getCurrentWeekRange(box.timezone);
  const today = getTodayInBox(box.timezone);
  const clampedTo = defaults.to > today ? today : defaults.to;
  const clampedFrom = defaults.from > clampedTo ? clampedTo : defaults.from;

  return (
    <DashboardWeeklyReportCard
      defaultFrom={clampedFrom}
      defaultTo={clampedTo}
      maxDate={today}
      timeZone={box.timezone}
      locale={locale}
      labels={{
        title: td("weeklyReport.title"),
        description: td("weeklyReport.description"),
        fromLabel: td("weeklyReport.from"),
        toLabel: td("weeklyReport.to"),
        download: td("weeklyReport.download"),
        downloading: td("weeklyReport.downloading"),
        error: td("weeklyReport.error"),
        emptyHint: td("weeklyReport.emptyHint"),
        periodInvalid: td("weeklyReport.periodInvalid"),
        rangeTooLong: td("weeklyReport.rangeTooLong"),
        rangeInverted: td("weeklyReport.rangeInverted"),
        rangeFuture: td("weeklyReport.rangeFuture"),
        expand: td("weeklyReport.expand"),
        collapse: td("weeklyReport.collapse"),
      }}
    />
  );
}
