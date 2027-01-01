"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Copy, Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/routing";

export function RankingShareBar({
  shareUrl,
  previewHref,
  locale,
}: {
  shareUrl: string;
  previewHref: string;
  locale: string;
}) {
  const t = useTranslations("rankingAthron");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `${t("whatsappShare")}\n${shareUrl}`
  )}`;

  return (
    <div className="rounded-2xl border border-orange-500/25 bg-card/50 p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
      <code className="flex-1 min-w-0 text-xs text-orange-200/90 break-all rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5">
        {shareUrl}
      </code>
      <div className="flex flex-wrap gap-2 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 rounded-xl gap-1.5 border-white/15 bg-white/[0.03]"
          onClick={() => void copy()}
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" aria-hidden />
              <span className="text-emerald-300">{t("copied")}</span>
            </>
          ) : (
            <Copy className="h-4 w-4" aria-hidden />
          )}
        </Button>
        <Button asChild size="sm" className="min-h-11 rounded-xl font-semibold">
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            <Share2 className="h-4 w-4 mr-1.5" aria-hidden />
            {t("share")}
          </a>
        </Button>
        <Button
          asChild
          variant="outline"
          size="sm"
          className="min-h-11 rounded-xl border-white/15 bg-white/[0.03]"
        >
          <Link href={previewHref} locale={locale} target="_blank">
            {t("preview")}
          </Link>
        </Button>
      </div>
    </div>
  );
}
