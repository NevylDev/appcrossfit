"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Sparkles, X } from "lucide-react";
import { usePathname } from "@/i18n/routing";
import { DailyMotivationBanner } from "@/components/layout/daily-motivation-banner";

/**
 * Frase diaria del equipo (discreta y colapsable) — se muestra únicamente
 * en el Dashboard de dirección para no recargar pantallas operativas como
 * Clases, Centro de Atención o Perfil.
 */
export function AdminTopBanner({
  locale,
  today,
}: {
  locale: string;
  today: string;
}) {
  const pathname = usePathname();
  const t = useTranslations("motivation");
  const [collapsed, setCollapsed] = useState(false);

  const isDashboard =
    pathname === "/admin/dashboard" || pathname.startsWith("/admin/dashboard/");

  if (!isDashboard) return null;

  if (collapsed) {
    return (
      <div className="mb-3 max-w-6xl">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] font-medium text-muted-foreground hover:border-primary/30 hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Sparkles className="h-3 w-3 text-primary" aria-hidden />
          {t("show")}
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4 max-w-6xl">
      <div className="flex items-start gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2">
        <DailyMotivationBanner
          audience="coach"
          locale={locale}
          today={today}
          compact
          className="flex-1 min-w-0"
        />
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label={t("hide")}
          className="-mr-1.5 -my-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground/70 hover:bg-white/5 hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
