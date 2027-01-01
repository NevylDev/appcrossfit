"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { KeyRound, Mail, Pencil, Phone, Search, UserCog, UserPlus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { CoachWithEmail } from "@/lib/queries/coaches";
import { useRouter } from "@/i18n/routing";
import { DeleteSocioDialog } from "@/components/admin/delete-socio-dialog";

function coachInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

interface Credentials {
  email: string;
  password: string;
  nombre: string;
}

export function CoachesAdmin({
  coaches,
}: {
  coaches: CoachWithEmail[];
  locale?: string;
}) {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const ta = useTranslations("auth");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [credsOpen, setCredsOpen] = useState(false);
  const [createdCredsOpen, setCreatedCredsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<CoachWithEmail | null>(null);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [createForm, setCreateForm] = useState({
    email: "",
    password: "",
    nombre: "",
    telefono: "",
  });
  const [editForm, setEditForm] = useState({
    nombre_completo: "",
    email: "",
    telefono: "",
  });
  const [newPassword, setNewPassword] = useState("");
  const router = useRouter();

  const filtered = coaches.filter(
    (c) =>
      c.nombre_completo.toLowerCase().includes(search.toLowerCase()) ||
      c.telefono?.includes(search) ||
      c.email?.toLowerCase().includes(search.toLowerCase())
  );

  const openEdit = (coach: CoachWithEmail) => {
    setSelected(coach);
    setEditForm({
      nombre_completo: coach.nombre_completo,
      email: coach.email ?? "",
      telefono: coach.telefono ?? "",
    });
    setError(null);
    setEditOpen(true);
  };

  const openCredentials = (coach: CoachWithEmail) => {
    setSelected(coach);
    setNewPassword("");
    setCredentials(null);
    setError(null);
    setCredsOpen(true);
  };

  const createCoach = async () => {
    setCreating(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/crear-usuario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...createForm, rol: "coach" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? tc("error"));
        return;
      }
      setCredentials({
        email: createForm.email,
        password: createForm.password,
        nombre: createForm.nombre,
      });
      setCreateForm({ email: "", password: "", nombre: "", telefono: "" });
      setCreateOpen(false);
      setCreatedCredsOpen(true);
      router.refresh();
    } catch {
      setError(tc("error"));
    } finally {
      setCreating(false);
    }
  };

  const saveCoach = async () => {
    if (!selected) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/coach", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: selected.user_id,
          ...editForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? tc("error"));
        return;
      }
      setEditOpen(false);
      router.refresh();
    } catch {
      setError(tc("error"));
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (!selected || !newPassword) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/coach/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: selected.user_id,
          password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? tc("error"));
        return;
      }
      setCredentials({
        email: data.email ?? selected.email ?? "",
        password: data.password,
        nombre: selected.nombre_completo,
      });
    } catch {
      setError(tc("error"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 w-full sm:max-w-md">
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              placeholder={t("coachesSearchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-11 rounded-xl pl-9 text-base sm:text-sm"
              aria-label={t("coachesSearchPlaceholder")}
            />
          </div>
          <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-muted-foreground tabular-nums">
            {t("coachesCount", { count: filtered.length })}
          </span>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button className="min-h-11 rounded-xl font-semibold gap-1.5 w-full sm:w-auto">
              <UserPlus className="h-4 w-4 shrink-0" aria-hidden />
              {t("createCoach")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("createCoach")}</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">{t("createCoachDesc")}</p>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label>{ta("fullName")}</Label>
                <Input
                  className="min-h-11 rounded-xl"
                  value={createForm.nombre}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, nombre: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>{ta("email")}</Label>
                <Input
                  type="email"
                  className="min-h-11 rounded-xl"
                  value={createForm.email}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, email: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>{ta("password")}</Label>
                <PasswordInput
                  className="min-h-11 rounded-xl"
                  value={createForm.password}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, password: e.target.value })
                  }
                  minLength={6}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{ta("phone")}</Label>
                <Input
                  type="tel"
                  className="min-h-11 rounded-xl"
                  value={createForm.telefono}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, telefono: e.target.value })
                  }
                />
              </div>
              {error && createOpen && (
                <p className="text-sm text-red-400">{error}</p>
              )}
              <Button
                onClick={createCoach}
                disabled={
                  creating ||
                  !createForm.nombre ||
                  !createForm.email ||
                  !createForm.password
                }
                className="w-full min-h-11 rounded-xl font-semibold"
              >
                {creating ? tc("loading") : t("createCoach")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-4 py-12 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
            <UserCog className="h-6 w-6 text-muted-foreground/75" aria-hidden />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold">
              {search ? tc("noData") : t("coachesEmptyTitle")}
            </p>
            {!search && (
              <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
                {t("coachesEmptyDesc")}
              </p>
            )}
          </div>
          {search ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 rounded-xl"
              onClick={() => setSearch("")}
            >
              {t("athletesInbox.clearFilters")}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="min-h-11 rounded-xl font-semibold gap-1.5"
              onClick={() => setCreateOpen(true)}
            >
              <UserPlus className="h-4 w-4 shrink-0" aria-hidden />
              {t("createCoach")}
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((c) => (
              <article
                key={c.id}
                className="rounded-2xl border border-white/10 bg-card/50 p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <Avatar className="h-11 w-11 shrink-0 ring-1 ring-white/10">
                    {c.foto_url ? (
                      <AvatarImage src={c.foto_url} alt="" />
                    ) : null}
                    <AvatarFallback className="text-xs font-bold">
                      {coachInitials(c.nombre_completo)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-bold text-base truncate">
                      {c.nombre_completo}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground truncate">
                      <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{c.email ?? "—"}</span>
                    </p>
                    {c.telefono && (
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground truncate">
                        <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span className="truncate tabular-nums">{c.telefono}</span>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 min-h-11 rounded-xl gap-1.5 text-xs font-semibold"
                    onClick={() => openEdit(c)}
                  >
                    <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {tc("edit")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 min-h-11 rounded-xl gap-1.5 text-xs font-semibold"
                    onClick={() => openCredentials(c)}
                  >
                    <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("viewCredentials")}
                  </Button>
                  <DeleteSocioDialog
                    userId={c.user_id}
                    nombre={c.nombre_completo}
                    targetRol="coach"
                  />
                </div>
              </article>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block rounded-2xl border border-white/10 bg-card/40 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-white/[0.03]">
                <tr>
                  <th className="text-left p-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                    {ta("fullName")}
                  </th>
                  <th className="text-left p-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                    {ta("email")}
                  </th>
                  <th className="text-left p-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                    {ta("phone")}
                  </th>
                  <th className="text-right p-4 text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                    {tc("actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    className="border-t border-white/5 hover:bg-white/[0.025] transition-colors"
                  >
                    <td className="p-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar className="h-9 w-9 shrink-0 ring-1 ring-white/10">
                          {c.foto_url ? (
                            <AvatarImage src={c.foto_url} alt="" />
                          ) : null}
                          <AvatarFallback className="text-xs font-semibold">
                            {coachInitials(c.nombre_completo)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-semibold truncate">
                          {c.nombre_completo}
                        </span>
                      </div>
                    </td>
                    <td className="p-4 text-muted-foreground">{c.email ?? "—"}</td>
                    <td className="p-4 text-muted-foreground tabular-nums">
                      {c.telefono ?? "—"}
                    </td>
                    <td className="p-4">
                      <div className="flex justify-end items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-9 rounded-xl gap-1.5"
                          onClick={() => openEdit(c)}
                          title={tc("edit")}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                          {tc("edit")}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-9 rounded-xl gap-1.5"
                          onClick={() => openCredentials(c)}
                          title={t("viewCredentials")}
                        >
                          <KeyRound className="h-3.5 w-3.5" aria-hidden />
                          {t("viewCredentials")}
                        </Button>
                        <DeleteSocioDialog
                          userId={c.user_id}
                          nombre={c.nombre_completo}
                          targetRol="coach"
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Editar coach */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("editCoach")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{ta("fullName")}</Label>
              <Input
                value={editForm.nombre_completo}
                onChange={(e) =>
                  setEditForm({ ...editForm, nombre_completo: e.target.value })
                }
              />
            </div>
            <div>
              <Label>{ta("email")}</Label>
              <Input
                type="email"
                value={editForm.email}
                onChange={(e) =>
                  setEditForm({ ...editForm, email: e.target.value })
                }
              />
            </div>
            <div>
              <Label>{ta("phone")}</Label>
              <Input
                value={editForm.telefono}
                onChange={(e) =>
                  setEditForm({ ...editForm, telefono: e.target.value })
                }
              />
            </div>
            {error && editOpen && (
              <p className="text-sm text-red-400">{error}</p>
            )}
            <Button onClick={saveCoach} disabled={loading} className="w-full">
              {loading ? tc("loading") : tc("save")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Credenciales existentes */}
      <Dialog open={credsOpen} onOpenChange={setCredsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("viewCredentials")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t("passwordNotStored")}</p>
          <div className="space-y-3 rounded-lg bg-secondary/30 p-4">
            <div>
              <p className="text-xs text-muted-foreground">{ta("email")}</p>
              <p className="font-medium">{selected?.email ?? "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("loginUser")}</p>
              <p className="font-medium">{selected?.email ?? "—"}</p>
            </div>
          </div>
          {credentials && (
            <div className="space-y-2 rounded-lg border border-green-500/30 bg-green-500/10 p-4">
              <p className="text-sm font-semibold text-green-400">
                {t("newPasswordSet")}
              </p>
              <p className="text-sm">
                {ta("password")}:{" "}
                <span className="font-mono font-bold">{credentials.password}</span>
              </p>
            </div>
          )}
          <div className="space-y-2">
            <Label>{t("resetPassword")}</Label>
            <PasswordInput
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              placeholder={t("newPasswordPlaceholder")}
            />
          </div>
          {error && credsOpen && (
            <p className="text-sm text-red-400">{error}</p>
          )}
          <Button
            onClick={resetPassword}
            disabled={loading || newPassword.length < 6}
            className="w-full"
          >
            {loading ? tc("loading") : t("resetPassword")}
          </Button>
        </DialogContent>
      </Dialog>

      {/* Credenciales al crear */}
      <Dialog open={createdCredsOpen} onOpenChange={setCreatedCredsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("coachCreated")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t("saveCredentials")}</p>
          {credentials && (
            <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/10 p-4">
              <div>
                <p className="text-xs text-muted-foreground">{ta("fullName")}</p>
                <p className="font-medium">{credentials.nombre}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t("loginUser")}</p>
                <p className="font-mono font-medium">{credentials.email}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{ta("password")}</p>
                <p className="font-mono font-bold">{credentials.password}</p>
              </div>
            </div>
          )}
          <Button onClick={() => setCreatedCredsOpen(false)} className="w-full">
            {tc("confirm")}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
