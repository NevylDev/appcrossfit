import { cleanupAuthUsers } from "@/lib/box/deletion-auth";
import {
  mapPostgresDeletionError,
  validateBoxDeletionGuards,
  validateConfirmSlug,
} from "@/lib/box/deletion-guards";
import {
  finalizePublicFromJob,
  toPublicDeletionResult,
} from "@/lib/box/deletion-public";
import { captureStorageObjectPaths } from "@/lib/box/deletion-snapshot";
import { cleanupStoragePaths } from "@/lib/box/deletion-storage";
import type {
  BoxDeletionJobRow,
  BoxDeletionStatus,
  DeleteBoxResult,
} from "@/lib/box/deletion-types";
import {
  asStringArray,
  jobIsFullyComplete,
  normalizeJobRow,
} from "@/lib/box/deletion-types";
import { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

const JOB_TABLE = "box_deletion_jobs";

async function fetchJob(
  admin: AdminClient,
  operationId: string
): Promise<BoxDeletionJobRow | null> {
  const { data, error } = await admin
    .from(JOB_TABLE)
    .select("*")
    .eq("id", operationId)
    .maybeSingle();
  if (error || !data) return null;
  return normalizeJobRow(data as Record<string, unknown>);
}

async function findActiveJobForBox(
  admin: AdminClient,
  boxId: string
): Promise<BoxDeletionJobRow | null> {
  const { data, error } = await admin
    .from(JOB_TABLE)
    .select("*")
    .eq("box_id", boxId)
    .neq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return normalizeJobRow(data as Record<string, unknown>);
}

async function findLatestJobForBox(
  admin: AdminClient,
  boxId: string
): Promise<BoxDeletionJobRow | null> {
  const { data, error } = await admin
    .from(JOB_TABLE)
    .select("*")
    .eq("box_id", boxId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return normalizeJobRow(data as Record<string, unknown>);
}

/**
 * CAS: solo avanza si el status actual está en allowedFrom.
 */
async function casUpdateJob(
  admin: AdminClient,
  operationId: string,
  allowedFrom: BoxDeletionStatus[],
  patch: Record<string, unknown>
): Promise<BoxDeletionJobRow | null> {
  const { data, error } = await admin
    .from(JOB_TABLE)
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", operationId)
    .in("status", allowedFrom)
    .select("*")
    .maybeSingle();
  if (error || !data) return null;
  return normalizeJobRow(data as Record<string, unknown>);
}

async function createPendingJob(
  admin: AdminClient,
  input: {
    boxId: string;
    boxSlug: string;
    boxName: string;
    requestedByUserId: string | null;
    profileIds: string[];
    authUserIds: string[];
    storageObjectPaths: string[];
  }
): Promise<{ job: BoxDeletionJobRow | null; conflict: boolean }> {
  const { data, error } = await admin
    .from(JOB_TABLE)
    .insert({
      box_id: input.boxId,
      box_slug: input.boxSlug,
      box_name: input.boxName,
      requested_by_user_id: input.requestedByUserId,
      status: "pending",
      profile_ids: input.profileIds,
      auth_user_ids: input.authUserIds,
      storage_object_paths: input.storageObjectPaths,
      auth_failed_user_ids: input.authUserIds,
      storage_failed_paths: input.storageObjectPaths,
    })
    .select("*")
    .maybeSingle();

  if (error) {
    // Unique partial index: otro job activo ya existe
    const msg = (error.message ?? "").toLowerCase();
    if (
      msg.includes("uq_box_deletion_jobs_active_box") ||
      msg.includes("duplicate") ||
      error.code === "23505"
    ) {
      return { job: null, conflict: true };
    }
    throw new Error("No se pudo crear la operación de borrado");
  }

  if (!data) return { job: null, conflict: false };
  return {
    job: normalizeJobRow(data as Record<string, unknown>),
    conflict: false,
  };
}

async function runPostgresPhase(
  admin: AdminClient,
  operationId: string
): Promise<BoxDeletionJobRow> {
  const { data, error } = await admin.rpc("execute_box_deletion_postgres", {
    p_operation_id: operationId,
  });

  if (error) {
    const job = await fetchJob(admin, operationId);
    if (job?.status === "postgres_failed") return job;
    throw new Error(mapPostgresDeletionError(error.message));
  }

  if (data && typeof data === "object") {
    return normalizeJobRow(data as Record<string, unknown>);
  }

  const job = await fetchJob(admin, operationId);
  if (!job) throw new Error("Operación de borrado no encontrada");
  return job;
}

async function runCleanupPhases(
  admin: AdminClient,
  job: BoxDeletionJobRow,
  options?: { retryOnlyPending?: boolean }
): Promise<BoxDeletionJobRow> {
  if (!job.postgres_completed_at && job.status !== "postgres_completed") {
    return job;
  }

  // Reclamar fase de cleanup (CAS). cleanup_in_progress también es reclamable
  // para reintentos idempotentes si un worker murió a mitad.
  const claimed = await casUpdateJob(
    admin,
    job.id,
    ["postgres_completed", "cleanup_partial", "cleanup_in_progress"],
    { status: "cleanup_in_progress" }
  );

  if (!claimed) {
    // Otra ejecución ya avanzó el job (p.ej. completed) o lo tiene en curso.
    const latest = await fetchJob(admin, job.id);
    return latest ?? job;
  }

  const storagePending = options?.retryOnlyPending
    ? claimed.storage_failed_paths
    : claimed.storage_failed_paths.length > 0
      ? claimed.storage_failed_paths
      : claimed.storage_object_paths;

  const authPending = options?.retryOnlyPending
    ? claimed.auth_failed_user_ids
    : claimed.auth_failed_user_ids.length > 0
      ? claimed.auth_failed_user_ids
      : claimed.auth_user_ids;

  const storageResult = await cleanupStoragePaths(admin, storagePending);
  const authResult = await cleanupAuthUsers(admin, authPending);

  const now = new Date().toISOString();
  const storageDone = storageResult.allSucceeded;
  const authDone = authResult.allSucceeded;

  const nextPatch: Record<string, unknown> = {
    storage_failed_paths: storageResult.remainingFailedPaths,
    auth_failed_user_ids: authResult.remainingFailedUserIds,
    storage_attempts: claimed.storage_attempts + 1,
    auth_attempts: claimed.auth_attempts + 1,
  };

  if (storageDone) {
    nextPatch.storage_completed_at = claimed.storage_completed_at ?? now;
  }
  if (authDone) {
    nextPatch.auth_completed_at = claimed.auth_completed_at ?? now;
  }

  const preview = {
    postgres_completed_at: claimed.postgres_completed_at,
    storage_completed_at: (nextPatch.storage_completed_at as string | null) ??
      claimed.storage_completed_at,
    auth_completed_at:
      (nextPatch.auth_completed_at as string | null) ?? claimed.auth_completed_at,
    storage_failed_paths: storageResult.remainingFailedPaths,
    auth_failed_user_ids: authResult.remainingFailedUserIds,
  };

  if (jobIsFullyComplete(preview)) {
    nextPatch.status = "completed";
    nextPatch.completed_at = now;
    nextPatch.last_error = null;
  } else {
    nextPatch.status = "cleanup_partial";
  }

  const updated = await casUpdateJob(
    admin,
    claimed.id,
    ["cleanup_in_progress"],
    nextPatch
  );

  return updated ?? (await fetchJob(admin, claimed.id)) ?? claimed;
}

async function orchestrateFromJob(
  admin: AdminClient,
  job: BoxDeletionJobRow
): Promise<DeleteBoxResult> {
  let current = job;

  try {
    if (
      current.status === "pending" ||
      current.status === "postgres_failed"
    ) {
      current = await runPostgresPhase(admin, current.id);
    }

    if (current.status === "postgres_failed") {
      return {
        ok: false,
        error: mapPostgresDeletionError(current.last_error),
        ...toPublicDeletionResult(
          current,
          mapPostgresDeletionError(current.last_error)
        ),
      };
    }

    if (
      current.postgres_completed_at ||
      current.status === "postgres_completed" ||
      current.status === "cleanup_partial" ||
      current.status === "cleanup_in_progress"
    ) {
      current = await runCleanupPhases(admin, current);
    }

    if (
      current.status === "completed" ||
      current.status === "cleanup_partial" ||
      current.status === "cleanup_in_progress"
    ) {
      return { ok: true, ...finalizePublicFromJob(current) };
    }

    return {
      ok: false,
      error: "La operación de borrado no pudo completarse",
      ...finalizePublicFromJob(current),
    };
  } catch (err) {
    const safe =
      err instanceof Error
        ? mapPostgresDeletionError(err.message)
        : "La operación de borrado no pudo completarse";
    const latest = await fetchJob(admin, job.id);
    if (latest) {
      return {
        ok: false,
        error: safe,
        ...toPublicDeletionResult(latest, safe),
      };
    }
    return { ok: false, error: safe };
  }
}

export type DeleteBoxOptions = {
  requestedByUserId?: string | null;
};

/**
 * Crea (o reutiliza) un box_deletion_job, ejecuta RPC Postgres y limpia Storage/Auth.
 * Reintentos posteriores: retryBoxDeletionByOperationId(operation_id).
 */
export async function deleteBoxPermanently(
  boxId: string,
  confirmSlug: string,
  options: DeleteBoxOptions = {}
): Promise<DeleteBoxResult> {
  const admin = createAdminClient();

  const existing = await findActiveJobForBox(admin, boxId);
  if (existing) {
    // Reutiliza operation_id activo de forma segura (no crea otro job).
    if (existing.box_slug) {
      const slugErr = validateConfirmSlug(existing.box_slug, confirmSlug);
      if (slugErr) return { ok: false, error: slugErr };
    }
    return orchestrateFromJob(admin, existing);
  }

  const { data: box, error: boxErr } = await admin
    .from("boxes")
    .select("id, slug, name, status")
    .eq("id", boxId)
    .single();

  if (boxErr || !box) {
    return { ok: false, error: "Box no encontrado" };
  }

  const slugErr = validateConfirmSlug(box.slug, confirmSlug);
  if (slugErr) return { ok: false, error: slugErr };

  const { data: profiles } = await admin
    .from("profiles")
    .select("id, user_id, is_super_admin")
    .eq("box_id", boxId);

  const guardErr = validateBoxDeletionGuards(box, profiles ?? []);
  if (guardErr) return { ok: false, error: guardErr };

  const profileIds = (profiles ?? []).map((p) => p.id);
  const authUserIds = Array.from(
    new Set((profiles ?? []).map((p) => p.user_id).filter(Boolean))
  );

  // Snapshot ANTES de borrar cualquier dato
  const storageObjectPaths = await captureStorageObjectPaths(
    admin,
    boxId,
    authUserIds
  );

  let created: BoxDeletionJobRow | null = null;
  try {
    const insertResult = await createPendingJob(admin, {
      boxId,
      boxSlug: box.slug,
      boxName: box.name,
      requestedByUserId: options.requestedByUserId ?? null,
      profileIds,
      authUserIds,
      storageObjectPaths,
    });

    if (insertResult.conflict) {
      const raced = await findActiveJobForBox(admin, boxId);
      if (raced) return orchestrateFromJob(admin, raced);
      // La otra solicitud pudo haber terminado (completed) antes de este lookup.
      const latest = await findLatestJobForBox(admin, boxId);
      if (latest?.status === "completed") {
        return { ok: true, ...finalizePublicFromJob(latest) };
      }
      if (latest) return orchestrateFromJob(admin, latest);
      return {
        ok: false,
        error: "Operación de borrado en conflicto. Reintenta.",
      };
    }
    created = insertResult.job;
  } catch {
    return { ok: false, error: "No se pudo crear la operación de borrado" };
  }

  if (!created) {
    return { ok: false, error: "No se pudo crear la operación de borrado" };
  }

  return orchestrateFromJob(admin, created);
}

/**
 * Reintento server-side exclusivamente por operation_id.
 * Solo reintenta storage_failed_paths y auth_failed_user_ids pendientes.
 */
export async function retryBoxDeletionByOperationId(
  operationId: string
): Promise<DeleteBoxResult> {
  const admin = createAdminClient();
  const job = await fetchJob(admin, operationId);

  if (!job) {
    return { ok: false, error: "Operación de borrado no encontrada" };
  }

  if (job.status === "completed") {
    return { ok: true, ...finalizePublicFromJob(job) };
  }

  let current = job;

  if (
    current.status === "pending" ||
    current.status === "postgres_failed"
  ) {
    current = await runPostgresPhase(admin, current.id);
    if (current.status === "postgres_failed") {
      return {
        ok: false,
        error: mapPostgresDeletionError(current.last_error),
        ...toPublicDeletionResult(
          current,
          mapPostgresDeletionError(current.last_error)
        ),
      };
    }
  }

  if (
    current.postgres_completed_at ||
    current.status === "postgres_completed" ||
    current.status === "cleanup_partial" ||
    current.status === "cleanup_in_progress"
  ) {
    current = await runCleanupPhases(admin, current, {
      retryOnlyPending: true,
    });
  }

  if (current.status === "completed" || current.status === "cleanup_partial") {
    return { ok: true, ...finalizePublicFromJob(current) };
  }

  return {
    ok: false,
    error: "La operación de borrado no pudo completarse",
    ...finalizePublicFromJob(current),
  };
}

/** Respuesta pública del endpoint de borrado / reintento. */
export type BoxDeletionApiResponse = {
  success: boolean;
  status?: BoxDeletionStatus;
  operationId?: string;
  pendingAuthCount: number;
  pendingStorageCount: number;
  requiresCleanupRetry: boolean;
  deletedUsers?: number;
  deletedProfiles?: number;
  message?: string | null;
  error?: string;
};

export function toDeleteApiResponse(result: DeleteBoxResult): BoxDeletionApiResponse {
  const pendingAuthCount = result.pending_auth ?? 0;
  const pendingStorageCount = result.pending_storage ?? 0;
  const status = result.status;
  const requiresCleanupRetry =
    status === "cleanup_partial" ||
    pendingAuthCount > 0 ||
    pendingStorageCount > 0;

  if (!result.ok) {
    return {
      success: false,
      status,
      operationId: result.operation_id,
      pendingAuthCount,
      pendingStorageCount,
      requiresCleanupRetry,
      error: result.error,
      message: result.message ?? result.error,
    };
  }

  return {
    // success:true indica que PostgreSQL ya terminó (o el job ya estaba completed).
    // cleanup_partial NO es un éxito “normal”: la UI debe mirar status/requiresCleanupRetry.
    success: true,
    status: result.status,
    operationId: result.operation_id,
    pendingAuthCount,
    pendingStorageCount,
    requiresCleanupRetry,
    deletedUsers: result.deleted_users,
    deletedProfiles: result.deleted_profiles,
    message: result.message,
  };
}

/** @deprecated Prefer toDeleteApiResponse */
export function toLegacyDeleteResponse(result: DeleteBoxResult) {
  return toDeleteApiResponse(result);
}

export function parseJobJsonArrays(job: {
  profile_ids?: unknown;
  auth_user_ids?: unknown;
  storage_object_paths?: unknown;
}) {
  return {
    profileIds: asStringArray(job.profile_ids),
    authUserIds: asStringArray(job.auth_user_ids),
    storagePaths: asStringArray(job.storage_object_paths),
  };
}
