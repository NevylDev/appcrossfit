import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockCallerProfileSingle = vi.fn();
const mockTargetProfileMaybeSingle = vi.fn();
const mockSkillMaybeSingle = vi.fn();
const mockRevokeAchievement = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: (col: string) => {
              if (col === "user_id") return { single: mockCallerProfileSingle };
              if (col === "id") return { maybeSingle: mockTargetProfileMaybeSingle };
              throw new Error(`Unexpected eq column ${col}`);
            },
          }),
        };
      }
      if (table === "atleta_skills") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({ maybeSingle: mockSkillMaybeSingle }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  }),
}));

vi.mock("@/lib/entitlements/engine", () => ({
  getBoxEntitlements: async () => ({}),
  assertFeatureEnabled: () => {},
}));

vi.mock("@/lib/ranking/engine", () => ({
  revokeAchievement: mockRevokeAchievement,
}));

function postRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/ranking/revoke-achievement", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/ranking/revoke-achievement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: "auth-1" } } });
  });

  it("rechaza revocar puntos de un atleta de otro box (regresión hallazgo #1)", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "coach-1", box_id: "box-a", rol: "admin" },
    });
    mockTargetProfileMaybeSingle.mockResolvedValue({
      data: { id: "athlete-2", box_id: "box-b" },
    });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups", usuarioId: "athlete-2" })
    );

    expect(res.status).toBe(403);
    expect(mockRevokeAchievement).not.toHaveBeenCalled();
  });

  it("permite a un admin revocar puntos de un atleta de su propio box que ya no cumple el skill", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "coach-1", box_id: "box-a", rol: "admin" },
    });
    mockTargetProfileMaybeSingle.mockResolvedValue({
      data: { id: "athlete-2", box_id: "box-a" },
    });
    mockSkillMaybeSingle.mockResolvedValue({ data: null });
    mockRevokeAchievement.mockResolvedValue({ revoked: true, eventsRemoved: 1 });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups", usuarioId: "athlete-2" })
    );

    expect(res.status).toBe(200);
    expect(mockRevokeAchievement).toHaveBeenCalledWith({
      usuarioId: "athlete-2",
      badgeKey: "skill_pull_ups",
    });
  });

  it("rechaza a un socio revocando puntos a través de otro usuarioId", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups", usuarioId: "socio-2" })
    );

    expect(res.status).toBe(403);
    expect(mockRevokeAchievement).not.toHaveBeenCalled();
  });

  it("rechaza revocar un badge de milestone (no derivable de atleta_skills)", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "best_month", usuarioId: "socio-1" })
    );

    expect(res.status).toBe(403);
    expect(mockRevokeAchievement).not.toHaveBeenCalled();
  });

  it("rechaza revocar un skill badge que el atleta todavía tiene vigente", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });
    mockSkillMaybeSingle.mockResolvedValue({ data: { estado: "dominado" } });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups", usuarioId: "socio-1" })
    );

    expect(res.status).toBe(403);
    expect(mockRevokeAchievement).not.toHaveBeenCalled();
  });

  it("permite revocar el badge _dominado cuando el skill bajó de dominado a logrado", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });
    mockSkillMaybeSingle.mockResolvedValue({ data: { estado: "logrado" } });
    mockRevokeAchievement.mockResolvedValue({ revoked: true, eventsRemoved: 1 });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups_dominado", usuarioId: "socio-1" })
    );

    expect(res.status).toBe(200);
    expect(mockRevokeAchievement).toHaveBeenCalled();
  });
});
