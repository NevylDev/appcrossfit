import { APP_CONFIG } from "@/lib/config/app-config";

export type BoxGuardInput = {
  slug: string;
  status: string;
};

export type ProfileGuardInput = {
  is_super_admin?: boolean | null;
};

export function validateConfirmSlug(
  boxSlug: string,
  confirmSlug: string
): string | null {
  const normalizedConfirm = confirmSlug.trim().toLowerCase();
  if (boxSlug.toLowerCase() !== normalizedConfirm) {
    return "El slug de confirmación no coincide";
  }
  return null;
}

export function validateBoxDeletionGuards(
  box: BoxGuardInput,
  profiles: ProfileGuardInput[]
): string | null {
  if (box.slug === APP_CONFIG.DEFAULT_BOX_SLUG) {
    return `No se puede eliminar el box demo «${APP_CONFIG.DEFAULT_BOX_NAME}»`;
  }
  if (box.status === "active") {
    return "Desactiva el box antes de eliminarlo permanentemente";
  }
  if (profiles.some((p) => p.is_super_admin)) {
    return "Este box tiene un super admin. Reasígnalo antes de eliminar.";
  }
  return null;
}

/** Mapea códigos de error de la RPC a mensajes seguros para UI. */
export function mapPostgresDeletionError(raw: string | null | undefined): string {
  const msg = (raw ?? "").toUpperCase();
  if (msg.includes("BOX_DELETION_DEMO_BLOCKED")) {
    return `No se puede eliminar el box demo «${APP_CONFIG.DEFAULT_BOX_NAME}»`;
  }
  if (msg.includes("BOX_DELETION_BOX_ACTIVE")) {
    return "Desactiva el box antes de eliminarlo permanentemente";
  }
  if (msg.includes("BOX_DELETION_SUPER_ADMIN_PRESENT")) {
    return "Este box tiene un super admin. Reasígnalo antes de eliminar.";
  }
  if (msg.includes("BOX_DELETION_JOB_NOT_FOUND")) {
    return "Operación de borrado no encontrada";
  }
  if (msg.includes("BOX_DELETION_POSTGRES_IN_PROGRESS")) {
    return "El borrado de base de datos ya está en curso. Reintenta en unos segundos.";
  }
  return "No se pudo completar el borrado en base de datos. Reintenta más tarde.";
}
