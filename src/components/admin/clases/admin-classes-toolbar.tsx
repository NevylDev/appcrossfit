"use client";

import { useTranslations } from "next-intl";
import { LayoutGrid, List, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Profile } from "@/types/database";

export type AdminClassesViewMode = "cards" | "list";

export function AdminClassesToolbar({
  search,
  onSearchChange,
  coachFilter,
  onCoachFilterChange,
  viewMode,
  onViewModeChange,
  coaches,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  coachFilter: string;
  onCoachFilterChange: (value: string) => void;
  viewMode: AdminClassesViewMode;
  onViewModeChange: (mode: AdminClassesViewMode) => void;
  coaches: Profile[];
}) {
  const t = useTranslations("classes");
  const coachLabel =
    coachFilter === "all"
      ? t("adminFilterCoaches")
      : (coaches.find((c) => c.id === coachFilter)?.nombre_completo ??
        t("adminFilterCoaches"));

  return (
    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
      <div className="relative flex-1 min-w-0">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t("adminSearchPlaceholder")}
          className="pl-9 h-11 rounded-xl bg-white/[0.03] border-white/10 text-base sm:text-sm"
        />
      </div>

      <div className="flex items-center gap-2">
        <Select value={coachFilter} onValueChange={onCoachFilterChange}>
          <SelectTrigger className="flex-1 sm:flex-none sm:w-[150px] h-11 rounded-xl bg-white/[0.03] border-white/10 min-w-0">
            <span className="truncate">{coachLabel}</span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("adminFilterAll")}</SelectItem>
            {coaches.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.nombre_completo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div
          role="group"
          aria-label={t("title")}
          className="inline-flex shrink-0 rounded-xl border border-white/10 bg-black/25 p-1"
        >
          <button
            type="button"
            aria-pressed={viewMode === "cards"}
            onClick={() => onViewModeChange("cards")}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              viewMode === "cards"
                ? "bg-white/10 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden />
            {t("adminViewCards")}
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "list"}
            onClick={() => onViewModeChange("list")}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              viewMode === "list"
                ? "bg-white/10 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <List className="h-3.5 w-3.5" aria-hidden />
            {t("adminViewList")}
          </button>
        </div>
      </div>
    </div>
  );
}
