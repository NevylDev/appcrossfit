import {
  decodeStorageRef,
  isStorageNotFoundError,
} from "@/lib/box/deletion-snapshot";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

export type StorageCleanupResult = {
  remainingFailedPaths: string[];
  allSucceeded: boolean;
};

/**
 * Elimina solo las rutas pendientes. Idempotente.
 * Objeto no encontrado = éxito. Errores reales se conservan.
 */
export async function cleanupStoragePaths(
  admin: AdminClient,
  pendingPaths: string[]
): Promise<StorageCleanupResult> {
  const remaining: string[] = [];

  for (const ref of pendingPaths) {
    const { bucket, path } = decodeStorageRef(ref);
    const { error } = await admin.storage.from(bucket).remove([path]);
    if (error && !isStorageNotFoundError(error.message)) {
      remaining.push(ref);
    }
  }

  return {
    remainingFailedPaths: remaining,
    allSucceeded: remaining.length === 0,
  };
}
