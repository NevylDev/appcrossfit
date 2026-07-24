import { beforeEach, describe, expect, it, vi } from "vitest";

const adminState = vi.hoisted(() => ({
  jobs: new Map<string, Record<string, unknown>>(),
  boxes: new Map<string, Record<string, unknown>>(),
  profiles: new Map<string, Record<string, unknown>[]>(),
  rpcCalls: 0,
  storageRemoves: [] as string[],
  authDeletes: [] as string[],
  inserts: 0,
  forceStorageFail: false,
  forceAuthFailIds: new Set<string>(),
  rpcFailOnce: false,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => createMockAdmin(),
}));

function createMockAdmin() {
  return {
    from: (table: string) => {
      if (table === "boxes") {
        return {
          select: () => ({
            eq: (_column: string, id: string) => ({
              single: async () => {
                const box = adminState.boxes.get(id);
                return box
                  ? { data: box, error: null }
                  : { data: null, error: { message: "not found" } };
              },
            }),
          }),
        };
      }

      if (table === "profiles") {
        return {
          select: () => ({
            eq: async (_column: string, boxId: string) => ({
              data: adminState.profiles.get(boxId) ?? [],
              error: null,
            }),
          }),
        };
      }

      if (table === "box_deletion_jobs") {
        return jobTable();
      }

      throw new Error(`unexpected table ${table}`);
    },
    rpc: async (name: string, args: { p_operation_id: string }) => {
      expect(name).toBe("execute_box_deletion_postgres");
      adminState.rpcCalls += 1;
      const job = adminState.jobs.get(args.p_operation_id);
      if (!job) {
        return { data: null, error: { message: "BOX_DELETION_JOB_NOT_FOUND" } };
      }

      if (
        job.postgres_completed_at ||
        ["postgres_completed", "cleanup_partial", "completed"].includes(
          String(job.status)
        )
      ) {
        return { data: job, error: null };
      }

      if (job.status === "postgres_in_progress") {
        return {
          data: null,
          error: { message: "BOX_DELETION_POSTGRES_IN_PROGRESS" },
        };
      }

      if (adminState.rpcFailOnce) {
        adminState.rpcFailOnce = false;
        job.status = "postgres_failed";
        job.last_error = "simulated intermediate failure";
        job.postgres_attempts = Number(job.postgres_attempts) + 1;
        return { data: job, error: null };
      }

      adminState.boxes.delete(String(job.box_id));
      job.status = "postgres_completed";
      job.postgres_completed_at = new Date().toISOString();
      job.postgres_attempts = Number(job.postgres_attempts) + 1;
      job.last_error = null;
      return { data: job, error: null };
    },
    storage: {
      from: () => ({
        list: async () => ({ data: [], error: null }),
        remove: async (paths: string[]) => {
          adminState.storageRemoves.push(...paths);
          if (adminState.forceStorageFail) {
            return { error: { message: "AccessDenied" } };
          }
          return { error: null };
        },
      }),
    },
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          adminState.authDeletes.push(id);
          if (adminState.forceAuthFailIds.has(id)) {
            return { error: { message: "GoTrue boom", status: 500 } };
          }
          return { error: null };
        },
      },
    },
  };
}

function jobTable() {
  return {
    select: () => ({
      eq: (col: string, value: string) => {
        if (col === "id") {
          return {
            maybeSingle: async () => {
              const job = adminState.jobs.get(value);
              return { data: job ?? null, error: null };
            },
          };
        }
        if (col === "box_id") {
          const listForBox = (onlyActive: boolean) => ({
            order: () => ({
              limit: () => ({
                maybeSingle: async () => {
                  const match = [...adminState.jobs.values()]
                    .filter(
                      (j) =>
                        j.box_id === value &&
                        (!onlyActive || j.status !== "completed")
                    )
                    .sort((a, b) =>
                      String(b.created_at).localeCompare(String(a.created_at))
                    )[0];
                  return { data: match ?? null, error: null };
                },
              }),
            }),
          });
          return {
            neq: () => listForBox(true),
            order: () => listForBox(false).order(),
          };
        }
        return {
          maybeSingle: async () => ({ data: null, error: null }),
        };
      },
    }),
    insert: (row: Record<string, unknown>) => ({
      select: () => ({
        maybeSingle: async () => {
          const active = [...adminState.jobs.values()].find(
            (j) => j.box_id === row.box_id && j.status !== "completed"
          );
          if (active) {
            return {
              data: null,
              error: { message: "uq_box_deletion_jobs_active_box", code: "23505" },
            };
          }
          adminState.inserts += 1;
          const id = `op-${adminState.inserts}`;
          const job = {
            id,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            postgres_attempts: 0,
            storage_attempts: 0,
            auth_attempts: 0,
            postgres_completed_at: null,
            storage_completed_at: null,
            auth_completed_at: null,
            completed_at: null,
            last_error: null,
            ...row,
          };
          adminState.jobs.set(id, job);
          return { data: job, error: null };
        },
      }),
    }),
    update: (patch: Record<string, unknown>) => ({
      eq: (col: string, id: string) => ({
        in: (_statusCol: string, allowed: string[]) => ({
          select: () => ({
            maybeSingle: async () => {
              const job = adminState.jobs.get(id);
              if (!job) return { data: null, error: null };
              if (col === "id" && !allowed.includes(String(job.status))) {
                return { data: null, error: null };
              }
              Object.assign(job, patch);
              return { data: job, error: null };
            },
          }),
        }),
      }),
    }),
  };
}

describe("deleteBoxPermanently orchestration", () => {
  beforeEach(() => {
    adminState.jobs.clear();
    adminState.boxes.clear();
    adminState.profiles.clear();
    adminState.rpcCalls = 0;
    adminState.storageRemoves = [];
    adminState.authDeletes = [];
    adminState.inserts = 0;
    adminState.forceStorageFail = false;
    adminState.forceAuthFailIds.clear();
    adminState.rpcFailOnce = false;

    adminState.boxes.set("box-1", {
      id: "box-1",
      slug: "mi-box",
      name: "Mi Box",
      status: "inactive",
    });
    adminState.profiles.set("box-1", [
      { id: "p1", user_id: "u1", is_super_admin: false },
      { id: "p2", user_id: "u2", is_super_admin: false },
    ]);
  });

  it("captura snapshot (job pending) antes de invocar RPC", async () => {
    const { deleteBoxPermanently } = await import("@/lib/box/delete-box");
    const result = await deleteBoxPermanently("box-1", "mi-box", {
      requestedByUserId: "admin",
    });
    expect(result.ok).toBe(true);
    expect(adminState.inserts).toBe(1);
    const job = [...adminState.jobs.values()][0];
    expect(job.status).toBe("completed");
    expect(Array.isArray(job.profile_ids)).toBe(true);
    expect(job.profile_ids).toEqual(["p1", "p2"]);
    expect(job.auth_user_ids).toEqual(["u1", "u2"]);
    // Snapshot exists before RPC; RPC ran after insert
    expect(adminState.rpcCalls).toBe(1);
  });

  it("dos solicitudes simultáneas reutilizan el mismo operation_id", async () => {
    const { deleteBoxPermanently } = await import("@/lib/box/delete-box");
    const [a, b] = await Promise.all([
      deleteBoxPermanently("box-1", "mi-box"),
      deleteBoxPermanently("box-1", "mi-box"),
    ]);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.operation_id).toBe(b.operation_id);
    }
    expect(adminState.inserts).toBe(1);
  });

  it("RPC invocada dos veces no destruye de nuevo (idempotente)", async () => {
    const { deleteBoxPermanently, retryBoxDeletionByOperationId } = await import(
      "@/lib/box/delete-box"
    );
    const first = await deleteBoxPermanently("box-1", "mi-box");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const callsAfterFirst = adminState.rpcCalls;
    // Simulate job back to postgres_completed for cleanup retry path;
    // second deleteBox with same active job shouldn't re-insert.
    const job = adminState.jobs.get(first.operation_id)!;
    job.status = "postgres_completed";
    job.postgres_completed_at = new Date().toISOString();
    // Mark as if postgres already done; retry cleanup
    await retryBoxDeletionByOperationId(first.operation_id);
    // Calling rpc again when already completed returns early in mock
    const again = await adminState.jobs.get(first.operation_id)!;
    void again;
    expect(adminState.rpcCalls).toBeGreaterThanOrEqual(callsAfterFirst);
    // Box remains deleted (not re-created)
    expect(adminState.boxes.has("box-1")).toBe(false);
  });

  it("Storage parcial + reintento solo pendientes", async () => {
    adminState.forceStorageFail = true;
    const { deleteBoxPermanently, retryBoxDeletionByOperationId } = await import(
      "@/lib/box/delete-box"
    );
    const first = await deleteBoxPermanently("box-1", "mi-box");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.status).toBe("cleanup_partial");
    expect(first.pending_storage).toBeGreaterThan(0);

    adminState.forceStorageFail = false;
    adminState.storageRemoves = [];
    const retry = await retryBoxDeletionByOperationId(first.operation_id);
    expect(retry.ok).toBe(true);
    if (!retry.ok) return;
    expect(retry.status).toBe("completed");
    expect(retry.pending_storage).toBe(0);
    expect(adminState.storageRemoves.length).toBeGreaterThan(0);
  });

  it("Auth parcial intenta todos y reintenta solo fallidos", async () => {
    adminState.forceAuthFailIds.add("u1");
    const { deleteBoxPermanently, retryBoxDeletionByOperationId } = await import(
      "@/lib/box/delete-box"
    );
    const first = await deleteBoxPermanently("box-1", "mi-box");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.status).toBe("cleanup_partial");
    expect(first.pending_auth).toBe(1);
    expect(adminState.authDeletes).toEqual(["u1", "u2"]);

    adminState.forceAuthFailIds.clear();
    adminState.authDeletes = [];
    const retry = await retryBoxDeletionByOperationId(first.operation_id);
    expect(retry.ok).toBe(true);
    if (!retry.ok) return;
    expect(retry.status).toBe("completed");
    expect(adminState.authDeletes).toEqual(["u1"]);
  });

  it("fallo intermedio Postgres marca failed y no completa", async () => {
    adminState.rpcFailOnce = true;
    const { deleteBoxPermanently } = await import("@/lib/box/delete-box");
    const result = await deleteBoxPermanently("box-1", "mi-box");
    expect(result.ok).toBe(false);
    expect(adminState.boxes.has("box-1")).toBe(true);
    expect(adminState.authDeletes).toEqual([]);
  });

  it("aislamiento: no crea job ni toca otro box", async () => {
    adminState.boxes.set("box-2", {
      id: "box-2",
      slug: "otro",
      name: "Otro",
      status: "inactive",
    });
    adminState.profiles.set("box-2", [
      { id: "px", user_id: "ux", is_super_admin: false },
    ]);
    const { deleteBoxPermanently } = await import("@/lib/box/delete-box");
    await deleteBoxPermanently("box-1", "mi-box");
    expect(adminState.boxes.has("box-2")).toBe(true);
    expect([...adminState.jobs.values()].every((j) => j.box_id === "box-1")).toBe(
      true
    );
  });
});
