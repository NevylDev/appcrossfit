import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

function makeTable(rows: Row[]) {
  let filtered = rows;
  const builder = {
    select: () => builder,
    eq: (col: string, val: unknown) => {
      filtered = filtered.filter((r) => r[col] === val);
      return builder;
    },
    in: (col: string, vals: unknown[]) => {
      filtered = filtered.filter((r) => vals.includes(r[col]));
      return builder;
    },
    order: () => builder,
    maybeSingle: async () => ({ data: filtered[0] ?? null, error: null }),
    then: (resolve: (v: { data: Row[]; error: null }) => void) =>
      resolve({ data: filtered, error: null }),
  };
  return builder;
}

const mockGetUserById = vi.fn(async (userId: string) => ({
  data: { user: { last_sign_in_at: `2026-01-01T00:00:00Z:${userId}` } },
}));

// listUsers: una sola página con un last_sign_in_at determinístico por user id.
const authUsersById = new Map<string, string>([
  ["user-a1", "2026-01-10T00:00:00Z"],
  ["user-a2", "2026-01-05T00:00:00Z"],
  ...Array.from({ length: 500 }, (_, i) => [
    `user-b${i}`,
    `2026-01-0${(i % 9) + 1}T00:00:00Z`,
  ] as const),
]);

const mockListUsers = vi.fn(async ({ page, perPage }: { page: number; perPage: number }): Promise<{
  data: { users: { id: string; last_sign_in_at: string }[] };
  error: { message: string } | null;
}> => {
  const allUsers = Array.from(authUsersById.entries()).map(([id, last_sign_in_at]) => ({
    id,
    last_sign_in_at,
  }));
  const start = (page - 1) * perPage;
  return {
    data: { users: allUsers.slice(start, start + perPage) },
    error: null,
  };
});

const mockGetSubscriptionSummariesForBoxes = vi.fn(
  async (boxIds: string[]) => new Map(boxIds.map((id) => [id, undefined]))
);

vi.mock("@/lib/queries/subscriptions", () => ({
  getSubscriptionSummariesForBoxes: (boxIds: string[]) =>
    mockGetSubscriptionSummariesForBoxes(boxIds),
}));

// Dos boxes con datos mezclados: box-a (2 miembros) y box-b (500 miembros),
// para detectar si getBoxWithStats vuelve a escanear toda la plataforma.
const boxes: Row[] = [
  { id: "box-a", name: "Box A" },
  { id: "box-b", name: "Box B" },
];

const profiles: Row[] = [
  { id: "p1", box_id: "box-a", rol: "socio", user_id: "user-a1" },
  { id: "p2", box_id: "box-a", rol: "coach", user_id: "user-a2" },
  ...Array.from({ length: 500 }, (_, i) => ({
    id: `pb${i}`,
    box_id: "box-b",
    rol: "socio",
    user_id: `user-b${i}`,
  })),
];

const clases: Row[] = [
  { id: "c1", box_id: "box-a" },
  ...Array.from({ length: 50 }, (_, i) => ({ id: `cb${i}`, box_id: "box-b" })),
];

const reservas: Row[] = [
  { usuario_id: "p1" },
  { usuario_id: "p1" },
  ...Array.from({ length: 500 }, (_, i) => ({ usuario_id: `pb${i}` })),
];

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "boxes") return makeTable(boxes);
      if (table === "profiles") return makeTable(profiles);
      if (table === "clases") return makeTable(clases);
      if (table === "reservas") return makeTable(reservas);
      throw new Error(`Unexpected table ${table}`);
    },
    auth: { admin: { getUserById: mockGetUserById, listUsers: mockListUsers } },
  }),
}));

describe("getBoxWithStats (regresión hallazgo #3)", () => {
  beforeEach(() => {
    mockGetUserById.mockClear();
    mockGetSubscriptionSummariesForBoxes.mockClear();
  });

  it("devuelve stats correctos y aislados de un solo box", async () => {
    const { getBoxWithStats } = await import("./athron-admin");
    const result = await getBoxWithStats("box-a");

    expect(result).not.toBeNull();
    expect(result?.memberCount).toBe(2);
    expect(result?.athleteCount).toBe(1);
    expect(result?.coachCount).toBe(1);
    expect(result?.classCount).toBe(1);
    expect(result?.reservationCount).toBe(2);
  });

  it("no consulta auth.admin.getUserById para usuarios de otro box (regresión de escaneo system-wide)", async () => {
    const { getBoxWithStats } = await import("./athron-admin");
    await getBoxWithStats("box-a");

    // Antes del fix, getBoxWithStats delegaba en getAllBoxesWithStats,
    // que itera getUserById por cada usuario de CADA box del sistema.
    expect(mockGetUserById).toHaveBeenCalledTimes(2);
    for (const call of mockGetUserById.mock.calls) {
      expect(call[0]).toMatch(/^user-a/);
    }
  });

  it("solo pide el resumen de suscripción del box solicitado, no de todos", async () => {
    const { getBoxWithStats } = await import("./athron-admin");
    await getBoxWithStats("box-a");

    expect(mockGetSubscriptionSummariesForBoxes).toHaveBeenCalledWith([
      "box-a",
    ]);
  });

  it("devuelve null si el box no existe", async () => {
    const { getBoxWithStats } = await import("./athron-admin");
    const result = await getBoxWithStats("box-inexistente");
    expect(result).toBeNull();
  });
});

describe("getAllBoxesWithStats (fix N+1 de Auth Admin API)", () => {
  beforeEach(() => {
    mockGetUserById.mockClear();
    mockListUsers.mockClear();
    mockGetSubscriptionSummariesForBoxes.mockClear();
  });

  it("nunca llama a getUserById (elimina el N+1 secuencial)", async () => {
    const { getAllBoxesWithStats } = await import("./athron-admin");
    await getAllBoxesWithStats();

    expect(mockGetUserById).not.toHaveBeenCalled();
  });

  it("resuelve el último acceso de cada box con un único barrido de listUsers, sin importar el número de boxes/usuarios", async () => {
    const { getAllBoxesWithStats } = await import("./athron-admin");
    await getAllBoxesWithStats();

    // 502 usuarios en total (2 + 500), muy por debajo de un solo perPage de
    // listUsers: una sola llamada paginada alcanza, en vez de 2 boxes * hasta
    // 50 getUserById secuenciales cada uno.
    expect(mockListUsers).toHaveBeenCalledTimes(1);
  });

  it("calcula lastAccess correctamente por box a partir de listUsers", async () => {
    const { getAllBoxesWithStats } = await import("./athron-admin");
    const result = await getAllBoxesWithStats();

    const boxA = result.find((b) => b.id === "box-a");
    const boxB = result.find((b) => b.id === "box-b");

    // box-a: user-a1 (2026-01-10) es más reciente que user-a2 (2026-01-05).
    expect(boxA?.lastAccess).toBe("2026-01-10T00:00:00Z");
    // box-b: algún user-b* con el día más alto generado (2026-01-09).
    expect(boxB?.lastAccess).toBe("2026-01-09T00:00:00Z");
  });

  it("mantiene los conteos por box sin cambios (mismo comportamiento funcional)", async () => {
    const { getAllBoxesWithStats } = await import("./athron-admin");
    const result = await getAllBoxesWithStats();

    const boxA = result.find((b) => b.id === "box-a");
    const boxB = result.find((b) => b.id === "box-b");

    expect(boxA).toMatchObject({
      memberCount: 2,
      athleteCount: 1,
      coachCount: 1,
      classCount: 1,
      reservationCount: 2,
    });
    expect(boxB).toMatchObject({
      memberCount: 500,
      athleteCount: 500,
      coachCount: 0,
      classCount: 50,
      reservationCount: 500,
    });
  });

  it("sigue paginando listUsers cuando hay más de una página de usuarios de Auth", async () => {
    // Fixture dedicado: 1000 usuarios en la página 1 (fuerza una página 2),
    // independiente del resto de los tests de este archivo.
    const bigPage = Array.from({ length: 1000 }, (_, i) => ({
      id: `big-${i}`,
      last_sign_in_at: "2026-02-01T00:00:00Z",
    }));
    mockListUsers.mockImplementationOnce(async () => ({
      data: { users: bigPage },
      error: null,
    }));
    mockListUsers.mockImplementationOnce(async () => ({
      data: { users: [] },
      error: null,
    }));

    const { getAllBoxesWithStats } = await import("./athron-admin");
    await getAllBoxesWithStats();

    expect(mockListUsers).toHaveBeenCalledTimes(2);
  });

  it("no falla el listado completo si listUsers devuelve un error (best-effort, igual que antes)", async () => {
    mockListUsers.mockImplementationOnce(async () => ({
      data: { users: [] },
      error: { message: "Auth API unavailable" },
    }));

    const { getAllBoxesWithStats } = await import("./athron-admin");
    const result = await getAllBoxesWithStats();

    // El listado de boxes y sus conteos se resuelven igual; solo lastAccess
    // queda sin datos, exactamente como cuando getUserById fallaba antes.
    expect(result).toHaveLength(2);
    expect(result.find((b) => b.id === "box-a")?.memberCount).toBe(2);
    expect(result.every((b) => b.lastAccess === null)).toBe(true);
  });
});
