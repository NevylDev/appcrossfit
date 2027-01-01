"use client";

import { useTranslations } from "next-intl";
import { BarChart3, CalendarPlus } from "lucide-react";
import { Link } from "@/i18n/routing";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const chartStyle = {
  fontSize: 12,
  fill: "#888",
};

const tooltipStyle = {
  background: "#111",
  border: "1px solid #333",
  borderRadius: 8,
};

interface StatsTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ value?: number | string }>;
  label?: string | number;
  valueLabel: string;
  suffix?: string;
}

function StatsTooltip({
  active,
  payload,
  label,
  valueLabel,
  suffix = "",
}: StatsTooltipProps) {
  if (!active || !payload?.length) return null;
  const value = payload[0].value;
  return (
    <div
      style={tooltipStyle}
      className="px-3 py-2 text-sm shadow-lg"
    >
      {label != null && label !== "" && (
        <p style={{ color: "#fafafa", fontWeight: 600, marginBottom: 4 }}>
          {label}
        </p>
      )}
      <p style={{ color: "#888" }}>
        {valueLabel}:{" "}
        <span style={{ color: "#fafafa" }}>
          {value}
          {suffix}
        </span>
      </p>
    </div>
  );
}

function ChartEmptyState() {
  const t = useTranslations("stats");
  return (
    <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/10 bg-black/20 px-4 py-6 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
        <BarChart3 className="h-5 w-5 text-muted-foreground/75" aria-hidden />
      </div>
      <div className="space-y-1 max-w-xs">
        <p className="text-sm font-semibold text-foreground/90">
          {t("emptyTitle")}
        </p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {t("emptyDesc")}
        </p>
      </div>
      <Link
        href="/admin/clases"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-orange-500/30 bg-orange-500/10 px-3.5 text-xs font-semibold text-orange-300 hover:bg-orange-500/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CalendarPlus className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>{t("goToClasses")}</span>
      </Link>
    </div>
  );
}

export function FrequencyChart({
  data,
}: {
  data: { name: string; frequency: number }[];
}) {
  const t = useTranslations("stats");
  const hasData = data.some((d) => d.frequency > 0);
  if (!hasData) return <ChartEmptyState />;

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
        <XAxis type="number" tick={chartStyle} />
        <YAxis dataKey="name" type="category" width={72} tick={chartStyle} />
        <Tooltip
          content={(props) => (
            <StatsTooltip
              active={props.active}
              payload={props.payload as StatsTooltipProps["payload"]}
              label={props.label}
              valueLabel={t("tooltipFrequency")}
            />
          )}
        />
        <Bar dataKey="frequency" fill="#f97316" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DemandChart({
  data,
}: {
  data: { slot: string; count: number }[];
}) {
  const t = useTranslations("stats");
  const hasData = data.some((d) => d.count > 0);
  if (!hasData) return <ChartEmptyState />;

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
        <XAxis
          dataKey="slot"
          tick={chartStyle}
          angle={-25}
          textAnchor="end"
          height={60}
        />
        <YAxis tick={chartStyle} />
        <Tooltip
          content={(props) => (
            <StatsTooltip
              active={props.active}
              payload={props.payload as StatsTooltipProps["payload"]}
              label={props.label}
              valueLabel={t("tooltipBookings")}
            />
          )}
        />
        <Bar dataKey="count" fill="#ef4444" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendChart({
  data,
  locale,
}: {
  data: { week: string; attendance: number }[];
  locale?: string;
}) {
  const t = useTranslations("stats");
  const hasData = data.some((d) => d.attendance > 0);
  if (!hasData) return <ChartEmptyState />;

  const loc = locale === "en" ? "en-US" : "es-MX";

  const formatWeek = (week: string) =>
    new Intl.DateTimeFormat(loc, {
      day: "numeric",
      month: "short",
    }).format(new Date(week));

  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
        <XAxis
          dataKey="week"
          tick={chartStyle}
          tickFormatter={formatWeek}
        />
        <YAxis tick={chartStyle} />
        <Tooltip
          content={(props) => (
            <StatsTooltip
              active={props.active}
              payload={props.payload as StatsTooltipProps["payload"]}
              label={
                props.label != null ? formatWeek(String(props.label)) : ""
              }
              valueLabel={t("tooltipAttendance")}
            />
          )}
        />
        <Line
          type="monotone"
          dataKey="attendance"
          stroke="#f97316"
          strokeWidth={2}
          dot={{ fill: "#f97316" }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function OccupancyChart({
  data,
}: {
  data: { name: string; occupancy: number }[];
}) {
  const t = useTranslations("stats");
  const hasData = data.some((d) => d.occupancy > 0);
  if (!hasData) return <ChartEmptyState />;

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
        <XAxis
          dataKey="name"
          tick={chartStyle}
          angle={-25}
          textAnchor="end"
          height={70}
        />
        <YAxis tick={chartStyle} domain={[0, 100]} />
        <Tooltip
          content={(props) => (
            <StatsTooltip
              active={props.active}
              payload={props.payload as StatsTooltipProps["payload"]}
              label={props.label}
              valueLabel={t("tooltipOccupancy")}
              suffix="%"
            />
          )}
        />
        <Bar dataKey="occupancy" fill="#fb923c" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
