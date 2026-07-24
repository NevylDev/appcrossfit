import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AtletaPrMarca } from "@/types/database";

const mockGetUser = vi.fn();
const mockCallerProfileSingle = vi.fn();
const mockTargetProfileMaybeSingle = vi.fn();
const mockMarcaMaybeSingle = vi.fn();
const mockRemainingMarcas = vi.fn();
const mockRevokePrAchievementsForMarca = vi.fn();
const mockRevokePrAchievementsByMarcaId = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => {
      if (table !== "profiles") throw new Error(`Unexpected table ${table}`);
      return {
        select: () => ({
          eq: (col: string) => {
            if (col === "user_id") return { single: mockCallerProfileSingle };
            if (col === "id") return { maybeSingle: mockTargetProfileMaybeSingle };
            throw new Error(`Unexpected eq column ${col}`);
          },
        }),
      };
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table !== "atleta_pr_marcas") throw new Error(`Unexpected table ${table}`);
      return {
        select: () => ({
          eq: (col1: string) => ({
            eq: () => ({ maybeSingle: mockMarcaMaybeSingle }),
            neq: () => mockRemainingMarcas(),
          }),
        }),
      };
    },
  }),
}));

vi.mock("@/lib/entitlements/engine", () => ({
  getBoxEntitlements: async () => ({}),
  assertFeatureEnabled: () => {},
}));

vi.mock("@/lib/ranking/engine", () => ({
  revokePrAchievementsForMarca: mockRevokePrAchievementsForMarca,
  revokePrAchievementsByMarcaId: mockRevokePrAchievementsByMarcaId,
}));

function baseMarca(overrides: Partial<AtletaPrMarca> = {}): AtletaPrMarca {
  return {
    id: "marca-1",
    usuario_id: "athlete-1",
    ejercicio: "back_squat",
    record_tipo: "pr",
    rm_reps: null,
    valor: 100,
    unidad: "kg",
    fecha: "2026-07-01",
    notas: null,
    created_at: "2026-07-01T00:00:00Z",
    ...overrides,
  };
}

function postRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/ranking/revoke-pr-achievements", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/ranking/revoke-pr-achievements", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: "auth-1" } } });
    mockRemainingMarcas.mockResolvedValue({ data: [] });
  });

  it("rechaza cuando marcaSnapshot.usuario_id no coincide con usuarioId (otro atleta del mismo box)", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "coach-1", box_id: "box-a", rol: "admin" },
    });
    mockTargetProfileMaybeSingle.mockResolvedValue({
      data: { id: "athlete-1", box_id: "box-a" },
    });
    mockMarcaMaybeSingle.mockResolvedValue({ data: null });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({
        marcaId: "marca-borrada",
        usuarioId: "athlete-1",
        marcaSnapshot: baseMarca({ usuario_id: "athlete-victim" }),
      })
    );

    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toMatch(/marcaSnapshot/);
    expect(mockRevokePrAchievementsByMarcaId).not.toHaveBeenCalled();
  });

  it("rechaza cuando el usuarioId objetivo pertenece a otro box (regresión ya existente, sigue vigente)", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "coach-1", box_id: "box-a", rol: "admin" },
    });
    mockTargetProfileMaybeSingle.mockResolvedValue({
      data: { id: "athlete-2", box_id: "box-b" },
    });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({
        marcaId: "marca-borrada",
        usuarioId: "athlete-2",
        marcaSnapshot: baseMarca({ usuario_id: "athlete-2" }),
      })
    );

    expect(res.status).toBe(403);
    expect(mockRevokePrAchievementsByMarcaId).not.toHaveBeenCalled();
  });

  it("permite cuando marcaSnapshot.usuario_id coincide con usuarioId (mismo atleta)", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "athlete-1", box_id: "box-a", rol: "socio" },
    });
    mockTargetProfileMaybeSingle.mockResolvedValue({
      data: { id: "athlete-1", box_id: "box-a" },
    });
    mockMarcaMaybeSingle.mockResolvedValue({ data: null });
    mockRevokePrAchievementsByMarcaId.mockResolvedValue({ eventsRemoved: 1 });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({
        marcaId: "marca-borrada",
        usuarioId: "athlete-1",
        marcaSnapshot: baseMarca({ usuario_id: "athlete-1" }),
      })
    );

    expect(res.status).toBe(200);
    expect(mockRevokePrAchievementsByMarcaId).toHaveBeenCalledWith(
      expect.objectContaining({
        marcaId: "marca-borrada",
        usuarioId: "athlete-1",
        boxId: "box-a",
        marcaSnapshot: expect.objectContaining({ usuario_id: "athlete-1" }),
      })
    );
  });

  it("ruta idempotente legítima: la marca todavía existe en BD, no depende del snapshot", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "athlete-1", box_id: "box-a", rol: "socio" },
    });
    mockTargetProfileMaybeSingle.mockResolvedValue({
      data: { id: "athlete-1", box_id: "box-a" },
    });
    mockMarcaMaybeSingle.mockResolvedValue({ data: baseMarca() });
    mockRevokePrAchievementsForMarca.mockResolvedValue({ eventsRemoved: 2 });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ marcaId: "marca-1", usuarioId: "athlete-1" })
    );

    expect(res.status).toBe(200);
    expect(mockRevokePrAchievementsForMarca).toHaveBeenCalledWith(
      expect.objectContaining({ boxId: "box-a" })
    );
    expect(mockRevokePrAchievementsByMarcaId).not.toHaveBeenCalled();
  });

  it("sin marcaSnapshot (null/omitido) sigue funcionando cuando la marca ya no existe", async () => {
    mockCallerProfileSingle.mockResolvedValue({
      data: { id: "athlete-1", box_id: "box-a", rol: "socio" },
    });
    mockTargetProfileMaybeSingle.mockResolvedValue({
      data: { id: "athlete-1", box_id: "box-a" },
    });
    mockMarcaMaybeSingle.mockResolvedValue({ data: null });
    mockRevokePrAchievementsByMarcaId.mockResolvedValue({ eventsRemoved: 0 });

    const { POST } = await import("./route");
    const res = await POST(
      postRequest({ marcaId: "marca-borrada", usuarioId: "athlete-1" })
    );

    expect(res.status).toBe(200);
    expect(mockRevokePrAchievementsByMarcaId).toHaveBeenCalledWith(
      expect.objectContaining({ marcaSnapshot: null })
    );
  });
});
