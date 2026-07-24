import { describe, expect, it } from "vitest";
import { awardAchievement, revokeAchievement, revokeAttendanceRanking } from "./engine";

type Row = Record<string, unknown>;

function makeTable(rows: Row[], onEq?: (col: string, val: unknown) => void) {
  let filtered = [...rows];
  const builder = {
    select: () => builder,
    eq: (col: string, val: unknown) => {
      onEq?.(col, val);
      if (col.includes(".")) {
        const [rel, nested] = col.split(".");
        filtered = filtered.filter(
          (r) => (r[rel] as Row | undefined)?.[nested] === val
        );
      } else {
        filtered = filtered.filter((r) => r[col] === val);
      }
      return builder;
    },
    in: (col: string, vals: unknown[]) => {
      filtered = filtered.filter((r) => vals.includes(r[col]));
      return builder;
    },
    lt: () => builder,
    order: () => builder,
    limit: (n: number) => {
      filtered = filtered.slice(0, n);
      return builder;
    },
    delete: () => builder,
    insert: async () => ({ data: null, error: null }),
    upsert: async () => ({ data: null, error: null }),
    maybeSingle: async () => ({ data: filtered[0] ?? null, error: null }),
    single: async () => ({ data: filtered[0] ?? null, error: null }),
    then: (resolve: (v: { data: Row[]; error: null }) => void) =>
      resolve({ data: filtered, error: null }),
  };
  return builder;
}

/**
 * Simula un box con una reserva "r1" (usuario u1, clase c1) marcada "asistio",
 * y un score de esa clase para el mismo usuario. No hace falta simular la
 * lógica completa de ranking (ya cubierta por otros tests) — solo probar que
 * revokeAttendanceRanking intenta re-sincronizar el WOD de esa clase tras el
 * recompute, en vez de dejar los puntos WOD borrados para siempre.
 */
function buildAdminMock(claseScoresQueried: Array<{ clase_id: unknown; usuario_id: unknown }>) {
  const reservaRow = {
    id: "r1",
    usuario_id: "u1",
    clase_id: "c1",
    estado: "asistio",
    clase: { id: "c1", fecha: "2026-07-10", box_id: "box-a" },
  };

  return {
    from: (table: string) => {
      if (table === "reservas") return makeTable([reservaRow]);
      if (table === "ranking_point_events") return makeTable([]);
      if (table === "ranking_config") return makeTable([]);
      if (table === "clase_scores") {
        let claseIdVal: unknown;
        let usuarioIdVal: unknown;
        const table_ = makeTable([], (col, val) => {
          if (col === "clase_id") claseIdVal = val;
          if (col === "usuario_id") usuarioIdVal = val;
        });
        const originalMaybeSingle = table_.maybeSingle;
        table_.maybeSingle = async () => {
          claseScoresQueried.push({ clase_id: claseIdVal, usuario_id: usuarioIdVal });
          return originalMaybeSingle();
        };
        return table_;
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };
}

describe("revokeAttendanceRanking (regresión: pérdida de puntos WOD)", () => {
  it("re-sincroniza el WOD de cada clase recomputada tras revocar, no solo asistencia/racha", async () => {
    const claseScoresQueried: Array<{ clase_id: unknown; usuario_id: unknown }> = [];
    const admin = buildAdminMock(claseScoresQueried);

    await revokeAttendanceRanking({
      reservaId: "r1",
      admin: admin as never,
    });

    // Antes del fix: el loop de recompute solo llamaba awardAttendance,
    // nunca consultaba clase_scores de nuevo → los puntos WOD borrados por
    // este mismo revoke quedaban perdidos para siempre en cuanto se
    // re-marcaba "asistió".
    expect(claseScoresQueried).toContainEqual({
      clase_id: "c1",
      usuario_id: "u1",
    });
  });
});

/**
 * Mock con semántica real de UNIQUE(idempotency_key) sobre
 * ranking_point_events, para probar la simetría award/revoke tal como la
 * garantiza la constraint real en supabase/migration-ranking-idempotency-unique.sql.
 */
function buildRankingEventsAdmin() {
  type EventRow = { id: string; idempotency_key: string } & Record<string, unknown>;
  const rows: EventRow[] = [];
  let nextId = 1;

  return {
    rows,
    admin: {
      from: (table: string) => {
        if (table === "ranking_config") return makeTable([]);
        if (table === "ranking_point_events") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
            insert: async (event: Record<string, unknown>) => {
              const key = event.idempotency_key as string;
              if (rows.some((r) => r.idempotency_key === key)) {
                return { data: null, error: { code: "23505", message: "duplicate" } };
              }
              rows.push({ id: `evt-${nextId++}`, ...event } as EventRow);
              return { data: null, error: null };
            },
            delete: () => ({
              eq: (col: string, val: unknown) => ({
                select: async () => {
                  const removed = rows.filter(
                    (r) => (r as Record<string, unknown>)[col] === val
                  );
                  for (const r of removed) {
                    const idx = rows.indexOf(r);
                    if (idx !== -1) rows.splice(idx, 1);
                  }
                  return {
                    data: removed.map((r) => ({ id: r.id })),
                    error: null,
                  };
                },
              }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    },
  };
}

describe("awardAchievement / revokeAchievement (simetría)", () => {
  it("otorgar dos veces el mismo badge no duplica el evento (idempotencia)", async () => {
    const { rows, admin } = buildRankingEventsAdmin();

    const first = await awardAchievement({
      usuarioId: "u1",
      boxId: "box-a",
      badgeKey: "first_wod",
      admin: admin as never,
    });
    const second = await awardAchievement({
      usuarioId: "u1",
      boxId: "box-a",
      badgeKey: "first_wod",
      admin: admin as never,
    });

    expect(first.awarded).toBe(true);
    expect(second.awarded).toBe(false);
    expect(rows).toHaveLength(1);
  });

  it("revocar borra exactamente el evento otorgado, ni más ni menos", async () => {
    const { rows, admin } = buildRankingEventsAdmin();

    await awardAchievement({
      usuarioId: "u1",
      boxId: "box-a",
      badgeKey: "first_wod",
      admin: admin as never,
    });
    await awardAchievement({
      usuarioId: "u2",
      boxId: "box-a",
      badgeKey: "first_wod",
      admin: admin as never,
    });
    expect(rows).toHaveLength(2);

    const result = await revokeAchievement({
      usuarioId: "u1",
      badgeKey: "first_wod",
      admin: admin as never,
    });

    expect(result).toEqual({ revoked: true, eventsRemoved: 1 });
    expect(rows).toHaveLength(1);
    expect(rows[0].usuario_id).toBe("u2");
  });

  it("revocar un badge nunca otorgado no falla y reporta 0 removidos", async () => {
    const { rows, admin } = buildRankingEventsAdmin();

    const result = await revokeAchievement({
      usuarioId: "u1",
      badgeKey: "never_awarded",
      admin: admin as never,
    });

    expect(result).toEqual({ revoked: false, eventsRemoved: 0 });
    expect(rows).toHaveLength(0);
  });
});
