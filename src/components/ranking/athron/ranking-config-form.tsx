"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { RankingConfig } from "@/types/database";

export function RankingConfigForm({
  initial,
}: {
  initial: RankingConfig;
}) {
  const t = useTranslations("rankingAthron");
  const tc = useTranslations("common");
  const [config, setConfig] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setLoading(true);
    setError(null);
    setSaved(false);
    const res = await fetch("/api/admin/ranking-config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    });
    setLoading(false);
    if (!res.ok) {
      const body = (await res.json()) as { error?: string };
      setError(body.error ?? tc("error"));
      return;
    }
    setSaved(true);
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-card/50 p-4 sm:p-6 space-y-5 max-w-2xl">
      <div className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-black/20 p-4">
        <div className="min-w-0">
          <p className="font-semibold text-sm">{t("configEnabled")}</p>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
            {t("configEnabledHint")}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.enabled}
          aria-label={t("configEnabled")}
          onClick={() => setConfig({ ...config, enabled: !config.enabled })}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            config.enabled
              ? "border-orange-500/50 bg-orange-500"
              : "border-white/15 bg-white/10"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
              config.enabled ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-foreground/90">
            {t("configAttendance")}
          </Label>
          <Input
            type="number"
            className="min-h-11 rounded-xl tabular-nums"
            value={config.attendance_points}
            onChange={(e) =>
              setConfig({
                ...config,
                attendance_points: parseInt(e.target.value, 10) || 0,
              })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-foreground/90">
            {t("configMinAttendances")}
          </Label>
          <Input
            type="number"
            className="min-h-11 rounded-xl tabular-nums"
            value={config.min_attendances_to_rank}
            onChange={(e) =>
              setConfig({
                ...config,
                min_attendances_to_rank: parseInt(e.target.value, 10) || 0,
              })
            }
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs font-semibold text-foreground/90">
          {t("configTagline")}
        </Label>
        <Input
          className="min-h-11 rounded-xl"
          value={config.tagline}
          onChange={(e) => setConfig({ ...config, tagline: e.target.value })}
        />
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-foreground/90">
            {t("configPositionFloor")}
          </Label>
          <Input
            type="number"
            className="min-h-11 rounded-xl tabular-nums"
            value={config.position_points_floor}
            onChange={(e) =>
              setConfig({
                ...config,
                position_points_floor: parseInt(e.target.value, 10) || 0,
              })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-semibold text-foreground/90">
            {t("configRxBonus")}
          </Label>
          <Input
            type="number"
            className="min-h-11 rounded-xl tabular-nums"
            value={config.rx_bonus_points}
            onChange={(e) =>
              setConfig({
                ...config,
                rx_bonus_points: parseInt(e.target.value, 10) || 0,
              })
            }
          />
        </div>
      </div>

      <div className="grid gap-3.5 grid-cols-1 sm:grid-cols-3">
        {(["small", "medium", "large"] as const).map((tier) => (
          <div key={tier} className="space-y-1.5">
            <Label className="text-xs font-semibold text-foreground/90">
              {t(`configEvolution_${tier}`)}
            </Label>
            <Input
              type="number"
              className="min-h-11 rounded-xl tabular-nums"
              value={config.evolution_bonuses[tier]}
              onChange={(e) =>
                setConfig({
                  ...config,
                  evolution_bonuses: {
                    ...config.evolution_bonuses,
                    [tier]: parseInt(e.target.value, 10) || 0,
                  },
                })
              }
            />
          </div>
        ))}
      </div>

      <Button
        onClick={() => void save()}
        disabled={loading}
        className="w-full min-h-12 rounded-xl font-semibold"
      >
        {loading ? tc("loading") : t("configSave")}
      </Button>

      {error && (
        <p className="text-sm text-red-400 text-center rounded-xl bg-red-500/10 border border-red-500/20 px-3 py-2">
          {error}
        </p>
      )}
      {saved && (
        <p className="text-sm text-emerald-400 text-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2">
          {t("configSaved")}
        </p>
      )}
    </div>
  );
}
