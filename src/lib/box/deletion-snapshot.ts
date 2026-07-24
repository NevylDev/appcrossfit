import { boxLogoStoragePath } from "@/lib/box/upload-logo";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

const AVATARS_BUCKET = "avatars";
const LOGO_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif", "svg"] as const;

/**
 * Captura rutas exactas de Storage ANTES de borrar el box.
 * Formato: "avatars:<path>" para no depender solo de memoria tras el DELETE.
 */
export async function captureStorageObjectPaths(
  admin: AdminClient,
  boxId: string,
  authUserIds: string[]
): Promise<string[]> {
  const paths = new Set<string>();

  for (const userId of authUserIds) {
    const { data: files } = await admin.storage
      .from(AVATARS_BUCKET)
      .list(userId);
    for (const f of files ?? []) {
      if (f.name) paths.add(encodeStorageRef(AVATARS_BUCKET, `${userId}/${f.name}`));
    }
  }

  const logoFolder = `box-logos/${boxId}`;
  const { data: logoFiles } = await admin.storage
    .from(AVATARS_BUCKET)
    .list(logoFolder);
  for (const f of logoFiles ?? []) {
    if (f.name) {
      paths.add(encodeStorageRef(AVATARS_BUCKET, `${logoFolder}/${f.name}`));
    }
  }

  // Rutas canónicas por si list falla o el objeto existe con extensión conocida
  for (const ext of LOGO_EXTENSIONS) {
    paths.add(
      encodeStorageRef(AVATARS_BUCKET, boxLogoStoragePath(boxId, ext))
    );
  }

  return Array.from(paths);
}

export function encodeStorageRef(bucket: string, path: string): string {
  return `${bucket}:${path}`;
}

export function decodeStorageRef(ref: string): { bucket: string; path: string } {
  const idx = ref.indexOf(":");
  if (idx === -1) {
    return { bucket: AVATARS_BUCKET, path: ref };
  }
  return { bucket: ref.slice(0, idx), path: ref.slice(idx + 1) };
}

export function isStorageNotFoundError(message: string | undefined): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  // Missing bucket is a real failure (misconfigured job path), not an idempotent miss.
  if (lower.includes("bucket not found") || lower.includes("bucket does not exist")) {
    return false;
  }
  return (
    lower.includes("not found") ||
    lower.includes("does not exist") ||
    lower.includes("404") ||
    lower.includes("no such file") ||
    lower.includes("object not found")
  );
}
