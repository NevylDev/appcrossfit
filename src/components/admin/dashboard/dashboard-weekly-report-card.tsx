"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createDownloadGuard } from "@/lib/reporte-semanal/download-guard";
import {
  isReportRangeSelectable,
  MAX_REPORT_RANGE_DAYS,
  validateReportDateRange,
} from "@/lib/reporte-semanal/period-range";
import { cn, formatCompactDate } from "@/lib/utils";

type Labels = {
  title: string;
  description: string;
  fromLabel: string;
  toLabel: string;
  download: string;
  downloading: string;
  error: string;
  emptyHint: string;
  periodInvalid: string;
  rangeTooLong: string;
  rangeInverted: string;
  rangeFuture: string;
  expand: string;
  collapse: string;
};

export function DashboardWeeklyReportCard({
  defaultFrom,
  defaultTo,
  maxDate,
  timeZone,
  locale = "es",
  labels,
}: {
  defaultFrom: string;
  defaultTo: string;
  maxDate: string;
  timeZone: string;
  locale?: string;
  labels: Labels;
}) {
  const guardRef = useRef(createDownloadGuard());
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validation = useMemo(
    () => validateReportDateRange(timeZone, from, to),
    [timeZone, from, to]
  );

  const canDownload = validation.ok && !loading;

  const validationMessage = useMemo(() => {
    if (validation.ok) return null;
    switch (validation.error) {
      case "too_long":
        return labels.rangeTooLong.replace(
          "{max}",
          String(MAX_REPORT_RANGE_DAYS)
        );
      case "inverted":
        return labels.rangeInverted;
      case "future":
        return labels.rangeFuture;
      default:
        return labels.periodInvalid;
    }
  }, [validation, labels]);

  async function handleDownload() {
    setTouched(true);
    if (!guardRef.current.tryStart()) return;
    if (!isReportRangeSelectable(timeZone, from, to)) {
      setError(validationMessage ?? labels.periodInvalid);
      guardRef.current.finish();
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({ from, to });
      const res = await fetch(
        `/api/admin/reporte-ejecutivo/excel?${params}`,
        { method: "GET", cache: "no-store" }
      );

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          code?: string;
        } | null;
        if (body?.error === "PERIOD_INVALID") {
          if (body.code === "too_long") {
            throw new Error(
              labels.rangeTooLong.replace(
                "{max}",
                String(MAX_REPORT_RANGE_DAYS)
              )
            );
          }
          if (body.code === "inverted") throw new Error(labels.rangeInverted);
          if (body.code === "future") throw new Error(labels.rangeFuture);
          throw new Error(labels.periodInvalid);
        }
        throw new Error(labels.error);
      }

      const contentType = res.headers.get("Content-Type") ?? "";
      if (
        !contentType.includes("spreadsheetml") &&
        !contentType.includes("octet-stream")
      ) {
        throw new Error(labels.error);
      }

      const blob = await res.blob();
      if (blob.size === 0) {
        throw new Error(labels.emptyHint);
      }

      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? "athron-reporte-ejecutivo.xlsx";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : labels.error);
    } finally {
      setLoading(false);
      guardRef.current.finish();
    }
  }

  const periodPill =
    from && to
      ? `${formatCompactDate(from, locale)} – ${formatCompactDate(to, locale)}`
      : null;

  const showValidation = (touched && validationMessage) || error;

  return (
    <section className="rounded-2xl border border-white/10 bg-card/50 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full min-h-14 items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.02] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/12 text-orange-400">
            <FileSpreadsheet className="h-4 w-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold tracking-tight truncate">
              {labels.title}
            </h2>
            {periodPill && (
              <p className="text-xs text-muted-foreground tabular-nums truncate mt-0.5">
                {periodPill}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold text-orange-400">
          <span>{open ? labels.collapse : labels.expand}</span>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-muted-foreground transition-transform duration-200",
              open && "rotate-180"
            )}
            aria-hidden
          />
        </div>
      </button>

      {open && (
        <div className="border-t border-white/5 px-4 py-4 space-y-4">
          <p className="text-xs text-muted-foreground leading-relaxed max-w-xl">
            {labels.description}
          </p>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3 flex-1 max-w-xl">
              <div className="space-y-1.5 min-w-0">
                <label
                  htmlFor="report-from"
                  className="text-[11px] font-semibold text-muted-foreground"
                >
                  {labels.fromLabel}
                </label>
                <input
                  id="report-from"
                  type="date"
                  lang={locale === "en" ? "en-US" : "es-MX"}
                  value={from}
                  max={maxDate}
                  onChange={(e) => {
                    setTouched(true);
                    setError(null);
                    setFrom(e.target.value);
                  }}
                  disabled={loading}
                  className="input-date-compact [color-scheme:dark] border-white/10 bg-black/25"
                />
              </div>

              <div className="space-y-1.5 min-w-0">
                <label
                  htmlFor="report-to"
                  className="text-[11px] font-semibold text-muted-foreground"
                >
                  {labels.toLabel}
                </label>
                <input
                  id="report-to"
                  type="date"
                  lang={locale === "en" ? "en-US" : "es-MX"}
                  value={to}
                  min={from || undefined}
                  max={maxDate}
                  onChange={(e) => {
                    setTouched(true);
                    setError(null);
                    setTo(e.target.value);
                  }}
                  disabled={loading}
                  className="input-date-compact [color-scheme:dark] border-white/10 bg-black/25"
                />
              </div>
            </div>

            <Button
              type="button"
              onClick={handleDownload}
              disabled={!canDownload}
              className="min-h-11 rounded-xl shrink-0 w-full lg:w-auto font-semibold"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {labels.downloading}
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-4 w-4" />
                  {labels.download}
                </>
              )}
            </Button>
          </div>

          {showValidation && (
            <p
              className="text-xs text-orange-300/95 rounded-xl bg-orange-500/10 border border-orange-500/20 px-3 py-2"
              role="alert"
            >
              {error ?? validationMessage}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
