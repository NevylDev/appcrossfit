import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guardrails estáticos sobre la migración SQL.
 * CI no tiene Postgres real; estos tests protegen la arquitectura aprobada.
 */
const sql = readFileSync(
  path.resolve(
    __dirname,
    "../../../supabase/migration-box-deletion-jobs-2026-07.sql"
  ),
  "utf-8"
);

describe("migration-box-deletion-jobs — arquitectura", () => {
  it("crea box_deletion_jobs sin FKs a boxes/profiles/auth.users", () => {
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS public\.box_deletion_jobs/);
    const tableBlock = sql.slice(
      sql.indexOf("CREATE TABLE IF NOT EXISTS public.box_deletion_jobs"),
      sql.indexOf("COMMENT ON TABLE public.box_deletion_jobs")
    );
    expect(tableBlock).not.toMatch(/REFERENCES\s+(public\.)?boxes\b/i);
    expect(tableBlock).not.toMatch(/REFERENCES\s+(public\.)?profiles\b/i);
    expect(tableBlock).not.toMatch(/REFERENCES\s+auth\.users\b/i);
  });

  it("define estados válidos vía CHECK", () => {
    for (const status of [
      "pending",
      "postgres_in_progress",
      "postgres_failed",
      "postgres_completed",
      "cleanup_in_progress",
      "cleanup_partial",
      "completed",
    ]) {
      expect(sql).toContain(`'${status}'`);
    }
  });

  it("índice único parcial: un job activo por box (status <> completed)", () => {
    expect(sql).toMatch(/uq_box_deletion_jobs_active_box/);
    expect(sql).toMatch(
      /UNIQUE INDEX[\s\S]*ON public\.box_deletion_jobs \(box_id\)[\s\S]*WHERE status <> 'completed'/
    );
  });

  it("RPC SECURITY DEFINER con search_path seguro", () => {
    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION public\.execute_box_deletion_postgres/
    );
    expect(sql).toMatch(/SECURITY DEFINER/);
    expect(sql).toMatch(/SET search_path = public/);
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.execute_box_deletion_postgres\(UUID\) TO service_role/
    );
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.execute_box_deletion_postgres\(UUID\) FROM (PUBLIC|anon|authenticated)/
    );
  });

  it("borra seguimientos_atleta antes de profiles (RESTRICT autor_id)", () => {
    const segIdx = sql.indexOf("DELETE FROM public.seguimientos_atleta");
    const profilesIdx = sql.indexOf("DELETE FROM public.profiles");
    expect(segIdx).toBeGreaterThan(-1);
    expect(profilesIdx).toBeGreaterThan(-1);
    expect(segIdx).toBeLessThan(profilesIdx);
  });

  it("incluye clases, planes y audit_log en el borrado", () => {
    expect(sql).toMatch(/DELETE FROM public\.clases/);
    expect(sql).toMatch(/DELETE FROM public\.planes/);
    expect(sql).toMatch(/DELETE FROM public\.audit_log/);
  });

  it("CAS claim: pending/postgres_failed → postgres_in_progress", () => {
    expect(sql).toMatch(/status = 'postgres_in_progress'/);
    expect(sql).toMatch(
      /AND j\.status IN \('pending', 'postgres_failed'\)/
    );
    expect(sql).toMatch(/RETURNING \* INTO v_job/);
  });

  it("doble invocación RPC: si ya postgres_completed, RETURN sin DELETE", () => {
    expect(sql).toMatch(/postgres_completed_at IS NOT NULL/);
    expect(sql).toMatch(/no repetir DELETE destructivos/);
  });

  it("rollback de DELETE con persistencia de postgres_failed (bloque anidado)", () => {
    expect(sql).toMatch(/Bloque anidado = savepoint/);
    expect(sql).toMatch(/status = 'postgres_failed'/);
    // No re-raise tras marcar failed (haría rollback del UPDATE de status)
    const fn = sql.slice(
      sql.indexOf("CREATE OR REPLACE FUNCTION public.execute_box_deletion_postgres"),
      sql.indexOf("REVOKE ALL ON FUNCTION public.execute_box_deletion_postgres")
    );
    expect(fn).not.toMatch(/RAISE;\s*END;/);
  });

  it("RLS sin policies de cliente: solo service_role", () => {
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/);
    expect(sql).toMatch(/REVOKE ALL ON public\.box_deletion_jobs FROM anon/);
    expect(sql).toMatch(
      /REVOKE ALL ON public\.box_deletion_jobs FROM authenticated/
    );
    expect(sql).toMatch(/GRANT ALL ON public\.box_deletion_jobs TO service_role/);
  });

  it("RPC y helper no son ejecutables por anon/authenticated", () => {
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.execute_box_deletion_postgres\(UUID\) FROM anon/
    );
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.execute_box_deletion_postgres\(UUID\) FROM authenticated/
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.execute_box_deletion_postgres\(UUID\) TO service_role/
    );
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.box_deletion_job_is_complete/
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.box_deletion_job_is_complete[\s\S]*TO service_role/
    );
  });

  it("demo slug alineado con APP_CONFIG", () => {
    expect(sql).toMatch(/v_demo_slug TEXT := 'parabellum-cross'/);
  });
});
