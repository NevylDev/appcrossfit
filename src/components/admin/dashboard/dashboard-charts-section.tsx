import { Link } from "@/i18n/routing";
import { ArrowRight } from "lucide-react";
import { DashboardChartsPanel } from "@/components/admin/dashboard/dashboard-charts-panel";
import type { computeDemandStats, computeTrendStats } from "@/lib/queries/stats";

export function DashboardChartsSection({
  charts,
  locale,
  labels,
}: {
  charts: {
    trend: ReturnType<typeof computeTrendStats>;
    demand: ReturnType<typeof computeDemandStats>;
  };
  locale: string;
  labels: {
    title: string;
    subtitle: string;
    viewStats: string;
    trend: string;
    demand: string;
    emptyTrendTitle: string;
    emptyTrendDesc: string;
    emptyDemandTitle: string;
    emptyDemandDesc: string;
    createClassCta: string;
  };
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-card/50 p-4 sm:p-5 md:p-6 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-orange-400/90">
            {labels.title}
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            {labels.subtitle}
          </p>
        </div>
        <Link
          href="/admin/estadisticas"
          className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors shrink-0"
        >
          {labels.viewStats}
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
      <DashboardChartsPanel
        trend={charts.trend}
        demand={charts.demand}
        locale={locale}
        labels={{
          trend: labels.trend,
          demand: labels.demand,
          emptyTrendTitle: labels.emptyTrendTitle,
          emptyTrendDesc: labels.emptyTrendDesc,
          emptyDemandTitle: labels.emptyDemandTitle,
          emptyDemandDesc: labels.emptyDemandDesc,
          createClassCta: labels.createClassCta,
        }}
      />
    </section>
  );
}
