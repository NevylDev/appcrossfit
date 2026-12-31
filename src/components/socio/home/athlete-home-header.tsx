"use client";

import { Link } from "@/i18n/routing";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

function initials(nombre: string) {
  return nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function AthleteHomeHeader({
  greeting,
  firstName,
  boxName,
  contextLine,
  hasTrainingToday,
  fotoUrl,
  fullName,
}: {
  greeting: string;
  firstName: string;
  boxName: string;
  contextLine: string;
  hasTrainingToday: boolean;
  fotoUrl: string | null;
  fullName: string;
}) {
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-orange-400/80 truncate">
          {boxName}
        </p>
        <h1 className="text-2xl font-black tracking-tight leading-tight md:text-3xl truncate">
          {greeting}, {firstName}
        </h1>
        <p
          className={cn(
            "inline-flex items-center gap-1.5 text-sm font-medium",
            hasTrainingToday ? "text-foreground/90" : "text-muted-foreground"
          )}
        >
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              hasTrainingToday ? "bg-emerald-400" : "bg-white/25"
            )}
            aria-hidden
          />
          <span className="truncate">{contextLine}</span>
        </p>
      </div>
      <Link
        href="/perfil"
        aria-label={fullName}
        className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <Avatar className="h-12 w-12 ring-2 ring-white/10 hover:ring-primary/50 transition-shadow">
          {fotoUrl ? <AvatarImage src={fotoUrl} alt="" /> : null}
          <AvatarFallback className="text-sm font-bold bg-white/5">
            {initials(fullName)}
          </AvatarFallback>
        </Avatar>
      </Link>
    </header>
  );
}
