"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { Pencil, Share2, Sparkles } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SocioPageHeader } from "@/components/socio/socio-page-header";
import { AthleteCard } from "@/components/legacy/cards/athlete-card";
import { buildAthleteCardData } from "@/lib/legacy/build-athlete-card";
import {
  exportCardToPng,
  legacyFilename,
  sharePng,
} from "@/lib/legacy/export-card";
import {
  preloadImage,
  waitForFontsReady,
  waitForPaintFrames,
  LEGACY_SHARE_WAIT_SECONDS,
} from "@/lib/legacy/preload-image";
import type { AthleticLevel, LegacyCardFormat } from "@/lib/legacy/types";
import { LEGACY_CARD_DIMENSIONS } from "@/lib/legacy/types";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import type {
  AtletaObjetivo,
  AtletaPerfilDeportivo,
  Profile,
} from "@/types/database";

const LEVELS: AthleticLevel[] = [
  "beginner",
  "intermediate",
  "advanced",
  "rx",
];

const DISCIPLINES = [
  "CrossFit",
  "Hyrox",
  "Weightlifting",
  "Gymnastics",
  "Functional Fitness",
  "Endurance",
] as const;

type DisciplineKey = (typeof DISCIPLINES)[number];

function isKnownDiscipline(value: string): value is DisciplineKey {
  return (DISCIPLINES as readonly string[]).includes(value);
}

function initials(nombre: string) {
  return nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function previewScaleForWidth(
  format: LegacyCardFormat,
  containerWidth: number
): number {
  const safeW = Math.max(220, Math.min(containerWidth, 380));
  const { width, height } = LEGACY_CARD_DIMENSIONS[format];
  const maxPreviewHeight = format === "story" ? 560 : 460;
  return Math.min(safeW / width, maxPreviewHeight / height, 0.36);
}

function sanitizeYears(value: number | null | undefined): string {
  if (value == null || value < 0) return "";
  return String(value);
}

function parseOptionalInt(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function parseOptionalFloat(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = parseFloat(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function LegacyClient({
  profile,
  perfilDeportivo,
  activeGoal,
  boxName,
  boxLogoUrl,
}: {
  profile: Profile;
  perfilDeportivo: AtletaPerfilDeportivo | null;
  activeGoal: AtletaObjetivo | null;
  boxName: string;
  boxLogoUrl: string | null;
}) {
  const t = useTranslations("legacy");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const supabase = createClient();
  const storyExportRef = useRef<HTMLDivElement>(null);
  const postExportRef = useRef<HTMLDivElement>(null);
  const squareExportRef = useRef<HTMLDivElement>(null);
  const exportRefs = {
    story: storyExportRef,
    post: postExportRef,
    square: squareExportRef,
  };

  const [format, setFormat] = useState<LegacyCardFormat>("story");
  const [loading, setLoading] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const [shareReady, setShareReady] = useState(false);
  const [waitSeconds, setWaitSeconds] = useState(LEGACY_SHARE_WAIT_SECONDS);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resolvedPhotoUrl, setResolvedPhotoUrl] = useState<string | null>(
    profile.foto_url
  );
  const [resolvedLogoUrl, setResolvedLogoUrl] = useState<string | null>(
    boxLogoUrl
  );

  useEffect(() => {
    let cancelled = false;

    async function prepareAssets() {
      setAssetsReady(false);
      setShareReady(false);
      setWaitSeconds(LEGACY_SHARE_WAIT_SECONDS);
      setError(null);

      try {
        await waitForFontsReady();
      } catch {
        /* fonts timeout — continue with system fonts */
      }

      const photoSrc = profile.foto_url?.trim() ?? null;
      if (photoSrc) {
        const photoResult = await preloadImage(photoSrc);
        if (cancelled) return;
        if (!photoResult.ok) {
          setError(t("errors.photoExportFailed"));
          return;
        }
        setResolvedPhotoUrl(photoResult.url);
      } else {
        setResolvedPhotoUrl(null);
      }

      const logoSrc = boxLogoUrl?.trim() ?? null;
      if (logoSrc) {
        const logoResult = await preloadImage(logoSrc);
        if (cancelled) return;
        if (logoResult.ok) {
          setResolvedLogoUrl(logoResult.url);
        }
      }

      await waitForPaintFrames(2);
      if (!cancelled) {
        setAssetsReady(true);
      }
    }

    void prepareAssets();
    return () => {
      cancelled = true;
    };
  }, [profile.foto_url, boxLogoUrl, t]);

  useEffect(() => {
    if (!assetsReady) {
      setShareReady(false);
      setWaitSeconds(LEGACY_SHARE_WAIT_SECONDS);
      return;
    }

    setShareReady(false);
    setWaitSeconds(LEGACY_SHARE_WAIT_SECONDS);

    const interval = window.setInterval(() => {
      setWaitSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setShareReady(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [assetsReady]);

  const [form, setForm] = useState({
    fecha_nacimiento: perfilDeportivo?.fecha_nacimiento ?? "",
    disciplina: perfilDeportivo?.disciplina ?? perfilDeportivo?.modalidad_favorita ?? "",
    nivel_deportivo: (perfilDeportivo?.nivel_deportivo ?? "") as AthleticLevel | "",
    frase_legacy: perfilDeportivo?.frase_legacy ?? "",
    peso_corporal_kg: perfilDeportivo?.peso_corporal_kg?.toString() ?? "",
    estatura_cm: perfilDeportivo?.estatura_cm?.toString() ?? "",
    anos_entrenando: sanitizeYears(perfilDeportivo?.anos_entrenando),
  });

  const previewPerfil = useMemo((): AtletaPerfilDeportivo => {
    const rawDiscipline = form.disciplina.trim();
    const displayDiscipline = rawDiscipline
      ? isKnownDiscipline(rawDiscipline)
        ? t(`disciplines.${rawDiscipline}`)
        : rawDiscipline
      : null;

    return {
      usuario_id: profile.id,
      peso_corporal_kg: form.peso_corporal_kg
        ? parseFloat(form.peso_corporal_kg)
        : null,
      estatura_cm: form.estatura_cm ? parseInt(form.estatura_cm, 10) : null,
      anos_entrenando: (() => {
        const years = parseOptionalInt(form.anos_entrenando);
        return years !== null && years >= 0 ? years : null;
      })(),
      modalidad_favorita: null,
      notas: perfilDeportivo?.notas ?? null,
      updated_at: perfilDeportivo?.updated_at ?? new Date().toISOString(),
      fecha_nacimiento: form.fecha_nacimiento || null,
      disciplina: displayDiscipline,
      nivel_deportivo: form.nivel_deportivo || null,
      frase_legacy: form.frase_legacy.trim() || null,
    };
  }, [form, profile.id, perfilDeportivo, t]);

  const cardData = useMemo(
    () =>
      buildAthleteCardData({
        profile: {
          ...profile,
          foto_url: resolvedPhotoUrl ?? profile.foto_url,
        },
        perfil: previewPerfil,
        activeGoal,
        boxName,
        boxLogoUrl: resolvedLogoUrl ?? boxLogoUrl,
        defaultTagline: t("defaultTagline"),
      }),
    [
      profile,
      resolvedPhotoUrl,
      previewPerfil,
      activeGoal,
      boxName,
      resolvedLogoUrl,
      boxLogoUrl,
      t,
    ]
  );

  const cardLabels = useMemo(
    () => ({
      legacy: t("card.badge"),
      athleteCard: t("card.athleteCard"),
      byAthron: t("card.byAthron"),
      poweredBy: t("card.poweredBy"),
      levelLabel: t("card.level"),
      level: {
        beginner: t("levels.beginner"),
        intermediate: t("levels.intermediate"),
        advanced: t("levels.advanced"),
        rx: t("levels.rx"),
      },
      years: t("card.years"),
      yearsUnit: t("card.yearsUnit"),
      age: t("card.age"),
      ageUnit: t("card.ageUnit"),
      height: t("card.height"),
      heightUnit: t("card.heightUnit"),
      weight: t("card.weight"),
      weightUnit: t("card.weightUnit"),
      goal: t("card.goal"),
    }),
    [t]
  );

  const save = async () => {
    setLoading(true);
    setError(null);
    setMessage(null);

    const years = parseOptionalInt(form.anos_entrenando);
    const height = parseOptionalInt(form.estatura_cm);
    const weight = parseOptionalFloat(form.peso_corporal_kg);

    if (years !== null && years < 0) {
      setError(t("errors.yearsInvalid"));
      setLoading(false);
      return;
    }
    if (height !== null && height <= 0) {
      setError(t("errors.heightInvalid"));
      setLoading(false);
      return;
    }
    if (weight !== null && weight <= 0) {
      setError(t("errors.weightInvalid"));
      setLoading(false);
      return;
    }

    const { error: upsertError } = await supabase
      .from("atleta_perfil_deportivo")
      .upsert(
        {
          usuario_id: profile.id,
          peso_corporal_kg: weight,
          estatura_cm: height,
          anos_entrenando: years !== null && years >= 0 ? years : null,
          notas: perfilDeportivo?.notas ?? null,
          fecha_nacimiento: form.fecha_nacimiento || null,
          disciplina: form.disciplina.trim() || null,
          nivel_deportivo: form.nivel_deportivo || null,
          frase_legacy: form.frase_legacy.trim() || null,
        },
        { onConflict: "usuario_id" }
      );

    setLoading(false);
    if (upsertError) {
      setError(
        upsertError.message.includes("anos_entrenando_check")
          ? t("errors.yearsInvalid")
          : upsertError.message
      );
      return;
    }
    setMessage(t("saved"));
    router.refresh();
  };

  const runExport = useCallback(
    async (targetFormat: LegacyCardFormat) => {
      if (!shareReady) return;

      setLoading(true);
      setError(null);
      setMessage(null);

      flushSync(() => {
        setCapturing(true);
      });

      try {
        await waitForFontsReady();
        await waitForPaintFrames(2);

        const node =
          targetFormat === "story"
            ? storyExportRef.current
            : targetFormat === "post"
              ? postExportRef.current
              : squareExportRef.current;
        if (!node) {
          setError(t("errors.photoExportFailed"));
          return;
        }

        const dataUrl = await exportCardToPng(node, targetFormat);
        const filename = legacyFilename(profile.nombre_completo, targetFormat);
        const result = await sharePng(
          dataUrl,
          filename,
          `${profile.nombre_completo} — ATHRON`
        );
        setMessage(
          result === "shared" ? t("shareSuccess") : t("downloadSuccess")
        );
      } catch (e) {
        const code = e instanceof Error ? e.message : "";
        setError(
          code === "PHOTO_CORS" || code === "PHOTO_NOT_READY" || code === "EMPTY_EXPORT" || code === "EMPTY_BLOB"
            ? t("errors.photoExportFailed")
            : e instanceof Error
              ? e.message
              : tc("error")
        );
      } finally {
        setCapturing(false);
        setLoading(false);
      }
    },
    [shareReady, profile.nombre_completo, t, tc]
  );

  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.28);

  useEffect(() => {
    const updateScale = () => {
      const measured =
        previewContainerRef.current?.clientWidth ??
        (typeof window !== "undefined" ? window.innerWidth - 56 : 320);
      setScale(previewScaleForWidth(format, measured - 24));
    };

    updateScale();

    const el = previewContainerRef.current;
    if (el && typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateScale);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, [format]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-4 md:pb-10">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-orange-400">
          <Sparkles className="h-3 w-3 shrink-0" aria-hidden />
          Athlete Card · ATHRON
        </span>
        <SocioPageHeader title={t("title")} subtitle={t("subtitle")} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <section className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-white/10 bg-card/50 p-4 sm:p-5 md:p-6">
          <div>
            <h2 className="text-sm font-bold">{t("editor.title")}</h2>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              {t("editor.hint")}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar className="h-11 w-11 shrink-0 ring-1 ring-white/15">
                {profile.foto_url ? (
                  <AvatarImage src={profile.foto_url} alt="" />
                ) : null}
                <AvatarFallback className="text-xs font-bold bg-white/5">
                  {initials(profile.nombre_completo)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">
                  {profile.nombre_completo}
                </p>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="truncate">{boxName}</span>
                  {!profile.foto_url && (
                    <span className="shrink-0 rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-semibold text-orange-300">
                      {t("editor.noPhotoBadge")}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <Link
              href="/perfil"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-orange-500/30 bg-orange-500/10 px-3 text-xs font-semibold text-orange-300 hover:bg-orange-500/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>{t("editor.photoLink")}</span>
            </Link>
          </div>

          <div className="min-w-0 space-y-3.5">
            <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3">
              <div className="min-w-0">
                <Label className="text-xs font-semibold text-foreground/90">
                  {t("fields.discipline")}
                </Label>
                <Select
                  value={form.disciplina || "__none__"}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      disciplina: v === "__none__" ? "" : v,
                    })
                  }
                >
                  <SelectTrigger className="mt-1.5 h-11 rounded-xl">
                    <SelectValue placeholder={t("fields.disciplinePlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">—</SelectItem>
                    {DISCIPLINES.map((d) => (
                      <SelectItem key={d} value={d}>
                        {t(`disciplines.${d}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-0">
                <Label className="text-xs font-semibold text-foreground/90">
                  {t("fields.level")}
                </Label>
                <Select
                  value={form.nivel_deportivo || "__none__"}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      nivel_deportivo:
                        v === "__none__" ? "" : (v as AthleticLevel),
                    })
                  }
                >
                  <SelectTrigger className="mt-1.5 h-11 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">—</SelectItem>
                    {LEVELS.map((l) => (
                      <SelectItem key={l} value={l}>
                        {t(`levels.${l}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3">
              <div className="min-w-0">
                <Label className="text-xs font-semibold text-foreground/90">
                  {t("fields.height")}
                </Label>
                <Input
                  type="number"
                  inputMode="numeric"
                  className="mt-1.5 h-11 rounded-xl"
                  value={form.estatura_cm}
                  onChange={(e) =>
                    setForm({ ...form, estatura_cm: e.target.value })
                  }
                  placeholder="175"
                />
              </div>
              <div className="min-w-0">
                <Label className="text-xs font-semibold text-foreground/90">
                  {t("fields.weight")}
                </Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  className="mt-1.5 h-11 rounded-xl"
                  value={form.peso_corporal_kg}
                  onChange={(e) =>
                    setForm({ ...form, peso_corporal_kg: e.target.value })
                  }
                  placeholder="78"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3">
              <div className="min-w-0">
                <Label className="text-xs font-semibold text-foreground/90">
                  {t("fields.birthDate")}
                </Label>
                <Input
                  type="date"
                  lang={locale === "es" ? "es-MX" : "en-US"}
                  className="input-date-compact [color-scheme:dark] mt-1.5"
                  value={form.fecha_nacimiento}
                  onChange={(e) =>
                    setForm({ ...form, fecha_nacimiento: e.target.value })
                  }
                />
              </div>
              <div className="min-w-0">
                <Label className="text-xs font-semibold text-foreground/90">
                  {t("fields.years")}
                </Label>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  className="mt-1.5 h-11 rounded-xl"
                  value={form.anos_entrenando}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "" || /^\d+$/.test(value)) {
                      setForm({ ...form, anos_entrenando: value });
                    }
                  }}
                  placeholder="3"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold text-foreground/90">
                  {t("fields.tagline")}
                </Label>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {form.frase_legacy.length}/120
                </span>
              </div>
              <Textarea
                className="mt-1.5 rounded-xl"
                value={form.frase_legacy}
                onChange={(e) =>
                  setForm({ ...form, frase_legacy: e.target.value })
                }
                placeholder={t("defaultTagline")}
                rows={2}
                maxLength={120}
              />
            </div>
          </div>

          <Button
            className="w-full h-12 rounded-xl font-semibold"
            onClick={() => void save()}
            disabled={loading}
          >
            {loading ? tc("loading") : t("editor.save")}
          </Button>
          {message && (
            <p className="text-sm text-green-400 text-center">{message}</p>
          )}
          {error && (
            <p className="text-sm text-red-400 text-center">{error}</p>
          )}
        </section>

        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold">{t("preview.title")}</h2>
              <p className="text-[11px] font-medium text-muted-foreground tabular-nums mt-0.5">
                {t(`preview.dimensions.${format}`)}
              </p>
            </div>
            <div
              role="group"
              aria-label={t("preview.title")}
              className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1"
            >
              {(["story", "post", "square"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={format === f}
                  onClick={() => setFormat(f)}
                  className={cn(
                    "min-h-9 rounded-lg px-3 text-[11px] font-bold uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    format === f
                      ? "brand-gradient text-white shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {f === "story" ? "Story" : f === "post" ? "Post" : "1:1"}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={previewContainerRef}
            className="flex justify-center overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/60 p-3 shadow-inner"
          >
            <div className="overflow-hidden rounded-xl ring-1 ring-white/15 shadow-2xl shadow-black/60">
              <AthleteCard
                data={cardData}
                format={format}
                previewScale={scale}
                labels={cardLabels}
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {!shareReady && (
              <p className="text-xs text-center text-muted-foreground px-2">
                {assetsReady
                  ? t("waitBeforeShare", { seconds: waitSeconds })
                  : t("preparingCard")}
              </p>
            )}
            <Button
              variant="default"
              className="w-full h-12 rounded-xl text-base font-semibold"
              disabled={loading || !shareReady}
              onClick={() => void runExport(format)}
            >
              <Share2 className="h-4 w-4 mr-2 shrink-0" />
              {!shareReady
                ? assetsReady
                  ? t("waitCountdown", { seconds: waitSeconds })
                  : tc("loading")
                : t("actions.share")}
            </Button>
          </div>
        </section>
      </div>

      {/* Export target — visible briefly on mobile so Safari paints the photo */}
      {capturing && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95">
          <p className="absolute top-8 text-sm text-white/70">{tc("loading")}</p>
        </div>
      )}
      <div
        className={cn(
          capturing
            ? "fixed left-1/2 top-1/2 z-[101] -translate-x-1/2 -translate-y-1/2"
            : "pointer-events-none fixed left-[-10000px] top-0 z-[-1] opacity-0"
        )}
        aria-hidden={!capturing}
      >
        {(["story", "post", "square"] as const).map((f) => (
          <div
            key={f}
            className={cn(capturing && format !== f && "hidden")}
          >
            <AthleteCard
              ref={exportRefs[f]}
              data={cardData}
              format={f}
              labels={cardLabels}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
