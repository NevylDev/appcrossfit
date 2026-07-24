import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

export type AuthCleanupResult = {
  remainingFailedUserIds: string[];
  allSucceeded: boolean;
};

export function isAuthUserNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const authError = error as {
    message?: string;
    code?: string;
    status?: number;
  };
  const message = (authError.message ?? "").toLowerCase();
  const code = (authError.code ?? "").toLowerCase();
  return (
    authError.status === 404 ||
    code.includes("user_not_found") ||
    message.includes("user not found") ||
    message.includes("not found")
  );
}

/**
 * Intenta TODOS los userIds pendientes (no corta en el primer error).
 * Usuario no encontrado = éxito. No borra usuarios fuera del job.
 */
export async function cleanupAuthUsers(
  admin: AdminClient,
  pendingUserIds: string[]
): Promise<AuthCleanupResult> {
  const remaining: string[] = [];

  for (const userId of pendingUserIds) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error && !isAuthUserNotFoundError(error)) {
      remaining.push(userId);
    }
  }

  return {
    remainingFailedUserIds: remaining,
    allSucceeded: remaining.length === 0,
  };
}
