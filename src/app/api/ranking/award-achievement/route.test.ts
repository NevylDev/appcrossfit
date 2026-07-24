import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockCallerProfileSingle = vi.fn();
const mockTargetProfileMaybeSingle = vi.fn();
const mockSkillMaybeSingle = vi.fn();
const mockAwardAchievement = vi.fn();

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
  awardAchievement: mockAwardAchievement,
}));

function postRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/ranking/award-achievement", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/ranking/award-achievement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: "auth-1" } } });
  });

  it("rechaza otorgar puntos a un atleta de otro box (regresión hallazgo #1)", async () => {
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
    expect(mockAwardAchievement).not.toHaveBeenCalled();
  });

  it("permite a un admin otorgar puntos a un atleta de su propio box con el skill realmente logrado", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "coach-1", box_id: "box-a", rol: "admin" },
    });
    mockTargetProfileMaybeSingle.mockResolvedValue({
      data: { id: "athlete-2", box_id: "box-a" },
    });
    mockSkillMaybeSingle.mockResolvedValue({ data: { estado: "logrado" } });
    mockAwardAchievement.mockResolvedValue({ awarded: true });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups", usuarioId: "athlete-2" })
    );

    expect(res.status).toBe(200);
    expect(mockAwardAchievement).toHaveBeenCalledWith({
      usuarioId: "athlete-2",
      boxId: "box-a",
      badgeKey: "skill_pull_ups",
    });
  });

  it("rechaza a un socio otorgándose puntos a través de otro usuarioId", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups", usuarioId: "socio-2" })
    );

    expect(res.status).toBe(403);
    expect(mockAwardAchievement).not.toHaveBeenCalled();
  });

  it("rechaza a un socio auto-otorgándose un badge de milestone (hallazgo integridad de ranking)", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "best_month", usuarioId: "socio-1" })
    );

    expect(res.status).toBe(403);
    expect(mockAwardAchievement).not.toHaveBeenCalled();
  });

  it("rechaza a un socio auto-otorgándose un skill badge que no tiene logrado", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });
    mockSkillMaybeSingle.mockResolvedValue({ data: null });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups", usuarioId: "socio-1" })
    );

    expect(res.status).toBe(403);
    expect(mockAwardAchievement).not.toHaveBeenCalled();
  });

  it("permite a un socio auto-otorgarse un skill badge que sí tiene logrado", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });
    mockSkillMaybeSingle.mockResolvedValue({ data: { estado: "logrado" } });
    mockAwardAchievement.mockResolvedValue({ awarded: true });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups", usuarioId: "socio-1" })
    );

    expect(res.status).toBe(200);
    expect(mockAwardAchievement).toHaveBeenCalled();
  });

  it("permite el badge _dominado cuando el skill está dominado", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });
    mockSkillMaybeSingle.mockResolvedValue({ data: { estado: "dominado" } });
    mockAwardAchievement.mockResolvedValue({ awarded: true });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups_dominado", usuarioId: "socio-1" })
    );

    expect(res.status).toBe(200);
    expect(mockAwardAchievement).toHaveBeenCalled();
  });

  it("rechaza el badge _dominado cuando el skill solo está logrado (no dominado)", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "socio-1", box_id: "box-a", rol: "socio" },
    });
    mockSkillMaybeSingle.mockResolvedValue({ data: { estado: "logrado" } });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ badgeKey: "skill_pull_ups_dominado", usuarioId: "socio-1" })
    );

    expect(res.status).toBe(403);
    expect(mockAwardAchievement).not.toHaveBeenCalled();
  });
});
