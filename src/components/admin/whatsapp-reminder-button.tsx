"use client";

import { useState } from "react";
import {
  buildContextualWhatsAppMessage,
  buildWhatsAppUrl,
  type WhatsAppMessageType,
} from "@/lib/whatsapp";
import { MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { RegistrarSeguimientoDialog } from "@/components/admin/registrar-seguimiento-dialog";

/**
 * Opens WhatsApp with a contextual message. Does NOT auto-log contact —
 * when athleteId is set, offers an explicit "Register as contacted" action after open.
 */
export function WhatsAppReminderButton({
  phone,
  nombre,
  fechaFin,
  locale,
  type = "por_vencer",
  size = "sm",
  className,
  boxName,
  athleteId,
  /** Icon-only / no follow-up prompt — for dense dashboards. */
  compact = false,
  /** Show concise "WhatsApp" label alongside icon even in compact mode. */
  compactLabel = false,
}: {
  phone: string | null | undefined;
  nombre: string;
  fechaFin?: string | null;
  locale: string;
  type?: WhatsAppMessageType;
  size?: "sm" | "default";
  className?: string;
  boxName?: string;
  athleteId?: string;
  compact?: boolean;
  compactLabel?: boolean;
}) {
  const t = useTranslations("admin");
  const tseg = useTranslations("admin.athletesInbox.seguimiento");
  const [registerOpen, setRegisterOpen] = useState(false);
  const [promptRegister, setPromptRegister] = useState(false);

  const message = buildContextualWhatsAppMessage(
    type,
    nombre,
    locale,
    boxName,
    fechaFin
  );
  const url = buildWhatsAppUrl(phone, message);

  if (!url) {
    return (
      <span className="text-xs text-muted-foreground">
        {t("noPhoneForWhatsApp")}
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-1.5 items-stretch sm:items-end">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          e.stopPropagation();
          if (athleteId && !compact) setPromptRegister(true);
        }}
        className={className}
        aria-label="WhatsApp"
        title="WhatsApp"
      >
        <Button
          type="button"
          size={size}
          variant="outline"
          className={
            compact
              ? compactLabel
                ? "h-9 gap-1.5 rounded-xl px-2.5 border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 text-xs font-semibold"
                : "h-11 w-11 rounded-xl p-0 border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200"
              : "gap-1.5 min-h-11 rounded-xl border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 w-full sm:w-auto font-semibold"
          }
        >
          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden />
          {compact && !compactLabel ? null : "WhatsApp"}
        </Button>
      </a>
      {athleteId && !compact && promptRegister ? (
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-11 text-xs"
            onClick={(e) => {
              e.stopPropagation();
              setRegisterOpen(true);
            }}
          >
            {tseg("registerAsContacted")}
          </Button>
          <RegistrarSeguimientoDialog
            athleteId={athleteId}
            athleteName={nombre}
            defaultTipo="whatsapp"
            defaultResultado="contacted"
            open={registerOpen}
            onOpenChange={(open) => {
              setRegisterOpen(open);
              if (!open) setPromptRegister(false);
            }}
          />
        </>
      ) : null}
    </div>
  );
}
