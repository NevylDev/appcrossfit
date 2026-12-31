"use client";

import { useTranslations } from "next-intl";
import { Flame } from "lucide-react";
import { cn } from "@/lib/utils";

export function AthleteConstancyCard({
  classesThisWeek,
  classesThisMonth,
  streak,
}: {
  classesThisWeek: number;
  classesThisMonth: number;
  streak: number;
}) {
  const t = useTranslations("socioHome.constancy");

  const items = [
    { label: t("week"), value: classesThisWeek, accent: false },
    { label: t("month"), value: classesThisMonth, accent: false },
    { label: t("streak"), value: streak, accent: streak > 0 },
  ];

  return (
    <section className="space-y-2">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
        {t("title")}
      </h2>
      <div className="grid grid-cols-3 gap-2">
        {items.map((item) => (
          <div
            key={item.label}
            className={cn(
              "rounded-2xl border px-2.5 py-3 text-center transition-colors",
              item.accent
                ? "border-orange-500/30 bg-orange-500/[0.08]"
                : "border-white/10 bg-white/[0.03]"
            )}
          >
            <p
              className={cn(
                "inline-flex items-center justify-center gap-1 text-xl font-black tabular-nums leading-none",
                item.accent ? "text-orange-300" : "text-foreground"
              )}
            >
              {item.accent && (
                <Flame className="h-4 w-4 text-orange-400 shrink-0" aria-hidden />
              )}
              {item.value}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1.5 leading-tight truncate">
              {item.label}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
