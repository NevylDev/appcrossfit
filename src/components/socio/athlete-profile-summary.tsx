import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getTranslations } from "next-intl/server";

function initials(nombre: string) {
  return nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export async function AthleteProfileSummary({
  nombre,
  fotoUrl,
  boxName,
  attendances,
  prCount,
  skillCount,
  rank,
  membershipLabel,
}: {
  nombre: string;
  fotoUrl: string | null;
  boxName: string;
  attendances: number;
  prCount: number;
  skillCount: number;
  rank: number | null;
  membershipLabel: string;
}) {
  const t = await getTranslations("socioHome.profileSummary");

  const stats = [
    { label: t("attendances"), value: String(attendances) },
    { label: t("prs"), value: String(prCount) },
    { label: t("skills"), value: String(skillCount) },
    {
      label: t("rank"),
      value: rank != null ? `#${rank}` : t("noRank"),
    },
  ];

  return (
    <section className="rounded-2xl border border-white/10 bg-card/50 p-4 space-y-4">
      <div className="flex items-center gap-3.5">
        <Avatar className="h-14 w-14 shrink-0 ring-2 ring-white/10">
          {fotoUrl ? <AvatarImage src={fotoUrl} alt="" /> : null}
          <AvatarFallback className="text-base font-bold bg-white/5">
            {initials(nombre)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="text-lg font-black tracking-tight truncate">{nombre}</p>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-orange-400/85 truncate">
            {boxName}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">
            {t("membership")}: {membershipLabel}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {stats.map((s) => (
          <div
            key={s.label}
            className="rounded-xl border border-white/[0.06] bg-black/20 px-1.5 py-2.5 text-center"
          >
            <p className="text-base font-black tabular-nums leading-none">
              {s.value}
            </p>
            <p className="text-[10px] text-muted-foreground mt-1.5 leading-tight truncate">
              {s.label}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
