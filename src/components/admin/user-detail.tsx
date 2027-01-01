"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatDate } from "@/lib/utils";
import { computeFechaFin, syncMembresiaEstadoLocal } from "@/lib/membresias/helpers";
import { useRouter, Link } from "@/i18n/routing";
import type { Profile, Membresia, Plan } from "@/types/database";
import type { AthleteClassHistoryItem } from "@/lib/queries/athlete-history";
import { DeleteSocioDialog } from "@/components/admin/delete-socio-dialog";
import { MembershipExpiryAlert } from "@/components/admin/membership-expiry-alert";
import { ClassHistoryList } from "@/components/clases/class-history-list";
import { FeatureGate } from "@/components/plans/feature-gate";
import type { BoxEntitlements } from "@/lib/entitlements/types";

export function UserDetailClient({
  user,
  email: initialEmail,
  membresias,
  classHistory,
  planes,
  locale,
  entitlements,
  progressSummary,
  attendanceMeta,
  initialOpenContact = false,
}: {
  user: Profile;
  email: string | null;
  membresias: (Membresia & { plan: Plan | null })[];
  classHistory: AthleteClassHistoryItem[];
  planes: Plan[];
  locale: string;
  entitlements: BoxEntitlements;
  progressSummary?: {
    recentPrs: Array<{
      ejercicio: string;
      valor: number;
      unidad: string;
      fecha: string;
    }>;
    recentSkills: Array<{ skill: string; estado: string }>;
    misAtletasHref: string;
  };
  attendanceMeta?: {
    lastAttendanceDate: string | null;
    daysSinceAttendance: number | null;
    hasWeekBooking: boolean;
  };
  initialOpenContact?: boolean;
}) {
  const t = useTranslations("membership");
  const tm = useTranslations("membership.status");
  const ta = useTranslations("admin");
  const tinbox = useTranslations("admin.athletesInbox");
  const tc = useTranslations("common");
  const tauth = useTranslations("auth");
  const tp = useTranslations("progress");
  const tmy = useTranslations("myAthletes");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState(initialEmail ?? "");
  const [telefono, setTelefono] = useState(user.telefono ?? "");
  const [contactOpen, setContactOpen] = useState(
    user.rol === "socio" && initialOpenContact
  );
  const [contactForm, setContactForm] = useState({
    email: initialEmail ?? "",
    telefono: user.telefono ?? "",
  });
  const [planId, setPlanId] = useState(planes[0]?.id ?? "");
  const [activateOpen, setActivateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [activateFechaFin, setActivateFechaFin] = useState("");
  const [editPlanId, setEditPlanId] = useState("");
  const [editFechaInicio, setEditFechaInicio] = useState("");
  const [editFechaFin, setEditFechaFin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [contactSuccess, setContactSuccess] = useState(false);
  const current = membresias[0];
  const currentEstado = current
    ? syncMembresiaEstadoLocal(current.fecha_fin, current.estado)
    : null;
  const hasActiveMembership = currentEstado === "vigente";
  const canEditMembership =
    !!current && current.estado !== "cancelada";

  const openEditDialog = () => {
    if (!current) return;
    setError(null);
    setEditPlanId(current.plan_id);
    setEditFechaInicio(current.fecha_inicio);
    setEditFechaFin(current.fecha_fin);
    setEditOpen(true);
  };

  const getSelectedPlan = () => planes.find((p) => p.id === planId);

  const defaultFechaFin = () => {
    const plan = getSelectedPlan() ?? planes[0];
    const inicio = new Date().toISOString().split("T")[0];
    return computeFechaFin(inicio, plan?.duracion_dias ?? 30);
  };

  const openContactDialog = () => {
    setError(null);
    setContactForm({ email, telefono });
    setContactOpen(true);
  };

  const saveContact = async () => {
    if (!contactForm.email.trim()) {
      setError(ta("contactEmailRequired"));
      return;
    }

    setLoading(true);
    setError(null);
    setContactSuccess(false);

    try {
      const res = await fetch("/api/admin/usuario", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: user.user_id,
          email: contactForm.email.trim(),
          telefono: contactForm.telefono.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? tc("error"));
        return;
      }
      setEmail(data.email ?? contactForm.email.trim());
      setTelefono(contactForm.telefono.trim());
      setContactSuccess(true);
      setContactOpen(false);
      router.refresh();
    } catch {
      setError(tc("error"));
    } finally {
      setLoading(false);
    }
  };

  const callMembresiaApi = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/admin/membresia", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let data: { error?: string } = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(tc("error"));
    }
    if (!res.ok) {
      throw new Error(data.error ?? tc("error"));
    }
    return data;
  };

  const assignPlan = async (manual = false) => {
    setError(null);
    setSuccess(false);

    if (!planId) {
      setError(t("selectPlan"));
      return;
    }

    if (manual && !activateFechaFin) {
      setError(t("invalidDate"));
      return;
    }

    setLoading(true);
    try {
      await callMembresiaApi({
        action: "assign",
        usuario_id: user.id,
        plan_id: planId,
        manual,
        fecha_fin: manual ? activateFechaFin : undefined,
      });
      setSuccess(true);
      setActivateOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : tc("error"));
    } finally {
      setLoading(false);
    }
  };

  const updateMembership = async () => {
    if (!current) return;
    setError(null);
    setSuccess(false);

    if (!editPlanId) {
      setError(t("selectPlan"));
      return;
    }

    if (!editFechaInicio || !editFechaFin) {
      setError(t("invalidDate"));
      return;
    }

    if (editFechaFin < editFechaInicio) {
      setError(t("invalidDate"));
      return;
    }

    setLoading(true);
    try {
      await callMembresiaApi({
        action: "update",
        membresia_id: current.id,
        plan_id: editPlanId,
        fecha_inicio: editFechaInicio,
        fecha_fin: editFechaFin,
      });
      setSuccess(true);
      setEditOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : tc("error"));
    } finally {
      setLoading(false);
    }
  };

  const attended = classHistory.filter((r) => r.estado === "asistio").length;
  const noShow = classHistory.filter((r) => r.estado === "no_asistio").length;
  const upcoming = classHistory.filter((r) => r.estado === "confirmada").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-muted-foreground text-sm">
            {email || "—"} · {telefono || ta("noPhoneForWhatsApp")}
          </p>
          {user.bio && <p className="mt-2 text-sm">{user.bio}</p>}
        </div>
        {user.rol === "socio" && (
          <DeleteSocioDialog
            userId={user.user_id}
            nombre={user.nombre_completo}
            variant="button"
            redirectAfterDelete
          />
        )}
      </div>

      {contactSuccess && (
        <p className="text-sm text-green-400">{ta("contactUpdated")}</p>
      )}
      {success && (
        <p className="text-sm text-green-400">{t("assignSuccess")}</p>
      )}
      {error && !activateOpen && !editOpen && !contactOpen && (
        <p className="text-sm text-red-400">{error}</p>
      )}

      {user.rol === "socio" && (
        <Card className="rounded-2xl border-white/10 bg-card/50">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between space-y-0">
            <div className="min-w-0">
              <CardTitle className="text-base">{ta("contactInfo")}</CardTitle>
              <CardDescription>{ta("editContactDesc")}</CardDescription>
            </div>
            <Dialog
              open={contactOpen}
              onOpenChange={(open) => {
                if (open) openContactDialog();
                else setContactOpen(false);
              }}
            >
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="min-h-10 rounded-xl shrink-0">
                  {ta("editContact")}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{ta("editContact")}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>{tauth("email")}</Label>
                    <Input
                      type="email"
                      className="min-h-11 rounded-xl"
                      value={contactForm.email}
                      onChange={(e) =>
                        setContactForm({ ...contactForm, email: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{tauth("phone")}</Label>
                    <Input
                      type="tel"
                      className="min-h-11 rounded-xl"
                      value={contactForm.telefono}
                      onChange={(e) =>
                        setContactForm({
                          ...contactForm,
                          telefono: e.target.value,
                        })
                      }
                    />
                  </div>
                  {error && contactOpen && (
                    <p className="text-sm text-red-400">{error}</p>
                  )}
                  <Button
                    onClick={saveContact}
                    disabled={loading || !contactForm.email.trim()}
                    className="w-full min-h-11 rounded-xl font-semibold"
                  >
                    {loading ? tc("loading") : tc("save")}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
            <div className="rounded-xl border border-white/5 bg-black/20 px-3.5 py-2.5 min-w-0">
              <p className="text-xs text-muted-foreground">{tauth("email")}</p>
              <p className="font-medium truncate mt-0.5">{email || "—"}</p>
            </div>
            <div className="rounded-xl border border-white/5 bg-black/20 px-3.5 py-2.5 min-w-0">
              <p className="text-xs text-muted-foreground">{tauth("phone")}</p>
              <p className="font-medium truncate mt-0.5">{telefono || "—"}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {current?.fecha_fin && user.rol === "socio" && (
        <MembershipExpiryAlert
          nombre={user.nombre_completo}
          telefono={user.telefono}
          fechaFin={current.fecha_fin}
          locale={locale}
        />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="rounded-2xl border-white/10 bg-card/50">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{ta("attendanceCount")}</p>
            <p className="mt-1.5 text-2xl font-black tabular-nums">{attended}</p>
            <p className="text-[11px] text-muted-foreground mt-1 truncate">
              {attendanceMeta?.daysSinceAttendance != null
                ? tinbox("daysSince", {
                    days: attendanceMeta.daysSinceAttendance,
                  })
                : tinbox("noAttendance")}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-white/10 bg-card/50">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{ta("noShowCount")}</p>
            <p className="mt-1.5 text-2xl font-black tabular-nums">{noShow}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-white/10 bg-card/50">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{ta("upcomingBookings")}</p>
            <p className="mt-1.5 text-2xl font-black tabular-nums">{upcoming}</p>
            <p className="text-[11px] text-muted-foreground mt-1 truncate">
              {attendanceMeta?.hasWeekBooking
                ? tinbox("expediente.hasWeekBooking")
                : tinbox("expediente.noWeekBooking")}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-white/10 bg-card/50">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t("currentPlan")}</p>
            <p className="mt-1 text-base font-bold truncate">
              {current?.plan?.nombre ?? t("noMembership")}
            </p>
            {current && (
              <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                {t("expires")}: {formatDate(current.fecha_fin, locale)}
              </p>
            )}
            {currentEstado && (
              <Badge
                variant={currentEstado === "vigente" ? "success" : "destructive"}
                className="mt-2"
              >
                {tm(currentEstado)}
              </Badge>
            )}
          </CardContent>
        </Card>
      </div>

      {progressSummary ? (
        <Card className="rounded-2xl border-white/10 bg-card/50">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between space-y-0">
            <div>
              <CardTitle className="text-base">{tinbox("expediente.progressTitle")}</CardTitle>
              <CardDescription>
                {tinbox("expediente.progressDesc")}
              </CardDescription>
            </div>
            <Link
              href={progressSummary.misAtletasHref}
              className="text-xs font-semibold text-orange-400 hover:text-orange-300 min-h-10 inline-flex items-center shrink-0"
            >
              {tinbox("expediente.viewMisAtletas")}
            </Link>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/5 bg-black/20 p-3.5">
              <p className="text-xs font-semibold text-muted-foreground mb-2">
                {tinbox("expediente.recentPrs")}
              </p>
              {progressSummary.recentPrs.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {tinbox("expediente.noProgress")}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {progressSummary.recentPrs.map((p, idx) => (
                    <li key={`${p.ejercicio}-${idx}`} className="text-sm flex items-center justify-between gap-2">
                      <span className="truncate">{tp(`exercises.${p.ejercicio}` as never)}</span>
                      <span className="tabular-nums font-semibold text-orange-300 shrink-0">
                        {p.valor} {p.unidad}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-white/5 bg-black/20 p-3.5">
              <p className="text-xs font-semibold text-muted-foreground mb-2">
                {tinbox("expediente.recentSkills")}
              </p>
              {progressSummary.recentSkills.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {tinbox("expediente.noProgress")}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {progressSummary.recentSkills.map((s) => (
                    <li key={`${s.skill}-${s.estado}`} className="text-sm flex items-center justify-between gap-2">
                      <span className="truncate">{tp(`skills.${s.skill}` as never)}</span>
                      <Badge
                        variant={s.estado === "dominado" ? "success" : "warning"}
                        className="text-[10px] shrink-0"
                      >
                        {s.estado === "dominado"
                          ? tmy("dominated")
                          : s.estado === "logrado"
                            ? tmy("achieved")
                            : tmy("inProgress")}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="rounded-2xl border-white/10 bg-card/50">
        <CardHeader>
          <CardTitle className="text-base">
            {current ? t("manageMembership") : t("assignPlan")}
          </CardTitle>
          <CardDescription>
            {current
              ? hasActiveMembership
                ? t("manageActiveDesc")
                : t("manageExpiredDesc")
              : t("assignPlanDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          {planes.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tc("noData")}</p>
          ) : canEditMembership ? (
            <Dialog
              open={editOpen}
              onOpenChange={(open) => {
                if (open) openEditDialog();
                else setEditOpen(false);
              }}
            >
              <DialogTrigger asChild>
                <Button className="min-h-11 rounded-xl font-semibold">
                  {t("editMembership")}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("editMembership")}</DialogTitle>
                </DialogHeader>
                <p className="text-sm text-muted-foreground">
                  {t("editMembershipDesc")}
                </p>
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>{t("currentPlan")}</Label>
                    <Select value={editPlanId} onValueChange={setEditPlanId}>
                      <SelectTrigger className="min-h-11 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {planes.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-fecha-inicio">{t("startDate")}</Label>
                    <Input
                      id="edit-fecha-inicio"
                      type="date"
                      className="min-h-11 rounded-xl"
                      value={editFechaInicio}
                      onChange={(e) => setEditFechaInicio(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-fecha-fin">{t("expires")}</Label>
                    <Input
                      id="edit-fecha-fin"
                      type="date"
                      className="min-h-11 rounded-xl"
                      value={editFechaFin}
                      onChange={(e) => setEditFechaFin(e.target.value)}
                    />
                  </div>
                  {error && editOpen && (
                    <p className="text-sm text-red-400">{error}</p>
                  )}
                  <Button
                    type="button"
                    onClick={updateMembership}
                    disabled={loading}
                    className="w-full min-h-11 rounded-xl font-semibold"
                  >
                    {loading ? tc("loading") : tc("save")}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          ) : (
            <>
              <Select value={planId} onValueChange={setPlanId}>
                <SelectTrigger className="w-full sm:w-52 min-h-11 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {planes.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex flex-col gap-1">
                <Button
                  onClick={() => assignPlan(false)}
                  disabled={loading || !planId}
                  className="min-h-11 rounded-xl font-semibold"
                >
                  {loading ? tc("loading") : t("assignPlanAuto")}
                </Button>
                <p className="text-xs text-muted-foreground max-w-xs">
                  {t("assignPlanAutoDesc")}
                </p>
              </div>
              <Dialog
                open={activateOpen}
                onOpenChange={(open) => {
                  if (open) {
                    setError(null);
                    setActivateFechaFin(defaultFechaFin());
                  }
                  setActivateOpen(open);
                }}
              >
                <DialogTrigger asChild>
                  <Button variant="outline" className="min-h-11 rounded-xl">
                    {t("activateMonth")}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t("activateMonth")}</DialogTitle>
                  </DialogHeader>
                  <p className="text-sm text-muted-foreground">
                    {t("activateMonthDesc")}
                  </p>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="activate-fecha-fin">{t("expires")}</Label>
                      <Input
                        id="activate-fecha-fin"
                        name="activate-fecha-fin"
                        type="date"
                        className="min-h-11 rounded-xl"
                        value={activateFechaFin}
                        onChange={(e) => setActivateFechaFin(e.target.value)}
                      />
                    </div>
                    {error && activateOpen && (
                      <p className="text-sm text-red-400">{error}</p>
                    )}
                    <Button
                      type="button"
                      onClick={() => assignPlan(true)}
                      disabled={loading || !planId}
                      className="w-full min-h-11 rounded-xl font-semibold"
                    >
                      {loading ? tc("loading") : t("activateMonth")}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </>
          )}
        </CardContent>
      </Card>

      <FeatureGate
        entitlements={entitlements}
        featureKey="historial_completo"
        title={ta("classHistory")}
        description={ta("classHistoryDesc")}
      >
      <Card className="rounded-2xl border-white/10 bg-card/50">
        <CardHeader>
          <CardTitle className="text-base">{ta("classHistory")}</CardTitle>
          <CardDescription>
            {ta("classHistoryDesc")}
            {classHistory.length > 0 && (
              <span className="mt-1 block font-medium text-foreground/80">
                {ta("classHistorySummary", {
                  attended,
                  noShow,
                  upcoming,
                })}
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {classHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">{ta("noClassHistory")}</p>
          ) : (
            <ClassHistoryList items={classHistory} locale={locale} />
          )}
        </CardContent>
      </Card>
      </FeatureGate>

      <Card className="rounded-2xl border-white/10 bg-card/50">
        <CardHeader>
          <CardTitle className="text-base">{ta("membershipHistory")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {membresias.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {ta("noMembershipHistory")}
            </p>
          ) : (
            membresias.map((m) => (
              <div
                key={m.id}
                className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-white/5 bg-black/20 px-3.5 py-2.5 text-sm"
              >
                <span className="font-medium truncate">
                  {m.plan?.nombre ?? t("noMembership")}
                </span>
                <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums shrink-0">
                  <span>
                    {formatDate(m.fecha_inicio, locale)} –{" "}
                    {formatDate(m.fecha_fin, locale)}
                  </span>
                  <Badge
                    variant={
                      syncMembresiaEstadoLocal(m.fecha_fin, m.estado) ===
                      "vigente"
                        ? "success"
                        : "secondary"
                    }
                    className="text-[10px]"
                  >
                    {tm(syncMembresiaEstadoLocal(m.fecha_fin, m.estado))}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
