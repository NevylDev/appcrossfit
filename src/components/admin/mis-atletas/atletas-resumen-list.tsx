"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowUpRight, ChevronDown, Search, Users } from "lucide-react";
import { Link } from "@/i18n/routing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AthleteAvatar } from "@/components/ui/athlete-avatar";
import {
  getSocioDisplayStatus,
  socioDisplayStatusBadgeVariant,
  type SocioDisplayStatus,
} from "@/lib/membresias/helpers";
import type { MembresiaWithPlan } from "@/lib/queries/memberships";
import type {
  AtletaMarcasSummary,
  AtletaSkillsSummary,
} from "@/lib/queries/atleta-summary";
import {
  formatPrValue,
  formatRecordTipoLabel,
} from "@/lib/progreso/helpers";
import { cn, formatDate } from "@/lib/utils";
import type { AtletaObjetivo, AtletaSkill, Profile } from "@/types/database";

export type AtletaResumenRow = {
  profile: Profile;
  membresia: MembresiaWithPlan | null;
  skills: AtletaSkillsSummary;
  marcas: AtletaMarcasSummary;
  activeGoals: AtletaObjetivo[];
};

function socioStatusLabel(
  status: SocioDisplayStatus,
  ts: (key: string) => string,
  tm: (key: string) => string,
  tmem: (key: string) => string,
  tadmin: (key: string) => string,
  tmy: (key: string) => string
): string {
  switch (status) {
    case "pendiente_pago":
      return ts("pendiente_pago");
    case "activo":
      return ts("activo");
    case "vencida":
      return tm("vencida");
    case "sin_membresia":
      return tmy("noMembership");
    case "por_vencer":
      return tadmin("socioStatusPorVencer");
  }
}

function skillBadgeVariant(estado: string) {
  if (estado === "dominado") return "success" as const;
  if (estado === "logrado") return "warning" as const;
  if (estado === "en_proceso") return "info" as const;
  return "secondary" as const;
}

function markedSkillsCount(skills: AtletaSkillsSummary) {
  return (
    skills.en_proceso.length + skills.logrado.length + skills.dominado.length
  );
}

function AtletaDetailBody({
  row,
  locale,
  status,
  t,
  ts,
  tm,
  tmem,
  tadmin,
  tprogress,
  hideUnmarkedSkills = false,
}: {
  row: AtletaResumenRow;
  locale: string;
  status: SocioDisplayStatus;
  t: (key: string, values?: Record<string, number>) => string;
  ts: (key: string) => string;
  tm: (key: string) => string;
  tmem: (key: string) => string;
  tadmin: (key: string) => string;
  tprogress: (key: string) => string;
  hideUnmarkedSkills?: boolean;
}) {
  const { profile, membresia, skills, marcas, activeGoals } = row;

  const skillGroups = [
    ...(hideUnmarkedSkills
      ? []
      : [
          {
            key: "sin_marcar" as const,
            label: t("notMarked"),
            skillKeys: skills.sin_marcar,
            items: [] as AtletaSkill[],
          },
        ]),
    {
      key: "en_proceso" as const,
      label: t("inProgress"),
      skillKeys: [] as string[],
      items: skills.en_proceso,
    },
    {
      key: "logrado" as const,
      label: t("achieved"),
      skillKeys: [] as string[],
      items: skills.logrado,
    },
    {
      key: "dominado" as const,
      label: t("dominated"),
      skillKeys: [] as string[],
      items: skills.dominado,
    },
  ];

  return (
    <>
      <div className="mt-3 space-y-1.5 md:mt-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t("membershipStatus")}
        </p>
        <Badge variant={socioDisplayStatusBadgeVariant(status)}>
          {socioStatusLabel(status, ts, tm, tmem, tadmin, t)}
        </Badge>
        {membresia?.plan?.nombre && status !== "sin_membresia" && (
          <p className="text-xs text-muted-foreground">
            {membresia.plan.nombre}
            {membresia.fecha_fin
              ? ` · ${formatDate(membresia.fecha_fin, locale)}`
              : ""}
          </p>
        )}
        {profile.telefono && (
          <p className="text-xs text-muted-foreground md:hidden">
            {profile.telefono}
          </p>
        )}
      </div>

      <div className="space-y-4 pt-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            {t("coachGoal")}
          </p>
          {activeGoals.length > 0 ? (
            <ul className="space-y-2">
              {activeGoals.map((goal) => (
                <li
                  key={goal.id}
                  className="rounded-lg border border-orange-500/20 bg-orange-500/5 px-3 py-2.5 space-y-1"
                >
                  <p className="text-sm leading-relaxed">{goal.nombre}</p>
                  {goal.fecha_objetivo && (
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {formatDate(goal.fecha_objetivo, locale)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("noCoachGoal")}</p>
          )}
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            {t("skills")}
          </p>
          {hideUnmarkedSkills && skills.sin_marcar.length > 0 && (
            <p className="text-xs text-muted-foreground mb-2">
              {t("unmarkedSkillsCount", { count: skills.sin_marcar.length })}
            </p>
          )}
          <div className="space-y-3">
            {skillGroups.map(({ key, label, skillKeys, items }) => {
              const count = skillKeys.length + items.length;
              if (count === 0) return null;

              return (
                <div key={key}>
                  <p className="text-[11px] font-medium text-muted-foreground mb-1.5">
                    {label}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {skillKeys.map((skillKey) => (
                      <Badge
                        key={skillKey}
                        variant="outline"
                        className="text-[10px] font-medium text-muted-foreground"
                      >
                        {tprogress(`skills.${skillKey}`)}
                      </Badge>
                    ))}
                    {items.map((skill) => (
                      <Badge
                        key={skill.id}
                        variant={skillBadgeVariant(skill.estado)}
                        className="text-[10px] font-medium"
                      >
                        {tprogress(`skills.${skill.skill}`)}
                      </Badge>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            {t("prsRm")}
          </p>
          {marcas.total === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noPrs")}</p>
          ) : (
            <ul className="space-y-2">
              {marcas.items.map((marca) => (
                <li
                  key={marca.id}
                  className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-sm"
                >
                  <p className="font-medium truncate">
                    {tprogress(`exercises.${marca.ejercicio}`)}
                  </p>
                  <p className="text-muted-foreground text-xs mt-0.5">
                    {formatPrValue(marca.valor, marca.unidad)} ·{" "}
                    {formatRecordTipoLabel(marca, tprogress)} ·{" "}
                    {formatDate(marca.fecha, locale)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

function AtletaMobileRow({
  row,
  locale,
  gymTimezone,
  expanded,
  onToggle,
  canOpenExpediente,
  t,
  ts,
  tm,
  tmem,
  tadmin,
  tprogress,
}: {
  row: AtletaResumenRow;
  locale: string;
  gymTimezone?: string;
  expanded: boolean;
  onToggle: () => void;
  canOpenExpediente: boolean;
  t: (key: string, values?: Record<string, number>) => string;
  ts: (key: string) => string;
  tm: (key: string) => string;
  tmem: (key: string) => string;
  tadmin: (key: string) => string;
  tprogress: (key: string) => string;
}) {
  const { profile, membresia, skills, marcas, activeGoals } = row;
  const status = getSocioDisplayStatus(profile, membresia, gymTimezone);
  const marked = markedSkillsCount(skills);

  return (
    <div className="rounded-2xl border border-white/10 bg-card/50 overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full min-h-14 items-center gap-3 px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-expanded={expanded}
      >
        <AthleteAvatar
          fotoUrl={profile.foto_url}
          seed={profile.id}
          name={profile.nombre_completo}
          className="h-10 w-10 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-sm truncate">
              {profile.nombre_completo}
            </p>
            <Badge
              variant={socioDisplayStatusBadgeVariant(status)}
              className="shrink-0 text-[10px] px-1.5 py-0"
            >
              {socioStatusLabel(status, ts, tm, tmem, tadmin, t)}
            </Badge>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5 truncate tabular-nums">
            {t("mobileSummary", {
              goals: activeGoals.length,
              skills: marked,
              prs: marcas.total,
            })}
          </p>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-180"
          )}
        />
      </button>

      {expanded && (
        <div className="border-t border-white/10 px-3.5 pb-4">
          {canOpenExpediente && (
            <div className="pt-3">
              <Link
                href={`/admin/usuarios/${profile.id}`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-orange-500/25 bg-orange-500/10 px-3 text-xs font-semibold text-orange-300 hover:bg-orange-500/15 transition-colors"
              >
                <span>{t("openExpediente")}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
              </Link>
            </div>
          )}
          <AtletaDetailBody
            row={row}
            locale={locale}
            status={status}
            t={t}
            ts={ts}
            tm={tm}
            tmem={tmem}
            tadmin={tadmin}
            tprogress={tprogress}
            hideUnmarkedSkills
          />
        </div>
      )}
    </div>
  );
}

type StatusFilter = "all" | "active" | "expiring" | "expired";

export function AtletasResumenList({
  athletes,
  locale,
  gymTimezone,
  canOpenExpediente = false,
}: {
  athletes: AtletaResumenRow[];
  locale: string;
  gymTimezone?: string;
  canOpenExpediente?: boolean;
}) {
  const t = useTranslations("myAthletes");
  const tadmin = useTranslations("admin");
  const ts = useTranslations("accountStatus");
  const tm = useTranslations("membership.status");
  const tmem = useTranslations("membership");
  const tprogress = useTranslations("progress");
  const tc = useTranslations("common");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      athletes.filter((row) => {
        const matchesQuery = row.profile.nombre_completo
          .toLowerCase()
          .includes(search.trim().toLowerCase());
        if (!matchesQuery) return false;
        if (statusFilter === "all") return true;
        const st = getSocioDisplayStatus(
          row.profile,
          row.membresia,
          gymTimezone
        );
        if (statusFilter === "active") return st === "activo";
        if (statusFilter === "expiring") {
          return st === "por_vencer" || st === "pendiente_pago";
        }
        return st === "vencida" || st === "sin_membresia";
      }),
    [athletes, gymTimezone, search, statusFilter]
  );

  const statusFilters: { id: StatusFilter; label: string }[] = [
    { id: "all", label: t("filterAll") },
    { id: "active", label: t("filterActive") },
    { id: "expiring", label: t("filterExpiring") },
    { id: "expired", label: t("filterExpired") },
  ];

  if (athletes.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-4 py-12 text-center space-y-2.5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
          <Users className="h-6 w-6 text-muted-foreground/75" aria-hidden />
        </div>
        <p className="font-semibold text-sm">{t("emptyTitle")}</p>
        <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
          {t("emptyDescription")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full min-h-11 rounded-xl pl-9 text-base sm:text-sm"
            aria-label={t("searchPlaceholder")}
          />
        </div>
        <p className="text-xs sm:text-sm text-muted-foreground tabular-nums">
          {filtered.length} {t("athletesFound")}
        </p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none">
        {statusFilters.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setStatusFilter(id)}
            aria-pressed={statusFilter === id}
            className={cn(
              "min-h-10 shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              statusFilter === id
                ? "bg-orange-500/15 text-orange-300 border border-orange-500/35"
                : "bg-card/50 text-muted-foreground hover:text-foreground border border-white/10"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-4 py-10 text-center space-y-3">
          <p className="font-semibold text-sm">{t("emptyTitle")}</p>
          <p className="text-xs text-muted-foreground">{tc("noData")}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-10 rounded-xl"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
            }}
          >
            {t("clearFilters")}
          </Button>
        </div>
      ) : (
        <>
          <div className="md:hidden space-y-2.5">
            {filtered.map((row) => (
              <AtletaMobileRow
                key={row.profile.id}
                row={row}
                locale={locale}
                gymTimezone={gymTimezone}
                expanded={expandedId === row.profile.id}
                onToggle={() =>
                  setExpandedId((current) =>
                    current === row.profile.id ? null : row.profile.id
                  )
                }
                canOpenExpediente={canOpenExpediente}
                t={t}
                ts={ts}
                tm={tm}
                tmem={tmem}
                tadmin={tadmin}
                tprogress={tprogress}
              />
            ))}
          </div>

          <div className="hidden md:grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((row) => {
              const status = getSocioDisplayStatus(
                row.profile,
                row.membresia,
                gymTimezone
              );

              return (
                <Card
                  key={row.profile.id}
                  className="rounded-2xl border-white/10 bg-card/50 overflow-hidden"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <AthleteAvatar
                          fotoUrl={row.profile.foto_url}
                          seed={row.profile.id}
                          name={row.profile.nombre_completo}
                          className="h-11 w-11 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-base truncate">
                            {row.profile.nombre_completo}
                          </p>
                          {row.profile.telefono && (
                            <p className="text-xs text-muted-foreground mt-0.5 truncate tabular-nums">
                              {row.profile.telefono}
                            </p>
                          )}
                        </div>
                      </div>
                      {canOpenExpediente && (
                        <Link
                          href={`/admin/usuarios/${row.profile.id}`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-muted-foreground hover:border-orange-500/35 hover:text-orange-300 transition-colors"
                          title={t("openExpediente")}
                          aria-label={t("openExpediente")}
                        >
                          <ArrowUpRight className="h-4 w-4" aria-hidden />
                        </Link>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="pt-0">
                    <AtletaDetailBody
                      row={row}
                      locale={locale}
                      status={status}
                      t={t}
                      ts={ts}
                      tm={tm}
                      tmem={tmem}
                      tadmin={tadmin}
                      tprogress={tprogress}
                    />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
