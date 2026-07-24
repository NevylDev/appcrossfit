import type {
  BoxDeletionJobRow,
  BoxDeletionPublicResult,
  BoxDeletionStatus,
} from "@/lib/box/deletion-types";
import { jobIsFullyComplete } from "@/lib/box/deletion-types";

export function toPublicDeletionResult(
  job: BoxDeletionJobRow,
  message: string | null = null
): BoxDeletionPublicResult {
  return {
    operation_id: job.id,
    status: job.status,
    pending_storage: job.storage_failed_paths.length,
    pending_auth: job.auth_failed_user_ids.length,
    deleted_users: job.auth_user_ids.length,
    deleted_profiles: job.profile_ids.length,
    message,
  };
}

export function publicMessageForStatus(
  status: BoxDeletionStatus,
  pendingStorage: number,
  pendingAuth: number
): string | null {
  if (status === "completed") {
    return "Box eliminado permanentemente";
  }
  if (status === "cleanup_partial" || pendingStorage > 0 || pendingAuth > 0) {
    return "Box eliminado en base de datos. Queda limpieza pendiente de archivos o cuentas.";
  }
  if (status === "postgres_failed") {
    return "No se pudo completar el borrado en base de datos. Reintenta más tarde.";
  }
  if (status === "postgres_in_progress" || status === "cleanup_in_progress") {
    return "Operación de borrado en curso";
  }
  return null;
}

export function finalizePublicFromJob(
  job: BoxDeletionJobRow
): BoxDeletionPublicResult {
  const message = publicMessageForStatus(
    job.status,
    job.storage_failed_paths.length,
    job.auth_failed_user_ids.length
  );
  return toPublicDeletionResult(job, message);
}

export function assertJobCompleteSemantics(job: BoxDeletionJobRow): boolean {
  if (job.status !== "completed") return !jobIsFullyComplete(job);
  return jobIsFullyComplete(job);
}
