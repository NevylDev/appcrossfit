import { getTranslations } from "next-intl/server";

import { requireAdmin } from "@/lib/auth/get-profile";
import { getBoxEntitlements } from "@/lib/entitlements/engine";
import { FeatureGate } from "@/components/plans/feature-gate";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getStatsData,
  computeFrequencyStats,
  computeDemandStats,
  computeTrendStats,
  computeOccupancyStats,
} from "@/lib/queries/stats";
import {
  FrequencyChart,
  DemandChart,
  TrendChart,
  OccupancyChart,
} from "@/components/stats/charts";

export const dynamic = "force-dynamic";

export default async function EstadisticasPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const profile = await requireAdmin(locale);
  const entitlements = await getBoxEntitlements(profile.box_id!);
  const ts = await getTranslations("stats");
  const { reservas, clases } = await getStatsData();

  const frequency = computeFrequencyStats(reservas);
  const demand = computeDemandStats(reservas, locale);
  const trend = computeTrendStats(reservas);
  const occupancy = computeOccupancyStats(clases, reservas, locale);

  const attendedTotal = reservas.filter((r) => r.estado === "asistio").length;
  const avgOccupancy =
    occupancy.length > 0
      ? Math.round(
          occupancy.reduce((sum, item) => sum + item.occupancy, 0) /
            occupancy.length
        )
      : null;

  return (
    <FeatureGate
      entitlements={entitlements}
      featureKey="estadisticas_avanzadas"
      title={ts("title")}
      description={ts("subtitle")}
    >
      <div className="space-y-5 md:space-y-7">
        <div>
          <h1 className="hidden md:block text-2xl md:text-3xl font-black brand-text">
            {ts("title")}
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground md:mt-1">
            {ts("subtitle")}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-2xl border border-white/10 bg-card/50 px-3.5 py-3.5">
            <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-muted-foreground truncate">
              {ts("summaryClasses")}
            </p>
            <p className="mt-1.5 text-xl sm:text-2xl font-black tabular-nums">
              {clases.length}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-card/50 px-3.5 py-3.5">
            <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-muted-foreground truncate">
              {ts("summaryAttendances")}
            </p>
            <p className="mt-1.5 text-xl sm:text-2xl font-black tabular-nums text-orange-400">
              {attendedTotal}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-card/50 px-3.5 py-3.5">
            <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-muted-foreground truncate">
              {ts("summaryOccupancy")}
            </p>
            <p className="mt-1.5 text-xl sm:text-2xl font-black tabular-nums">
              {avgOccupancy != null ? `${avgOccupancy}%` : "—"}
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
          <Card className="rounded-2xl border-white/10 bg-card/50">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{ts("frequency")}</CardTitle>
              <CardDescription>{ts("frequencyDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <FrequencyChart data={frequency} />
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-white/10 bg-card/50">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{ts("demand")}</CardTitle>
              <CardDescription>{ts("demandDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <DemandChart data={demand} />
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-white/10 bg-card/50">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{ts("occupancy")}</CardTitle>
              <CardDescription>{ts("occupancyDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <OccupancyChart data={occupancy} />
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-white/10 bg-card/50">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{ts("trend")}</CardTitle>
              <CardDescription>{ts("trendDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <TrendChart data={trend} locale={locale} />
            </CardContent>
          </Card>
        </div>
      </div>
    </FeatureGate>
  );
}
