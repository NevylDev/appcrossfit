"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DashboardTodayTimeline } from "@/components/admin/dashboard/dashboard-today-timeline";
import { cn } from "@/lib/utils";
import type { DashboardActivityEvent } from "@/lib/admin/dashboard-helpers";

type EventTypeFilter = "all" | DashboardActivityEvent["type"];

const TYPE_ORDER: DashboardActivityEvent["type"][] = [
  "reserva",
  "asistencia",
  "pr",
  "skill",
  "membresia",
];

export function ActivityFeedExplorer({
  events,
  today,
  locale,
  labels,
}: {
  events: DashboardActivityEvent[];
  today: string;
  locale: string;
  labels: {
    title: string;
    subtitle: string;
    empty: string;
    searchPlaceholder: string;
    noResults: string;
    filterAll: string;
    clearFilters: string;
    today: string;
    yesterday: string;
    types: Record<DashboardActivityEvent["type"], string>;
  };
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<EventTypeFilter>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (typeFilter !== "all" && e.type !== typeFilter) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        (e.subtitle?.toLowerCase().includes(q) ?? false) ||
        labels.types[e.type].toLowerCase().includes(q)
      );
    });
  }, [events, labels.types, search, typeFilter]);

  return (
    <div className="space-y-4">
      <div className="relative max-w-md">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={labels.searchPlaceholder}
          className="min-h-11 rounded-xl pl-9 bg-card/50 border-white/10 text-base sm:text-sm"
        />
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
        <button
          type="button"
          aria-pressed={typeFilter === "all"}
          onClick={() => setTypeFilter("all")}
          className={cn(
            "min-h-10 shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            typeFilter === "all"
              ? "bg-orange-500/15 text-orange-300 border border-orange-500/35"
              : "bg-card/50 text-muted-foreground hover:text-foreground border border-white/10"
          )}
        >
          {labels.filterAll}
        </button>
        {TYPE_ORDER.map((typeKey) => (
          <button
            key={typeKey}
            type="button"
            aria-pressed={typeFilter === typeKey}
            onClick={() => setTypeFilter(typeKey)}
            className={cn(
              "min-h-10 shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              typeFilter === typeKey
                ? "bg-orange-500/15 text-orange-300 border border-orange-500/35"
                : "bg-card/50 text-muted-foreground hover:text-foreground border border-white/10"
            )}
          >
            {labels.types[typeKey]}
          </button>
        ))}
      </div>

      {filtered.length === 0 && events.length > 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.015] py-10 px-4 text-center space-y-3">
          <p className="text-sm text-muted-foreground">{labels.noResults}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 rounded-xl"
            onClick={() => {
              setSearch("");
              setTypeFilter("all");
            }}
          >
            {labels.clearFilters}
          </Button>
        </div>
      ) : (
        <DashboardTodayTimeline
          events={filtered}
          today={today}
          locale={locale}
          hideHeader
          defaultExpandFirst
          labels={{
            title: labels.title,
            subtitle: labels.subtitle,
            empty: labels.empty,
            today: labels.today,
            yesterday: labels.yesterday,
            types: labels.types,
          }}
        />
      )}
    </div>
  );
}
