import { NextRequest, NextResponse } from "next/server";

import { requireSuperAdminApi } from "@/lib/auth/super-admin-api";
import {
  retryBoxDeletionByOperationId,
  toDeleteApiResponse,
} from "@/lib/box/delete-box";
import { rateLimitOrNull } from "@/lib/security/rate-limit";

/**
 * Reintento de borrado permanente de box por operation_id (nunca por boxId).
 * Solo limpia pendientes de Storage/Auth (y Postgres si quedó failed).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ operationId: string }> }
) {
  const limited = rateLimitOrNull(
    request,
    "admin-athron:box-deletion-retry",
    20
  );
  if (limited) return limited;

  const auth = await requireSuperAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { operationId } = await params;
  if (!operationId?.trim()) {
    return NextResponse.json(
      { error: "Falta operation_id" },
      { status: 400 }
    );
  }

  const result = await retryBoxDeletionByOperationId(operationId.trim());
  const body = toDeleteApiResponse(result);

  if (!result.ok) {
    return NextResponse.json(body, { status: 400 });
  }

  return NextResponse.json(body);
}
