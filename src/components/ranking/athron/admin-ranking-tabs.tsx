"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export function AdminRankingTabs({
  preview,
  config,
  share,
}: {
  preview: ReactNode;
  config: ReactNode;
  share: ReactNode;
}) {
  const t = useTranslations("rankingAthron");
  const [tab, setTab] = useState<"preview" | "config" | "share">("preview");

  const tabs = [
    { id: "preview" as const, label: t("tabPreview") },
    { id: "config" as const, label: t("tabConfig") },
    { id: "share" as const, label: t("tabShare") },
  ];

  return (
    <div className="space-y-5 md:space-y-6">
      <div
        role="tablist"
        className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none border-b border-white/10"
      >
        {tabs.map(({ id, label }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={cn(
                "min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-500/35"
                  : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
      {tab === "preview" && preview}
      {tab === "config" && config}
      {tab === "share" && share}
    </div>
  );
}
