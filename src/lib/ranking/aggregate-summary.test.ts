import { beforeEach, describe, expect, it, vi } from "vitest";

// Fixture data — mutable per-test via `reset()` so each test starts clean.
type Row = Record<string, unknown>;

let boxes: Row[] = [];
let rankingConfig: Row[] = [];
let rankingPointEvents: Row[] = [];
let profiles: Row[] = [];
let perfilDeportivo: Row[] = [];
let reservas: Row[] = [];
let clases: Row[] = [];

const errorOverrides = new Map<string, { message: string }>();
const callCounts = new Map<string, number>();

function countCall(table: string) {
  callCounts.set(table, (callCounts.get(table) ?? 0) + 1);
}

function makeTable(table: string, rows: Row[]) {
  let filtered = rows;
  const builder = {
    select: () => {
      countCall(table);
      return builder;
    },
    eq: (col: string, val: unknown) => {
      filtered = filtered.filter((r) => r[col] === val);
      return builder;
    },
    in: (col: string, vals: unknown[]) => {
      filtered = filtered.filter((r) => vals.includes(r[col]));
      return builder;
    },
    order: () => builder,
    maybeSingle: async () => {
      const err = errorOverrides.get(table);
      if (err) return { data: null, error: err };
      return { data: filtered[0] ?? null, error: null };
    },
    then: (resolve: (v: { data: Row[] | null; error: unknown }) => void) => {
      const err = errorOverrides.get(table);
      if (err) return resolve({ data: null, error: err });
      return resolve({ data: filtered, error: null });
    },
  };
  return builder;
}

function reset() {
  boxes = [
    {
      id: "box-a",
      name: "Box A",
      slug: "box-a",
      logo_url: null,
      timezone: "America/Mexico_City",
      status: "active",
    },
  ];
  rankingConfig = [];
  profiles = [
    { id: "user-1", nombre_completo: "User One", foto_url: null },
    { id: "user-2", nombre_completo: "User Two", foto_url: null },
    { id: "user-3", nombre_completo: "User Three", foto_url: null },
  ];
  perfilDeportivo = [
    { usuario_id: "user-1", nivel_deportivo: "intermediate" },
    { usuario_id: "user-2", nivel_deportivo: "intermediate" },
    { usuario_id: "user-3", nivel_deportivo: "advanced" },
  ];
  rankingPointEvents = [
    { id: "e1", box_id: "box-a", usuario_id: "user-1", month_key: "2026-06", fecha: "2026-06-01", event_type: "attendance", points: 15, metadata: {}, clase_id: null },
    { id: "e2", box_id: "box-a", usuario_id: "user-1", month_key: "2026-06", fecha: "2026-06-08", event_type: "attendance", points: 15, metadata: {}, clase_id: null },
    { id: "e3", box_id: "box-a", usuario_id: "user-1", month_key: "2026-06", fecha: "2026-06-08", event_type: "streak", points: 5, metadata: {}, clase_id: null },
    { id: "e4", box_id: "box-a", usuario_id: "user-2", month_key: "2026-06", fecha: "2026-06-01", event_type: "attendance", points: 15, metadata: {}, clase_id: null },
    { id: "e5", box_id: "box-a", usuario_id: "user-2", month_key: "2026-06", fecha: "2026-06-02", event_type: "attendance", points: 15, metadata: {}, clase_id: null },
    { id: "e6", box_id: "box-a", usuario_id: "user-2", month_key: "2026-06", fecha: "2026-06-03", event_type: "attendance", points: 15, metadata: {}, clase_id: null },
    { id: "e7", box_id: "box-a", usuario_id: "user-3", month_key: "2026-06", fecha: "2026-06-01", event_type: "attendance", points: 100, metadata: {}, clase_id: null },
  ];
  reservas = [];
  clases = [];
  errorOverrides.clear();
  callCounts.clear();
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "boxes") return makeTable(table, boxes);
      if (table === "ranking_config") return makeTable(table, rankingConfig);
      if (table === "ranking_point_events") return makeTable(table, rankingPointEvents);
      if (table === "profiles") return makeTable(table, profiles);
      if (table === "atleta_perfil_deportivo") return makeTable(table, perfilDeportivo);
      if (table === "reservas") return makeTable(table, reservas);
      if (table === "clases") return makeTable(table, clases);
      throw new Error(`Unexpected table ${table}`);
    },
  }),
}));

describe("getUserAthronSummary — evita re-consultar ranking_point_events/atleta_perfil_deportivo", () => {
  beforeEach(() => {
    reset();
    vi.resetModules();
  });

  it("usuario con categoría: mismo resultado funcional que antes del fix (valores esperados calculados a mano sobre el fixture)", async () => {
    const { getUserAthronSummary } = await import("./aggregate");
    const summary = await getUserAthronSummary({
      boxId: "box-a",
      boxSlug: "box-a",
      usuarioId: "user-1",
      monthKey: "2026-06",
    });

    expect(summary.category).toBe("intermediate");
    expect(summary.month_points).toBe(35); // 15 + 15 + 5
    expect(summary.attendances).toBe(2); // dos eventos "attendance"
    expect(summary.today_points).toBe(0); // ningún evento cae en la fecha real de hoy
    expect(summary.leaderboard_size).toBe(2); // user-1 y user-2 (user-3 es "advanced")
    expect(summary.month_rank).toBe(2); // user-2 (45) > user-1 (35)
    expect(summary.points_to_next).toBe(11); // max(1, 45 - 35 + 1)
    expect(summary.next_rank).toBe(1);
    expect(summary.streak).toBe(0); // sin reservas de asistencia en el fixture
  });

  it("usuario sin categoría: campos de ranking en null, sin llamar a getAthronRankingForBox (perfiles box-wide nunca se consulta)", async () => {
    perfilDeportivo = perfilDeportivo.filter((p) => p.usuario_id !== "user-1");

    const { getUserAthronSummary } = await import("./aggregate");
    const summary = await getUserAthronSummary({
      boxId: "box-a",
      boxSlug: "box-a",
      usuarioId: "user-1",
      monthKey: "2026-06",
    });

    expect(summary.category).toBeNull();
    expect(summary.month_points).toBe(35); // sigue calculado desde ranking_point_events
    expect(summary.month_rank).toBeNull();
    expect(summary.leaderboard_size).toBeNull();
    expect(summary.rank_delta).toBeNull();
    expect(summary.week_rank_delta).toBeNull();
  });

  it("box sin eventos: category puede seguir presente, pero todo lo derivado del leaderboard queda vacío/null sin romper", async () => {
    rankingPointEvents = [];

    const { getUserAthronSummary } = await import("./aggregate");
    const summary = await getUserAthronSummary({
      boxId: "box-a",
      boxSlug: "box-a",
      usuarioId: "user-1",
      monthKey: "2026-06",
    });

    expect(summary.category).toBe("intermediate");
    expect(summary.month_points).toBe(0);
    expect(summary.attendances).toBe(0);
    expect(summary.month_rank).toBeNull();
    expect(summary.leaderboard_size).toBe(0);
    expect(summary.week_rank_delta).toBeNull();
  });

  it("reduce el número real de queries: ranking_point_events y atleta_perfil_deportivo se consultan una sola vez cada una", async () => {
    const { getUserAthronSummary } = await import("./aggregate");
    await getUserAthronSummary({
      boxId: "box-a",
      boxSlug: "box-a",
      usuarioId: "user-1",
      monthKey: "2026-06",
    });

    // Antes del fix: ranking_point_events se consultaba 2 veces (una en
    // getUserAthronSummary, otra dentro de getAthronRankingForBox) y
    // atleta_perfil_deportivo 3 veces (perfil propio + box-wide dentro de
    // getAthronRankingForBox + box-wide de nuevo en getUserAthronSummary).
    expect(callCounts.get("ranking_point_events")).toBe(1);
    expect(callCounts.get("atleta_perfil_deportivo")).toBe(2); // perfil propio (1 fila) + box-wide (una sola vez, reutilizado)
  });

  it("mismo leaderboard vía getAthronRankingForBox directo (llamador público sin preload, sin cambios de contrato)", async () => {
    const { getAthronRankingForBox } = await import("./aggregate");
    const data = await getAthronRankingForBox({
      boxSlug: "box-a",
      monthKey: "2026-06",
      category: "intermediate",
    });

    expect(data?.leaderboard.map((r) => r.usuario_id)).toEqual(["user-2", "user-1"]);
    expect(data?.leaderboard[0].total_points).toBe(45);
    expect(data?.leaderboard[1].total_points).toBe(35);
  });

  it("errores de Supabase se manejan igual que antes (no lanza, resuelve con valores por defecto)", async () => {
    errorOverrides.set("ranking_point_events", { message: "boom" });

    const { getUserAthronSummary } = await import("./aggregate");
    const summary = await getUserAthronSummary({
      boxId: "box-a",
      boxSlug: "box-a",
      usuarioId: "user-1",
      monthKey: "2026-06",
    });

    expect(summary.month_points).toBe(0);
    expect(summary.attendances).toBe(0);
    expect(summary.today_points).toBe(0);
  });
});
