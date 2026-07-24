import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth/super-admin-api", () => ({
  requireSuperAdminApi: vi.fn(),
}));

vi.mock("@/lib/box/delete-box", () => ({
  deleteBoxPermanently: vi.fn(),
  retryBoxDeletionByOperationId: vi.fn(),
  toDeleteApiResponse: vi.fn((result: {
    ok: boolean;
    error?: string;
    operation_id?: string;
    status?: string;
    pending_storage?: number;
    pending_auth?: number;
    deleted_users?: number;
    deleted_profiles?: number;
    message?: string | null;
  }) => {
    const pendingAuthCount = result.pending_auth ?? 0;
    const pendingStorageCount = result.pending_storage ?? 0;
    const requiresCleanupRetry =
      result.status === "cleanup_partial" ||
      pendingAuthCount > 0 ||
      pendingStorageCount > 0;
    if (!result.ok) {
      return {
        success: false,
        error: result.error,
        operationId: result.operation_id,
        status: result.status,
        pendingAuthCount,
        pendingStorageCount,
        requiresCleanupRetry,
      };
    }
    return {
      success: true,
      operationId: result.operation_id,
      status: result.status,
      pendingAuthCount,
      pendingStorageCount,
      requiresCleanupRetry,
      deletedUsers: result.deleted_users,
      deletedProfiles: result.deleted_profiles,
      message: result.message,
    };
  }),
}));

vi.mock("@/lib/security/rate-limit", () => ({
  rateLimitOrNull: () => null,
}));

describe("box deletion API authorization", () => {
  it("DELETE exige super admin", async () => {
    const { requireSuperAdminApi } = await import("@/lib/auth/super-admin-api");
    vi.mocked(requireSuperAdminApi).mockResolvedValue({
      error: new Response(JSON.stringify({ error: "Acceso denegado" }), {
        status: 403,
      }) as never,
    });

    const { DELETE } = await import(
      "@/app/api/admin-athron/boxes/[id]/route"
    );
    const req = new NextRequest("http://localhost/api/admin-athron/boxes/x", {
      method: "DELETE",
      body: JSON.stringify({ confirmSlug: "x" }),
    });
    const res = await DELETE(req, { params: Promise.resolve({ id: "x" }) });
    expect(res.status).toBe(403);
  });

  it("retry exige super admin y usa operation_id", async () => {
    const { requireSuperAdminApi } = await import("@/lib/auth/super-admin-api");
    const { retryBoxDeletionByOperationId } = await import("@/lib/box/delete-box");

    vi.mocked(requireSuperAdminApi).mockResolvedValue({
      ok: true,
      userId: "admin-1",
    });
    vi.mocked(retryBoxDeletionByOperationId).mockResolvedValue({
      ok: true,
      operation_id: "op-99",
      status: "completed",
      pending_storage: 0,
      pending_auth: 0,
      deleted_users: 1,
      deleted_profiles: 1,
      message: "ok",
    });

    const { POST } = await import(
      "@/app/api/admin-athron/boxes/deletion-jobs/[operationId]/retry/route"
    );
    const req = new NextRequest(
      "http://localhost/api/admin-athron/boxes/deletion-jobs/op-99/retry",
      { method: "POST" }
    );
    const res = await POST(req, {
      params: Promise.resolve({ operationId: "op-99" }),
    });
    expect(res.status).toBe(200);
    expect(retryBoxDeletionByOperationId).toHaveBeenCalledWith("op-99");
  });

  it("retry rechaza sin super admin", async () => {
    const { requireSuperAdminApi } = await import("@/lib/auth/super-admin-api");
    vi.mocked(requireSuperAdminApi).mockResolvedValue({
      error: new Response(JSON.stringify({ error: "No autorizado" }), {
        status: 401,
      }) as never,
    });

    const { POST } = await import(
      "@/app/api/admin-athron/boxes/deletion-jobs/[operationId]/retry/route"
    );
    const req = new NextRequest(
      "http://localhost/api/admin-athron/boxes/deletion-jobs/op-1/retry",
      { method: "POST" }
    );
    const res = await POST(req, {
      params: Promise.resolve({ operationId: "op-1" }),
    });
    expect(res.status).toBe(401);
  });
});
