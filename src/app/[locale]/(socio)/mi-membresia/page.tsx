import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/routing";
import { requireRole } from "@/lib/auth/get-profile";
import { getBoxConfig } from "@/lib/box/config";
import { APP_CONFIG } from "@/lib/config/app-config";
import { daysUntilDateOnly, todayInTimezone } from "@/lib/dates/date-only";
import { syncMembresiaEstadoLocal } from "@/lib/membresias/helpers";
import { getAtletaAttendanceStats } from "@/lib/queries/progreso-attendance";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MembershipBanner } from "@/components/membresias/membership-banner";
import { SocioPageHeader } from "@/components/socio/socio-page-header";
import { cn, formatDate } from "@/lib/utils";
import {
  Bell,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Clock,
  CreditCard,
  Flame,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { Membresia, Plan } from "@/types/database";

export const dynamic = "force-dynamic";

type MembresiaWithPlan = Membresia & { plan: Plan | null };

export default async function MiMembresiaPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("membership");
  const tp = await getTranslations("membership.portal");
  const ts = await getTranslations("socio");
  const tm = await getTranslations("membership.status");
  const profile = await requireRole(locale, ["socio"]);
  const boxConfig = await getBoxConfig(profile.box_id);
  const today = todayInTimezone(boxConfig.timezone);
  const supabase = await createClient();

  const [{ data: membresias }, attendance] = await Promise.all([
    supabase
      .from("membresias")
      .select("*, plan:planes(*)")
      .eq("usuario_id", profile.id)
      .order("fecha_fin", { ascending: false }),
    getAtletaAttendanceStats(profile.id, boxConfig.timezone),
  ]);

  const history = (membresias as MembresiaWithPlan[] | null) ?? [];
  const current = history[0];
  const tz = boxConfig.timezone;
  const currentEstado = current
    ? syncMembresiaEstadoLocal(current.fecha_fin, current.estado, tz)
    : null;
  const daysLeft =
    currentEstado === "vigente"
      ? daysUntilDateOnly(current!.fecha_fin, today)
      : null;

  const totalCycleDays = current
    ? Math.max(1, daysUntilDateOnly(current.fecha_fin, current.fecha_inicio))
    : 30;
  const remainingClamped = Math.max(0, daysLeft ?? 0);
  const elapsedPct =
    currentEstado === "vigente" && daysLeft !== null
      ? Math.min(
          100,
          Math.max(
            4,
            Math.round(((totalCycleDays - remainingClamped) / totalCycleDays) * 100)
          )
        )
      : 100;

  const isExpiringSoon =
    currentEstado === "vigente" &&
    daysLeft !== null &&
    daysLeft <= APP_CONFIG.ALERTA_VENCIMIENTO_DIAS;
  const isActive = currentEstado === "vigente";

  const boxRules = [
    {
      icon: Clock,
      text: tp("ruleCancel", { hours: APP_CONFIG.CANCELACION_HORAS }),
    },
    {
      icon: CalendarCheck,
      text: tp("ruleBookingClose", { minutes: APP_CONFIG.RESERVA_CIERRE_MINUTOS }),
    },
    {
      icon: ShieldCheck,
      text: tp("ruleMaxBookings", { max: APP_CONFIG.MAX_SOCIO_FUTURE_RESERVAS }),
    },
    {
      icon: Bell,
      text: tp("ruleExpiryAlert", { days: APP_CONFIG.ALERTA_VENCIMIENTO_DIAS }),
    },
  ];

  const quickLinks = [
    { href: "/mis-reservas", icon: Calendar, label: tp("goToBookings") },
    { href: "/mi-progreso", icon: TrendingUp, label: tp("goToProgress") },
    { href: "/legacy", icon: Sparkles, label: tp("goToLegacy") },
  ] as const;

  return (
    <div className="space-y-5 max-w-xl md:max-w-2xl">
      <SocioPageHeader
        title={t("title")}
        subtitle={ts("membershipSubtitle")}
        className="hidden md:block"
      />

      {profile.estado_cuenta === "inactivo" ? (
        <MembershipBanner type="blocked" locale={locale} />
      ) : profile.estado_cuenta === "pendiente_pago" ? (
        <MembershipBanner type="pending" locale={locale} />
      ) : currentEstado === "vencida" && current ? (
        <MembershipBanner
          type="expired"
          expiryDate={current.fecha_fin}
          locale={locale}
        />
      ) : null}

      <section
        className={cn(
          "relative overflow-hidden rounded-2xl p-5 shadow-lg",
          isActive
            ? "brand-gradient text-white glow-primary"
            : "border border-white/10 bg-card/70 text-foreground"
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p
              className={cn(
                "text-[11px] font-bold uppercase tracking-[0.14em]",
                isActive ? "text-white/80" : "text-muted-foreground"
              )}
            >
              {t("currentPlan")}
            </p>
            {current ? (
              <p className="text-2xl font-black mt-1 leading-tight truncate">
                {current.plan?.nombre}
              </p>
            ) : (
              <p className="text-lg font-bold mt-1 text-muted-foreground">
                {t("noMembership")}
              </p>
            )}
          </div>
          {current && currentEstado && (
            <Badge
              variant={isActive ? "success" : "destructive"}
              className={cn(
                "shrink-0 px-2.5 py-1 text-xs font-bold",
                isActive && "bg-black/25 text-white border border-white/25"
              )}
            >
              {tm(currentEstado)}
            </Badge>
          )}
        </div>

        {current && (
          <div className="mt-4 space-y-3">
            <div
              className={cn(
                "flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium",
                isActive ? "text-white/90" : "text-muted-foreground"
              )}
            >
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {t("expires")}: {formatDate(current.fecha_fin, locale)}
              </span>
              <span className={isActive ? "text-white/75" : "text-muted-foreground/80"}>
                {tp("startedOn", { date: formatDate(current.fecha_inicio, locale) })}
              </span>
            </div>

            {isActive && daysLeft !== null && daysLeft >= 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-white/80">{tp("cycleProgress")}</span>
                  <span className="rounded-lg bg-black/25 px-2 py-0.5 tabular-nums text-white">
                    {t("daysRemaining", { days: daysLeft })}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-black/25">
                  <div
                    className="h-full rounded-full bg-white/90 transition-all"
                    style={{ width: `${elapsedPct}%` }}
                  />
                </div>
              </div>
            )}

            {isExpiringSoon && (
              <p className="rounded-xl bg-black/25 px-3 py-2 text-xs font-medium leading-relaxed text-white">
                {tp("expiringSoonHint")}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {isActive && profile.estado_cuenta === "activo" ? (
                <Button
                  asChild
                  size="sm"
                  className="min-h-11 rounded-xl bg-black/30 text-white hover:bg-black/45 border border-white/20 font-semibold px-4"
                >
                  <Link href="/mis-reservas">{tp("bookClassCta")}</Link>
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">{tp("renewHint")}</p>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          {tp("attendanceTitle")}
        </h2>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-2.5 py-3 text-center">
            <p className="text-xl font-black tabular-nums leading-none">
              {attendance.classesThisWeek}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1.5 truncate">
              {tp("thisWeek")}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-2.5 py-3 text-center">
            <p className="text-xl font-black tabular-nums leading-none">
              {attendance.classesThisMonth}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1.5 truncate">
              {tp("thisMonth")}
            </p>
          </div>
          <div
            className={cn(
              "rounded-2xl border px-2.5 py-3 text-center",
              attendance.streak > 0
                ? "border-orange-500/30 bg-orange-500/[0.08]"
                : "border-white/10 bg-white/[0.03]"
            )}
          >
            <p
              className={cn(
                "inline-flex items-center justify-center gap-1 text-xl font-black tabular-nums leading-none",
                attendance.streak > 0 ? "text-orange-300" : "text-foreground"
              )}
            >
              {attendance.streak > 0 && (
                <Flame className="h-4 w-4 text-orange-400 shrink-0" aria-hidden />
              )}
              {attendance.streak}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1.5 truncate">
              {tp("streak")}
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          {tp("quickAccessTitle")}
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {quickLinks.map(({ href, icon: Icon, label }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-card/50 px-2 py-3 text-center hover:border-primary/40 hover:bg-white/[0.04] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className="h-4 w-4 text-primary shrink-0" aria-hidden />
              <span className="w-full truncate text-xs font-semibold text-foreground/90">
                {label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-card/40 p-4 space-y-3">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          {tp("rulesTitle")}
        </h2>
        <ul className="space-y-2.5">
          {boxRules.map(({ icon: Icon, text }) => (
            <li
              key={text}
              className="flex items-start gap-2.5 text-xs leading-relaxed text-muted-foreground"
            >
              <Icon className="h-4 w-4 text-orange-400/80 shrink-0 mt-0.5" aria-hidden />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          {t("history")}
        </h2>
        {history.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-muted-foreground">
            {tp("noHistoryYet")}
          </p>
        ) : (
          <div className="space-y-2">
            {history.map((m) => {
              const estado = syncMembresiaEstadoLocal(m.fecha_fin, m.estado, tz);
              return (
                <div
                  key={m.id}
                  className="rounded-2xl border border-white/10 bg-card/50 px-4 py-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <CreditCard className="h-4 w-4 text-primary shrink-0" aria-hidden />
                      <p className="text-sm font-semibold truncate">
                        {m.plan?.nombre}
                      </p>
                    </div>
                    <Badge
                      variant={
                        estado === "vigente"
                          ? "success"
                          : estado === "vencida"
                            ? "destructive"
                            : "secondary"
                      }
                      className="shrink-0"
                    >
                      {tm(estado)}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground pl-6 tabular-nums">
                    {formatDate(m.fecha_inicio, locale)} –{" "}
                    {formatDate(m.fecha_fin, locale)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
