"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CreditCard, Plus, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import { useRouter } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type { Plan } from "@/types/database";

const emptyPlanForm = {
  nombre: "",
  tipo: "mensual_fijo" as Plan["tipo"],
  duracion_dias: 30,
  precio: "",
};

export function PlanesAdmin({
  planes,
}: {
  planes: Plan[];
  boxId: string;
}) {
  const t = useTranslations("plans");
  const tt = useTranslations("plans.types");
  const tc = useTranslations("common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(emptyPlanForm);

  const activeCount = planes.filter((p) => p.activo).length;

  const createPlan = async () => {
    if (!form.nombre.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/admin/planes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: form.nombre.trim(),
          tipo: form.tipo,
          duracion_dias: Number.isFinite(form.duracion_dias) && form.duracion_dias > 0 ? form.duracion_dias : 30,
          precio: form.precio ? parseFloat(form.precio) : null,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error ?? tc("error"));
        return;
      }

      setForm(emptyPlanForm);
      setOpen(false);
      router.refresh();
    } catch {
      setError(tc("error"));
    } finally {
      setLoading(false);
    }
  };

  const toggleActive = async (plan: Plan) => {
    setTogglingId(plan.id);
    setError(null);

    try {
      const res = await fetch("/api/admin/planes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: plan.id, activo: !plan.activo }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error ?? tc("error"));
        return;
      }

      router.refresh();
    } catch {
      setError(tc("error"));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="hidden md:flex items-center gap-3">
            <h1 className="text-2xl md:text-3xl font-black brand-text">
              {t("title")}
            </h1>
            {planes.length > 0 && (
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                {t("activeCount", { active: activeCount, total: planes.length })}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground md:mt-1">
            {t("subtitle")}
          </p>
        </div>

        <Dialog
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) setError(null);
          }}
        >
          <DialogTrigger asChild>
            <Button className="min-h-11 rounded-xl font-semibold gap-1.5 w-full sm:w-auto shrink-0">
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              {t("createPlan")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("createPlan")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <Label>{t("name")}</Label>
                <Input
                  className="min-h-11 rounded-xl"
                  value={form.nombre}
                  onChange={(e) =>
                    setForm({ ...form, nombre: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("type")}</Label>
                <Select
                  value={form.tipo}
                  onValueChange={(v) =>
                    setForm({ ...form, tipo: v as Plan["tipo"] })
                  }
                >
                  <SelectTrigger className="min-h-11 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mensual_fijo">
                      {tt("mensual_fijo")}
                    </SelectItem>
                    <SelectItem value="convenio_externo">
                      {tt("convenio_externo")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{t("duration")}</Label>
                  <Input
                    type="number"
                    min={1}
                    className="min-h-11 rounded-xl tabular-nums"
                    value={form.duracion_dias}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        duracion_dias: parseInt(e.target.value, 10) || 0,
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("price")}</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    className="min-h-11 rounded-xl tabular-nums"
                    value={form.precio}
                    onChange={(e) =>
                      setForm({ ...form, precio: e.target.value })
                    }
                  />
                </div>
              </div>
              {error && (
                <p className="text-sm text-red-400 rounded-xl bg-red-500/10 border border-red-500/20 px-3 py-2">
                  {error}
                </p>
              )}
              <Button
                onClick={() => void createPlan()}
                className="w-full min-h-11 rounded-xl font-semibold"
                disabled={loading || !form.nombre.trim()}
              >
                {loading ? tc("loading") : t("createAction")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {error && !open && (
        <p className="text-sm text-red-400 rounded-xl bg-red-500/10 border border-red-500/20 px-3.5 py-2.5">
          {error}
        </p>
      )}

      {planes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-4 py-12 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]">
            <CreditCard className="h-6 w-6 text-muted-foreground/75" aria-hidden />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold">{t("emptyTitle")}</p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
              {t("emptyDesc")}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            className="min-h-11 rounded-xl font-semibold gap-1.5"
            onClick={() => setOpen(true)}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden />
            {t("createPlan")}
          </Button>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {planes.map((p) => {
            const busy = togglingId === p.id;
            return (
              <article
                key={p.id}
                className={cn(
                  "rounded-2xl border bg-card/50 p-5 flex flex-col justify-between gap-4 transition-colors",
                  p.activo
                    ? "border-white/10 hover:border-orange-500/25"
                    : "border-white/5 opacity-75"
                )}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-base leading-snug truncate">
                      {p.nombre}
                    </h3>
                    <Badge
                      variant={p.activo ? "success" : "secondary"}
                      className="shrink-0"
                    >
                      {p.activo ? t("active") : t("inactive")}
                    </Badge>
                  </div>

                  <p className="text-2xl font-black tabular-nums tracking-tight">
                    {p.precio != null ? (
                      `$${p.precio.toLocaleString()}`
                    ) : (
                      <span className="text-sm font-medium text-muted-foreground">
                        {t("noPrice")}
                      </span>
                    )}
                  </p>

                  <p className="text-xs text-muted-foreground">
                    {tt(p.tipo)} · {t("daysUnit", { days: p.duracion_dias })}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full min-h-11 rounded-xl border-white/10 bg-white/[0.03] hover:bg-white/[0.06] gap-1.5 font-medium"
                  onClick={() => void toggleActive(p)}
                  disabled={busy}
                >
                  <Power className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {busy
                    ? tc("loading")
                    : p.activo
                      ? t("deactivate")
                      : t("activate")}
                </Button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
