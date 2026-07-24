export const BOX_DELETION_STATUSES = [
  "pending",
  "postgres_in_progress",
  "postgres_failed",
  "postgres_completed",
  "cleanup_in_progress",
  "cleanup_partial",
  "completed",
] as const;

export type BoxDeletionStatus = (typeof BOX_DELETION_STATUSES)[number];

export type BoxDeletionJobRow = {
  id: string;
  box_id: string;
  box_slug: string | null;
  box_name: string | null;
  requested_by_user_id: string | null;
  status: BoxDeletionStatus;
  profile_ids: string[];
  auth_user_ids: string[];
  storage_object_paths: string[];
  auth_failed_user_ids: string[];
  storage_failed_paths: string[];
  postgres_attempts: number;
  storage_attempts: number;
  auth_attempts: number;
  postgres_completed_at: string | null;
  storage_completed_at: string | null;
  auth_completed_at: string | null;
  completed_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

/** Respuesta pública sanitizada (sin IDs sensibles ni errores crudos). */
export type BoxDeletionPublicResult = {
  operation_id: string;
  status: BoxDeletionStatus;
  pending_storage: number;
  pending_auth: number;
  deleted_users: number;
  deleted_profiles: number;
  /** Mensaje seguro para UI; nunca SQL/GoTrue crudo. */
  message: string | null;
};

export type DeleteBoxResult =
  | ({ ok: true } & BoxDeletionPublicResult)
  | ({ ok: false; error: string } & Partial<BoxDeletionPublicResult>);

export function isActiveDeletionStatus(status: BoxDeletionStatus): boolean {
  return status !== "completed";
}

export function jobIsFullyComplete(job: {
  postgres_completed_at: string | null;
  storage_completed_at: string | null;
  auth_completed_at: string | null;
  storage_failed_paths: string[];
  auth_failed_user_ids: string[];
}): boolean {
  return (
    job.postgres_completed_at != null &&
    job.storage_completed_at != null &&
    job.auth_completed_at != null &&
    job.storage_failed_paths.length === 0 &&
    job.auth_failed_user_ids.length === 0
  );
}

export function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

export function normalizeJobRow(raw: Record<string, unknown>): BoxDeletionJobRow {
  return {
    id: String(raw.id),
    box_id: String(raw.box_id),
    box_slug: (raw.box_slug as string | null) ?? null,
    box_name: (raw.box_name as string | null) ?? null,
    requested_by_user_id: (raw.requested_by_user_id as string | null) ?? null,
    status: raw.status as BoxDeletionStatus,
    profile_ids: asStringArray(raw.profile_ids),
    auth_user_ids: asStringArray(raw.auth_user_ids),
    storage_object_paths: asStringArray(raw.storage_object_paths),
    auth_failed_user_ids: asStringArray(raw.auth_failed_user_ids),
    storage_failed_paths: asStringArray(raw.storage_failed_paths),
    postgres_attempts: Number(raw.postgres_attempts ?? 0),
    storage_attempts: Number(raw.storage_attempts ?? 0),
    auth_attempts: Number(raw.auth_attempts ?? 0),
    postgres_completed_at: (raw.postgres_completed_at as string | null) ?? null,
    storage_completed_at: (raw.storage_completed_at as string | null) ?? null,
    auth_completed_at: (raw.auth_completed_at as string | null) ?? null,
    completed_at: (raw.completed_at as string | null) ?? null,
    last_error: (raw.last_error as string | null) ?? null,
    created_at: String(raw.created_at ?? ""),
    updated_at: String(raw.updated_at ?? ""),
  };
}
