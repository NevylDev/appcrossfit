"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import {
  dismissInstallPrompt,
  isAndroidDevice,
  isBeforeInstallPromptEvent,
  isDismissedInstallPrompt,
  isIosSafari,
  isStandaloneMode,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa/detect";

export function InstallAppPrompt({
  placement = "socio",
}: {
  /** socio: discreet slim banner only on Mis reservas; auth: login/register without bottom nav */
  placement?: "socio" | "auth";
}) {
  const t = useTranslations("pwa");
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<"android" | "ios" | null>(null);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    if (isStandaloneMode() || isDismissedInstallPrompt()) return;

    const ios = isIosSafari();
    const android = isAndroidDevice();

    if (ios) {
      setMode("ios");
      setVisible(true);
      return;
    }

    if (!android) return;

    const onBeforeInstall = (event: Event) => {
      if (!isBeforeInstallPromptEvent(event)) return;
      event.preventDefault();
      setDeferredPrompt(event);
      setMode("android");
      setVisible(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  const handleDismiss = useCallback(() => {
    dismissInstallPrompt();
    setVisible(false);
  }, []);

  const handleInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setVisible(false);
      }
    } finally {
      setInstalling(false);
      setDeferredPrompt(null);
    }
  }, [deferredPrompt]);

  if (!visible || !mode) return null;

  if (
    placement === "socio" &&
    pathname !== "/mis-reservas" &&
    !pathname.startsWith("/mis-reservas/")
  ) {
    return null;
  }

  const isSocio = placement === "socio";
  const positionClass =
    placement === "auth"
      ? "bottom-4 left-4 right-4 md:bottom-6 md:left-auto md:right-6 md:max-w-sm"
      : "bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 right-3 md:bottom-6 md:left-auto md:right-6 md:max-w-sm";

  return (
    <div
      role="region"
      aria-label={t("title")}
      className={`fixed z-30 ${positionClass} animate-in slide-in-from-bottom-4 duration-300`}
    >
      <div
        className={
          isSocio
            ? "rounded-2xl border border-orange-500/25 bg-[#0c0c0d]/95 px-3 py-2.5 shadow-xl shadow-black/60 backdrop-blur-md"
            : "rounded-xl border border-orange-500/25 bg-[#0a0a0a]/95 p-4 shadow-2xl shadow-black/50 backdrop-blur-md"
        }
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
            {mode === "android" ? (
              <Download className="h-4 w-4" aria-hidden />
            ) : (
              <Share className="h-4 w-4" aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white leading-tight truncate">
              {t("title")}
            </p>
            <p className="text-[11px] leading-snug text-white/65 line-clamp-2 mt-0.5">
              {mode === "android" ? t("androidHint") : t("iosHint")}
            </p>
          </div>
          {mode === "android" && deferredPrompt && isSocio ? (
            <Button
              type="button"
              size="sm"
              className="min-h-9 shrink-0 rounded-lg bg-orange-500 px-3 text-xs font-semibold text-white hover:bg-orange-600"
              onClick={handleInstall}
              disabled={installing}
            >
              {installing ? t("installing") : t("install")}
            </Button>
          ) : null}
          <button
            type="button"
            onClick={handleDismiss}
            className="inline-flex h-11 w-11 -mr-1.5 shrink-0 items-center justify-center rounded-xl text-white/45 transition hover:bg-white/5 hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={t("dismiss")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === "android" && deferredPrompt && !isSocio ? (
          <Button
            type="button"
            size="sm"
            className="mt-3 min-h-11 w-full bg-orange-500 text-white hover:bg-orange-600"
            onClick={handleInstall}
            disabled={installing}
          >
            {installing ? t("installing") : t("install")}
          </Button>
        ) : null}

        {mode === "ios" && !isSocio ? (
          <p className="mt-2 text-[11px] text-white/40">{t("iosSafariOnly")}</p>
        ) : null}
      </div>
    </div>
  );
}
