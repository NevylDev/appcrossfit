import { describe, expect, it } from "vitest";

import {
  mapPostgresDeletionError,
  validateBoxDeletionGuards,
  validateConfirmSlug,
} from "@/lib/box/deletion-guards";
import {
  finalizePublicFromJob,
  toPublicDeletionResult,
} from "@/lib/box/deletion-public";
import { toDeleteApiResponse } from "@/lib/box/delete-box";
import {
  isAuthUserNotFoundError,
  cleanupAuthUsers,
} from "@/lib/box/deletion-auth";
import { cleanupStoragePaths } from "@/lib/box/deletion-storage";
import {
  decodeStorageRef,
  encodeStorageRef,
  isStorageNotFoundError,
} from "@/lib/box/deletion-snapshot";
import {
  jobIsFullyComplete,
  type BoxDeletionJobRow,
} from "@/lib/box/deletion-types";
import { APP_CONFIG } from "@/lib/config/app-config";

function baseJob(over: Partial<BoxDeletionJobRow> = {}): BoxDeletionJobRow {
  return {
    id: "op-1",
    box_id: "box-1",
    box_slug: "mi-box",
    box_name: "Mi Box",
    requested_by_user_id: "admin-1",
    status: "pending",
    profile_ids: ["p1"],
    auth_user_ids: ["u1", "u2"],
    storage_object_paths: ["avatars:u1/avatar.jpg"],
    auth_failed_user_ids: ["u1", "u2"],
    storage_failed_paths: ["avatars:u1/avatar.jpg"],
    postgres_attempts: 0,
    storage_attempts: 0,
    auth_attempts: 0,
    postgres_completed_at: null,
    storage_completed_at: null,
    auth_completed_at: null,
    completed_at: null,
    last_error: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...over,
  };
}

describe("deletion guards", () => {
  it("bloquea confirmSlug incorrecto", () => {
    expect(validateConfirmSlug("mi-box", "otro")).toMatch(/no coincide/i);
    expect(validateConfirmSlug("mi-box", "  MI-BOX  ")).toBeNull();
  });

  it("bloquea box demo", () => {
    expect(
      validateBoxDeletionGuards(
        { slug: APP_CONFIG.DEFAULT_BOX_SLUG, status: "inactive" },
        []
      )
    ).toMatch(/demo/i);
  });

  it("bloquea box activo", () => {
    expect(
      validateBoxDeletionGuards({ slug: "otro", status: "active" }, [])
    ).toMatch(/Desactiva/i);
  });

  it("bloquea perfiles super admin", () => {
    expect(
      validateBoxDeletionGuards(
        { slug: "otro", status: "inactive" },
        [{ is_super_admin: true }]
      )
    ).toMatch(/super admin/i);
  });
});

describe("respuesta pública sanitizada", () => {
  it("no expone profile_ids, auth_user_ids, paths ni last_error", () => {
    const job = baseJob({
      last_error: "relation X does not exist — SQLSTATE 42P01",
      status: "cleanup_partial",
      postgres_completed_at: "2026-01-01T00:00:00Z",
    });
    const pub = toPublicDeletionResult(job, "msg");
    const keys = Object.keys(pub);
    expect(keys).not.toContain("profile_ids");
    expect(keys).not.toContain("auth_user_ids");
    expect(keys).not.toContain("storage_object_paths");
    expect(keys).not.toContain("last_error");
    expect(JSON.stringify(pub)).not.toContain("SQLSTATE");
    expect(JSON.stringify(pub)).not.toContain("u1/avatar");
  });

  it("completed solo cuando no hay pendientes", () => {
    expect(
      jobIsFullyComplete({
        postgres_completed_at: "t",
        storage_completed_at: "t",
        auth_completed_at: "t",
        storage_failed_paths: [],
        auth_failed_user_ids: [],
      })
    ).toBe(true);

    expect(
      jobIsFullyComplete({
        postgres_completed_at: "t",
        storage_completed_at: "t",
        auth_completed_at: "t",
        storage_failed_paths: ["avatars:x"],
        auth_failed_user_ids: [],
      })
    ).toBe(false);

    const done = finalizePublicFromJob(
      baseJob({
        status: "completed",
        postgres_completed_at: "t",
        storage_completed_at: "t",
        auth_completed_at: "t",
        storage_failed_paths: [],
        auth_failed_user_ids: [],
      })
    );
    expect(done.status).toBe("completed");
    expect(done.pending_storage).toBe(0);
    expect(done.pending_auth).toBe(0);
  });

  it("mapea errores SQL a mensajes seguros", () => {
    expect(mapPostgresDeletionError("BOX_DELETION_DEMO_BLOCKED")).not.toMatch(
      /BOX_DELETION/
    );
    expect(mapPostgresDeletionError("permission denied for table")).toMatch(
      /No se pudo completar/
    );
  });

  it("contrato API: cleanup_partial no se oculta como éxito normal", () => {
    const job = baseJob({
      status: "cleanup_partial",
      postgres_completed_at: "t",
      storage_failed_paths: ["avatars:x"],
      auth_failed_user_ids: ["u1"],
    });
    const api = toDeleteApiResponse({
      ok: true,
      ...toPublicDeletionResult(job, "partial"),
    });
    expect(api.success).toBe(true);
    expect(api.status).toBe("cleanup_partial");
    expect(api.operationId).toBe("op-1");
    expect(api.pendingAuthCount).toBe(1);
    expect(api.pendingStorageCount).toBe(1);
    expect(api.requiresCleanupRetry).toBe(true);
    expect(JSON.stringify(api)).not.toContain("avatars:x");
    expect(JSON.stringify(api)).not.toContain("u1");
  });
});

describe("storage cleanup idempotente", () => {
  it("trata not found como éxito y conserva solo errores reales", async () => {
    const removed: string[] = [];
    const admin = {
      storage: {
        from: () => ({
          remove: async (paths: string[]) => {
            removed.push(...paths);
            if (paths[0]?.includes("fail")) {
              return { error: { message: "AccessDenied" } };
            }
            if (paths[0]?.includes("gone")) {
              return { error: { message: "Object not found" } };
            }
            return { error: null };
          },
        }),
      },
    };

    const result = await cleanupStoragePaths(admin as never, [
      encodeStorageRef("avatars", "ok/a.jpg"),
      encodeStorageRef("avatars", "gone/a.jpg"),
      encodeStorageRef("avatars", "fail/a.jpg"),
    ]);

    expect(result.remainingFailedPaths).toEqual([
      encodeStorageRef("avatars", "fail/a.jpg"),
    ]);
    expect(result.allSucceeded).toBe(false);
    expect(isStorageNotFoundError("Object not found")).toBe(true);
    expect(isStorageNotFoundError("Bucket not found")).toBe(false);
    expect(decodeStorageRef("avatars:u1/x")).toEqual({
      bucket: "avatars",
      path: "u1/x",
    });
  });
});

describe("auth cleanup", () => {
  it("intenta todos los usuarios y no corta en el primer error", async () => {
    const attempted: string[] = [];
    const admin = {
      auth: {
        admin: {
          deleteUser: async (id: string) => {
            attempted.push(id);
            if (id === "u1") return { error: { message: "rate limit", status: 429 } };
            if (id === "u2") return { error: { message: "User not found", status: 404 } };
            return { error: null };
          },
        },
      },
    };

    const result = await cleanupAuthUsers(admin as never, ["u1", "u2", "u3"]);
    expect(attempted).toEqual(["u1", "u2", "u3"]);
    expect(result.remainingFailedUserIds).toEqual(["u1"]);
    expect(isAuthUserNotFoundError({ message: "User not found", status: 404 })).toBe(
      true
    );
  });

  it("usuario Auth no encontrado = éxito", async () => {
    const admin = {
      auth: {
        admin: {
          deleteUser: async () => ({
            error: { message: "User not found", status: 404 },
          }),
        },
      },
    };
    const result = await cleanupAuthUsers(admin as never, ["orphan"]);
    expect(result.allSucceeded).toBe(true);
    expect(result.remainingFailedUserIds).toEqual([]);
  });
});

describe("reintento solo de pendientes", () => {
  it("cleanupStoragePaths solo recibe las rutas fallidas", async () => {
    const seen: string[] = [];
    const admin = {
      storage: {
        from: () => ({
          remove: async (paths: string[]) => {
            seen.push(...paths);
            return { error: null };
          },
        }),
      },
    };
    const pending = [encodeStorageRef("avatars", "only-this.jpg")];
    await cleanupStoragePaths(admin as never, pending);
    expect(seen).toEqual(["only-this.jpg"]);
  });
});
