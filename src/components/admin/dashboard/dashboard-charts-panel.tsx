"use client";

import { CalendarPlus, Clock, TrendingUp } from "lucide-react";
import { Link } from "@/i18n/routing";
import { DemandChart, TrendChart } from "@/components/stats/charts";
import type { computeDemandStats, computeTrendStats } from "@/lib/queries/stats";

function ChartEmptyState({
  icon: Icon,
  title,
  description,
  ctaLabel,
}: {
  icon: typeof TrendingUp;
  title: string;
  description: string;
  ctaLabel: string;
}) {
  return (
    <div className="flex min-h-[176px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.015] px-4 py-6 text-center space-y-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/12 text-orange-400">
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <div className="space-y-1 max-w-xs">
        <p className="text-sm font-semibold text-foreground/90">{title}</p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {description}
        </p>
      </div>
      <Link
        href="/admin/clases"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-orange-500/30 bg-orange-500/15 px-4 text-xs font-semibold text-orange-300 hover:bg-orange-500/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden />
        <span>{ctaLabel}</span>
      </Link>
    </div>
  );
}

export function DashboardChartsPanel({
  trend,
  demand,
  locale,
  labels,
}: {
  trend: ReturnType<typeof computeTrendStats>;
  demand: ReturnType<typeof computeDemandStats>;
  locale: string;
  labels: {
    trend: string;
    demand: string;
    emptyTrendTitle: string;
    emptyTrendDesc: string;
    emptyDemandTitle: string;
    emptyDemandDesc: string;
    createClassCta: string;
  };
}) {
  const hasTrendData = trend.some((point) => point.attendance > 0);
  const hasDemandData = demand.some((slot) => slot.count > 0);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-black/25 p-4">
        <p className="text-sm font-bold mb-3">{labels.trend}</p>
        {hasTrendData ? (
          <TrendChart data={trend} locale={locale} />
        ) : (
          <ChartEmptyState
            icon={TrendingUp}
            title={labels.emptyTrendTitle}
            description={labels.emptyTrendDesc}
            ctaLabel={labels.createClassCta}
          />
        )}
      </div>
      <div className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-black/25 p-4">
        <p className="text-sm font-bold mb-3">{labels.demand}</p>
        {hasDemandData ? (
          <DemandChart data={demand} />
        ) : (
          <ChartEmptyState
            icon={Clock}
            title={labels.emptyDemandTitle}
            description={labels.emptyDemandDesc}
            ctaLabel={labels.createClassCta}
          />
        )}
      </div>
    </div>
  );
}
