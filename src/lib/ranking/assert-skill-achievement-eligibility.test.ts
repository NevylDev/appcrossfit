import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  assertSkillAchievementEligibility,
  parseSkillBadgeKey,
  SkillAchievementEligibilityError,
} from "./assert-skill-achievement-eligibility";

function fakeSupabase(estado: string | null): SupabaseClient {
  return {
    from: (table: string) => {
      if (table !== "atleta_skills") throw new Error(`Unexpected table ${table}`);
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: estado === null ? null : { estado },
                error: null,
              }),
            }),
          }),
        }),
      };
    },
  } as unknown as SupabaseClient;
}

describe("parseSkillBadgeKey", () => {
  it("parsea un badge de skill logrado", () => {
    expect(parseSkillBadgeKey("skill_pull_ups")).toEqual({
      skillKey: "pull_ups",
      requiresDominado: false,
    });
  });

  it("parsea un badge de skill dominado", () => {
    expect(parseSkillBadgeKey("skill_pull_ups_dominado")).toEqual({
      skillKey: "pull_ups",
      requiresDominado: true,
    });
  });

  it("rechaza claves de milestone (no son badges de skill)", () => {
    expect(parseSkillBadgeKey("best_month")).toBeNull();
    expect(parseSkillBadgeKey("primer_pr")).toBeNull();
  });

  it("rechaza un skill inexistente en SKILL_KEYS", () => {
    expect(parseSkillBadgeKey("skill_no_existe")).toBeNull();
  });

  it("rechaza un badgeKey arbitrario", () => {
    expect(parseSkillBadgeKey("totalmente_inventado")).toBeNull();
  });
});

describe("assertSkillAchievementEligibility", () => {
  it("award: permite cuando el skill está logrado", async () => {
    await expect(
      assertSkillAchievementEligibility({
        supabase: fakeSupabase("logrado"),
        usuarioId: "u1",
        badgeKey: "skill_pull_ups",
        action: "award",
      })
    ).resolves.toBeUndefined();
  });

  it("award: rechaza cuando el skill está en_proceso", async () => {
    await expect(
      assertSkillAchievementEligibility({
        supabase: fakeSupabase("en_proceso"),
        usuarioId: "u1",
        badgeKey: "skill_pull_ups",
        action: "award",
      })
    ).rejects.toBeInstanceOf(SkillAchievementEligibilityError);
  });

  it("award: rechaza el badge _dominado si el skill solo está logrado", async () => {
    await expect(
      assertSkillAchievementEligibility({
        supabase: fakeSupabase("logrado"),
        usuarioId: "u1",
        badgeKey: "skill_pull_ups_dominado",
        action: "award",
      })
    ).rejects.toBeInstanceOf(SkillAchievementEligibilityError);
  });

  it("award: permite el badge _dominado cuando el skill está dominado", async () => {
    await expect(
      assertSkillAchievementEligibility({
        supabase: fakeSupabase("dominado"),
        usuarioId: "u1",
        badgeKey: "skill_pull_ups_dominado",
        action: "award",
      })
    ).resolves.toBeUndefined();
  });

  it("award: rechaza un badgeKey de milestone (no derivable de atleta_skills)", async () => {
    await expect(
      assertSkillAchievementEligibility({
        supabase: fakeSupabase("dominado"),
        usuarioId: "u1",
        badgeKey: "best_month",
        action: "award",
      })
    ).rejects.toBeInstanceOf(SkillAchievementEligibilityError);
  });

  it("revoke: rechaza si el atleta todavía cumple el nivel del badge", async () => {
    await expect(
      assertSkillAchievementEligibility({
        supabase: fakeSupabase("dominado"),
        usuarioId: "u1",
        badgeKey: "skill_pull_ups",
        action: "revoke",
      })
    ).rejects.toBeInstanceOf(SkillAchievementEligibilityError);
  });

  it("revoke: permite cuando el skill ya no existe (bajó de nivel)", async () => {
    await expect(
      assertSkillAchievementEligibility({
        supabase: fakeSupabase(null),
        usuarioId: "u1",
        badgeKey: "skill_pull_ups",
        action: "revoke",
      })
    ).resolves.toBeUndefined();
  });

  it("revoke: permite el badge _dominado cuando bajó de dominado a logrado", async () => {
    await expect(
      assertSkillAchievementEligibility({
        supabase: fakeSupabase("logrado"),
        usuarioId: "u1",
        badgeKey: "skill_pull_ups_dominado",
        action: "revoke",
      })
    ).resolves.toBeUndefined();
  });
});
