"use client";

import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/routing";
import { MoreHorizontal, Phone, Search, UserPlus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { todayInTimezone } from "@/lib/dates/date-only";
import type { AthleteInboxRow } from "@/lib/queries/admin-usuarios-inbox";
import {
  buildUsuariosInboxHref,
  encodeUsuariosReturnParam,
  filterAthleteInboxRows,
  type UsuariosInboxFilters,
  type UsuariosInboxView,
} from "@/lib/admin/usuarios-filters";
import {
  buildAttentionPriorities,
  countAttentionKpis,
  formatLastAttendanceLabel,
  formatMembershipSummary,
  resolveAttentionCenterStatus,
  type AttentionCenterStatus,
} from "@/lib/admin/attention-center-display";
import { DeleteSocioDialog } from "@/components/admin/delete-socio-dialog";
import { WhatsAppReminderButton } from "@/components/admin/whatsapp-reminder-button";

function initials(nombre: string) {
  return nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function StatusBadge({
  status,
  labels,
}: {
  status: AttentionCenterStatus;
  labels: Record<AttentionCenterStatus, string>;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md",
        status === "activo" && "bg-emerald-500/15 text-emerald-400",
        status === "por_vencer" && "bg-amber-500/15 text-amber-300",
        status === "vencido" && "bg-red-500/15 text-red-400",
        status === "sin_asistir" && "bg-white/10 text-muted-foreground"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "activo" && "bg-emerald-400",
          status === "por_vencer" && "bg-amber-400",
          status === "vencido" && "bg-red-400",
          status === "sin_asistir" && "bg-zinc-400"
        )}
        aria-hidden
      />
      {labels[status]}
    </span>
  );
}

const KPI_VIEWS: Array<{
  view: UsuariosInboxView;
  key: "total" | "active" | "expired" | "expiring" | "inactive";
  accent: string;
  mobileSpan: string;
}> = [
  {
    view: "all",
    key: "total",
    accent: "border-white/10",
    mobileSpan: "col-span-2 lg:col-span-1",
  },
  {
    view: "active",
    key: "active",
    accent: "border-emerald-500/30",
    mobileSpan: "col-span-2 lg:col-span-1",
  },
  {
    view: "membership_expired",
    key: "expired",
    accent: "border-red-500/30",
    mobileSpan: "col-span-2 lg:col-span-1",
  },
  {
    view: "membership_expiring",
    key: "expiring",
    accent: "border-amber-500/30",
    mobileSpan: "col-span-3 lg:col-span-1",
  },
  {
    view: "inactive",
    key: "inactive",
    accent: "border-zinc-500/30",
    mobileSpan: "col-span-3 lg:col-span-1",
  },
];

export function UsuariosTable({
  rows,
  locale,
  gymTimezone,
  boxName,
  initialFilters,
}: {
  rows: AthleteInboxRow[];
  locale: string;
  gymTimezone?: string;
  boxName: string;
  initialFilters: UsuariosInboxFilters;
  /** Kept for page compatibility; KPIs are derived client-side from rows. */
  viewCounts?: Record<UsuariosInboxView, number>;
}) {
  const t = useTranslations("admin");
  const tinbox = useTranslations("admin.athletesInbox");
  const tauth = useTranslations("auth");
  const tc = useTranslations("common");
  const [search, setSearch] = useState(initialFilters.q);
  const [view, setView] = useState<UsuariosInboxView>(initialFilters.view);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    email: "",
    password: "",
    nombre: "",
    telefono: "",
    rol: "socio",
  });
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const emptyForm = {
    email: "",
    password: "",
    nombre: "",
    telefono: "",
    rol: "socio" as const,
  };

  const today = todayInTimezone(gymTimezone);
  const kpis = useMemo(() => countAttentionKpis(rows), [rows]);
  const priorities = useMemo(() => buildAttentionPriorities(rows), [rows]);

  const filtered = useMemo(
    () =>
      filterAthleteInboxRows(rows, {
        view,
        q: search,
      }),
    [rows, view, search]
  );

  const statusLabels: Record<AttentionCenterStatus, string> = {
    activo: tinbox("status.active"),
    por_vencer: tinbox("status.expiring"),
    vencido: tinbox("status.expired"),
    sin_asistir: tinbox("status.inactive"),
  };

  const syncUrl = (next: UsuariosInboxFilters) => {
    startTransition(() => {
      router.replace(buildUsuariosInboxHref(next));
    });
  };

  const onViewChange = (nextView: UsuariosInboxView) => {
    setView(nextView);
    syncUrl({ view: nextView, q: search });
  };

  const onSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    syncUrl({ view, q: search });
  };

  const clearFilters = () => {
    setView("all");
    setSearch("");
    syncUrl({ view: "all", q: "" });
  };

  const returnParam = encodeUsuariosReturnParam({ view, q: search });

  const createUser = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/crear-usuario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? tc("error"));
        return;
      }
      setForm(emptyForm);
      setCreateOpen(false);
      router.refresh();
    } catch {
      setError(tc("error"));
    } finally {
      setCreating(false);
    }
  };

  const emptyMessage =
    view !== "all"
      ? tinbox(`empty.${view}` as never)
      : search
        ? tinbox("empty.search")
        : tinbox("empty.all");

  const attendanceLabel = (days: number | null) =>
    formatLastAttendanceLabel(days, {
      today: tinbox("attendance.today"),
      daysAgo: (n) => tinbox("attendance.daysAgo", { days: n }),
      never: tinbox("attendance.never"),
    });

  const membershipLabel = (u: AthleteInboxRow) =>
    formatMembershipSummary(
      {
        membershipStatus: u.membershipStatus,
        fechaFin: u.fechaFin,
        today,
      },
      {
        active: tinbox("membershipLine.active"),
        expiresIn: (days) => tinbox("membershipLine.expiresIn", { days }),
        expiredAgo: (days) => tinbox("membershipLine.expiredAgo", { days }),
        none: tinbox("membershipLine.none"),
      }
    );

  const profileHref = (id: string, extra?: { editContact?: boolean }) => {
    const params = new URLSearchParams();
    if (extra?.editContact) params.set("editContact", "1");
    if (returnParam) params.set("ret", returnParam);
    const qs = params.toString();
    return `/admin/usuarios/${id}${qs ? `?${qs}` : ""}`;
  };

  const membershipTone = (u: AthleteInboxRow) => {
    if (u.membershipStatus === "activo") return "text-emerald-400/90 font-medium";
    if (u.membershipStatus === "por_vencer" || u.membershipStatus === "pendiente_pago") {
      return "text-amber-300/90 font-medium";
    }
    if (u.membershipStatus === "vencida") return "text-red-400/80";
    return "text-muted-foreground";
  };

  const priorityItems = [
    {
      show: priorities.inactive > 0,
      text: tinbox("priorities.inactive", { count: priorities.inactive }),
      view: "inactive" as const,
    },
    {
      show: priorities.expiring > 0,
      text: tinbox("priorities.expiring", { count: priorities.expiring }),
      view: "membership_expiring" as const,
    },
    {
      show: priorities.expired > 0,
      text: tinbox("priorities.expired", { count: priorities.expired }),
      view: "membership_expired" as const,
    },
    {
      show: priorities.newWithoutBooking > 0,
      text: tinbox("priorities.newWithoutBooking", {
        count: priorities.newWithoutBooking,
      }),
      view: "new_without_booking" as const,
    },
  ].filter((p) => p.show);

  const kpiValue = (key: (typeof KPI_VIEWS)[number]["key"]) => {
    switch (key) {
      case "total":
        return kpis.total;
      case "active":
        return kpis.active;
      case "expiring":
        return kpis.expiring;
      case "expired":
        return kpis.expired;
      case "inactive":
        return kpis.inactive;
    }
  };

  return (
    <div className="space-y-4">
      {/* KPIs: 3 + 2 bento simétrico en móvil/tablet, 5 columnas en desktop */}
      <div className="grid grid-cols-6 lg:grid-cols-5 gap-2 sm:gap-3">
        {KPI_VIEWS.map((kpi) => {
          const selected = view === kpi.view;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => onViewChange(kpi.view)}
              aria-pressed={selected}
              className={cn(
                "flex flex-col justify-between rounded-2xl border bg-card/50 px-3 py-3 text-left transition-colors min-h-[88px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                kpi.accent,
                kpi.mobileSpan,
                selected
                  ? "ring-1 ring-orange-500/60 border-orange-500/50 bg-orange-500/10"
                  : "hover:bg-white/[0.03]"
              )}
            >
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <p className="text-[10px] sm:text-[11px] uppercase tracking-wide text-muted-foreground font-semibold leading-tight truncate">
                  {tinbox(`kpis.${kpi.key}`)}
                </p>
                {selected && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-orange-400"
                    aria-hidden
                  />
                )}
              </div>
              <div className="mt-2">
                <p className="text-2xl font-black tabular-nums leading-none text-foreground">
                  {kpiValue(kpi.key)}
                </p>
                <p className="mt-1 hidden sm:block text-[11px] text-muted-foreground/85 truncate">
                  {tinbox(`kpisHint.${kpi.key}`)}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Prioridades de hoy */}
      {priorityItems.length > 0 ? (
        <section className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.04] px-4 py-3.5 space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-amber-200">
            {tinbox("priorities.title")}
          </h2>
          <ul className="space-y-1">
            {priorityItems.map((item) => {
              const selected = view === item.view;
              return (
              <li key={item.text}>
                <button
                  type="button"
                  onClick={() => onViewChange(item.view)}
                  className={cn(
                    "min-h-10 text-xs sm:text-sm transition-colors text-left w-full rounded-xl px-2.5 py-2 -mx-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "bg-amber-500/12 text-foreground font-medium"
                      : "text-muted-foreground hover:bg-white/[0.03] hover:text-foreground"
                  )}
                >
                  <span className="text-amber-400/90 mr-1.5" aria-hidden>
                    ⚠
                  </span>
                  {item.text}
                </button>
              </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Search + create */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={onSearchSubmit} className="flex gap-2 w-full sm:max-w-md">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              placeholder={tinbox("searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-11 rounded-xl pl-9 text-base sm:text-sm"
              aria-label={tinbox("searchPlaceholder")}
            />
          </div>
          <Button type="submit" variant="secondary" className="min-h-11 rounded-xl shrink-0">
            {tc("search")}
          </Button>
        </form>
        <Dialog
          open={createOpen}
          onOpenChange={(open) => {
            setCreateOpen(open);
            if (!open) setError(null);
          }}
        >
          <DialogTrigger asChild>
            <Button className="min-h-11 rounded-xl font-semibold gap-1.5">
              <UserPlus className="h-4 w-4 shrink-0" aria-hidden />
              {t("createUser")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("createUser")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{tinbox("fields.name")}</Label>
                <Input
                  value={form.nombre}
                  onChange={(e) =>
                    setForm({ ...form, nombre: e.target.value })
                  }
                  className="min-h-11 text-base"
                />
              </div>
              <div>
                <Label>{tinbox("fields.email")}</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) =>
                    setForm({ ...form, email: e.target.value })
                  }
                  className="min-h-11 text-base"
                />
              </div>
              <div>
                <Label>{tinbox("fields.password")}</Label>
                <PasswordInput
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  className="min-h-11 text-base"
                />
              </div>
              <div>
                <Label>{tauth("phone")}</Label>
                <Input
                  value={form.telefono}
                  onChange={(e) =>
                    setForm({ ...form, telefono: e.target.value })
                  }
                  className="min-h-11 text-base"
                />
              </div>
              {error && <p className="text-sm text-red-400">{error}</p>}
              <Button
                onClick={createUser}
                disabled={creating}
                className="w-full min-h-11"
              >
                {creating ? tc("loading") : t("createUser")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {(view !== "all" || search) && (
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>
            {tinbox("showingCount", { count: filtered.length })}
            {isPending ? ` · ${tc("loading")}` : null}
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="min-h-11 text-orange-400 hover:text-orange-300 font-medium"
          >
            {tinbox("clearFilters")}
          </button>
        </div>
      )}

      {/* Desktop table */}
      <div className="rounded-2xl border border-white/10 bg-card/40 overflow-x-auto hidden md:block">
        <table className="w-full text-sm">
          <thead className="bg-white/[0.03]">
            <tr>
              <th className="text-left p-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                {tinbox("columns.name")}
              </th>
              <th className="text-left p-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                {tinbox("columns.status")}
              </th>
              <th className="text-left p-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                {tinbox("columns.lastAttendance")}
              </th>
              <th className="text-left p-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                {tinbox("columns.membership")}
              </th>
              <th className="p-4 text-right text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                {tinbox("columns.actions")}
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => {
              const status = resolveAttentionCenterStatus(u);
              const hasPhone = Boolean(u.telefono?.trim());
              return (
                <tr
                  key={u.id}
                  className="border-t border-white/5 hover:bg-white/[0.025] transition-colors"
                >
                  <td className="p-4">
                    <Link
                      href={profileHref(u.id)}
                      className="flex items-center gap-3 min-w-0 group"
                    >
                      <Avatar className="h-9 w-9 shrink-0 ring-1 ring-white/10">
                        {u.foto_url ? (
                          <AvatarImage src={u.foto_url} alt="" />
                        ) : null}
                        <AvatarFallback className="text-xs font-semibold">
                          {initials(u.nombre_completo)}
                        </AvatarFallback>
                      </Avatar>
                      <p className="font-semibold truncate group-hover:text-orange-300 transition-colors">
                        {u.nombre_completo}
                      </p>
                    </Link>
                  </td>
                  <td className="p-4 whitespace-nowrap">
                    <StatusBadge status={status} labels={statusLabels} />
                  </td>
                  <td className="p-4 text-muted-foreground tabular-nums whitespace-nowrap">
                    {attendanceLabel(u.daysSinceAttendance)}
                  </td>
                  <td className={cn("p-4 whitespace-nowrap", membershipTone(u))}>
                    {membershipLabel(u)}
                  </td>
                  <td className="p-4">
                    <div className="flex items-center justify-end gap-1.5">
                      {hasPhone ? (
                        <WhatsAppReminderButton
                          phone={u.telefono}
                          nombre={u.nombre_completo}
                          fechaFin={u.fechaFin}
                          locale={locale}
                          type={u.whatsappType}
                          boxName={boxName}
                          athleteId={u.id}
                          compact
                          compactLabel
                        />
                      ) : (
                        <Link
                          href={profileHref(u.id, { editContact: true })}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-orange-500/25 bg-orange-500/[0.07] px-2.5 text-xs font-semibold text-orange-300 hover:border-orange-500/45 hover:bg-orange-500/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                          <span>{tinbox("addPhoneAction")}</span>
                        </Link>
                      )}
                      <Link href={profileHref(u.id)}>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-9 rounded-xl font-medium"
                        >
                          {tinbox("openProfile")}
                        </Button>
                      </Link>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-9 w-9 rounded-xl"
                            aria-label={tinbox("moreActions")}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 p-2">
                          <DeleteSocioDialog
                            userId={u.user_id}
                            nombre={u.nombre_completo}
                          />
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="py-12 px-4 text-center space-y-3">
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
            {(view !== "all" || search) ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10 rounded-xl"
                onClick={clearFilters}
              >
                {tinbox("clearFilters")}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="min-h-10 rounded-xl gap-1.5"
                onClick={() => setCreateOpen(true)}
              >
                <UserPlus className="h-4 w-4" aria-hidden />
                {t("createUser")}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {filtered.map((u) => {
          const status = resolveAttentionCenterStatus(u);
          return (
            <article
              key={u.id}
              className="rounded-2xl border border-white/10 bg-card/50 p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                <Avatar className="h-11 w-11 shrink-0 ring-1 ring-white/10">
                  {u.foto_url ? (
                    <AvatarImage src={u.foto_url} alt="" />
                  ) : null}
                  <AvatarFallback>{initials(u.nombre_completo)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="font-bold text-base truncate">
                    {u.nombre_completo}
                  </p>
                  <StatusBadge status={status} labels={statusLabels} />
                  <p className="text-xs text-muted-foreground tabular-nums pt-0.5">
                    {attendanceLabel(u.daysSinceAttendance)} ·{" "}
                    <span className={membershipTone(u)}>
                      {membershipLabel(u)}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                {u.telefono?.trim() ? (
                  <WhatsAppReminderButton
                    phone={u.telefono}
                    nombre={u.nombre_completo}
                    fechaFin={u.fechaFin}
                    locale={locale}
                    type={u.whatsappType}
                    boxName={boxName}
                    athleteId={u.id}
                    compact
                  />
                ) : (
                  <Link
                    href={profileHref(u.id, { editContact: true })}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-orange-500/25 bg-orange-500/[0.08] px-3 text-xs font-semibold text-orange-300 hover:border-orange-500/45 hover:bg-orange-500/15 transition-colors"
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>{tinbox("addPhoneAction")}</span>
                  </Link>
                )}
                <Link href={profileHref(u.id)} className="flex-1 min-w-0">
                  <Button variant="outline" className="w-full min-h-11 rounded-xl">
                    {tinbox("openProfile")}
                  </Button>
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="min-h-11 min-w-11 rounded-xl"
                      aria-label={tinbox("moreActions")}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48 p-2">
                    <DeleteSocioDialog
                      userId={u.user_id}
                      nombre={u.nombre_completo}
                    />
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </article>
          );
        })}
        {filtered.length === 0 && (
          <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.015] py-10 px-4 text-center space-y-3">
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
            {(view !== "all" || search) ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 rounded-xl"
                onClick={clearFilters}
              >
                {tinbox("clearFilters")}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="min-h-11 rounded-xl gap-1.5"
                onClick={() => setCreateOpen(true)}
              >
                <UserPlus className="h-4 w-4" aria-hidden />
                {t("createUser")}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
