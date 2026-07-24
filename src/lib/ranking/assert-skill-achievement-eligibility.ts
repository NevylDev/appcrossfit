import type { SupabaseClient } from "@supabase/supabase-js";
import { SKILL_KEYS, type SkillKey } from "@/lib/progreso/constants";

export class SkillAchievementEligibilityError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const SKILL_KEY_SET = new Set<string>(SKILL_KEYS);
const DOMINADO_SUFFIX = "_dominado";

type ParsedSkillBadge = {
  skillKey: SkillKey;
  requiresDominado: boolean;
};

/**
 * award-achievement/revoke-achievement solo pueden otorgar/revocar badges de
 * skill (skill_<key> / skill_<key>_dominado) — los logros de milestone
 * (primer_pr, best_month, etc.) se otorgan por award-pr-achievements/award-wod,
 * que ya re-derivan del estado real en BD. Cualquier otro badgeKey se rechaza.
 */
export function parseSkillBadgeKey(badgeKey: string): ParsedSkillBadge | null {
  const requiresDominado = badgeKey.endsWith(DOMINADO_SUFFIX);
  const base = requiresDominado
    ? badgeKey.slice(0, -DOMINADO_SUFFIX.length)
    : badgeKey;

  if (!base.startsWith("skill_")) return null;

  const skillKey = base.slice("skill_".length);
  if (!SKILL_KEY_SET.has(skillKey)) return null;

  return { skillKey: skillKey as SkillKey, requiresDominado };
}

function meetsSkillBadgeCriteria(
  estado: string | null | undefined,
  parsed: ParsedSkillBadge
): boolean {
  if (parsed.requiresDominado) return estado === "dominado";
  return estado === "logrado" || estado === "dominado";
}

/**
 * Rederiva la elegibilidad del badge desde atleta_skills (nunca confía en el
 * badgeKey del cliente como fuente de verdad). award requiere que el atleta
 * cumpla hoy el nivel del badge; revoke requiere lo contrario (ya no lo
 * cumple), reflejando el único flujo legítimo: resolveSkillRankingSync solo
 * dispara revoke cuando el estado bajó de nivel.
 */
export async function assertSkillAchievementEligibility(params: {
  supabase: SupabaseClient;
  usuarioId: string;
  badgeKey: string;
  action: "award" | "revoke";
}): Promise<void> {
  const parsed = parseSkillBadgeKey(params.badgeKey);
  if (!parsed) {
    throw new SkillAchievementEligibilityError("Invalid badge", 403);
  }

  const { data, error } = await params.supabase
    .from("atleta_skills")
    .select("estado")
    .eq("usuario_id", params.usuarioId)
    .eq("skill", parsed.skillKey)
    .maybeSingle();

  if (error) throw new Error(error.message);

  const meetsCriteria = meetsSkillBadgeCriteria(
    (data?.estado as string | undefined) ?? null,
    parsed
  );
  const eligible = params.action === "award" ? meetsCriteria : !meetsCriteria;

  if (!eligible) {
    throw new SkillAchievementEligibilityError("Badge not eligible", 403);
  }
}
