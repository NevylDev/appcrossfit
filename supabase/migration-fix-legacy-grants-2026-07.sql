-- ═══════════════════════════════════════════════════════════════════════════
-- migration-fix-legacy-grants-2026-07.sql — ATHRON: cierra 2 hallazgos ❌ de
-- supabase/auditoria-athron/09_verify_health.sql (checks 03 y 08).
-- ═══════════════════════════════════════════════════════════════════════════
--
-- CAUSA RAÍZ
--
-- 1. Vistas legacy (membresia_actual, alertas_membresia, reservas_con_cupo):
--    migration-hotfix-security-pilot.sql (2026-07-04) es el único archivo del
--    repo que revoca SELECT de anon/authenticated sobre estas 3 vistas, y
--    ningún archivo posterior las vuelve a otorgar. La hipótesis más
--    consistente con la evidencia del repo es que ese REVOKE nunca llegó a
--    aplicarse en el proyecto de producción de Athron — no verificable desde
--    el repo solo (no hay tabla de tracking de migraciones aplicadas).
--
-- 2. admin_insert_reserva / admin_insert_clase_score:
--    patch-admin-insert-reserva.sql (2026-06-26) solo ejecuta
--    "REVOKE ALL ... FROM PUBLIC", sin revocar explícitamente de
--    anon/authenticated — a diferencia del patrón correcto usado después en
--    migration-box-deletion-jobs-2026-07.sql (que sí revoca explícito de
--    PUBLIC, anon Y authenticated por separado). Es una migración incompleta
--    en el propio repositorio, confirmable leyendo el archivo, sin necesidad
--    de suponer nada sobre producción.
--
-- ALCANCE: mínimo. Solo estos 5 objetos, solo REVOKE de anon/authenticated.
-- No crea, altera ni recrea ningún objeto. No toca RLS, triggers, columnas
-- ni ningún otro rol (service_role/postgres conservan su acceso intacto).
--
-- IDEMPOTENCIA: REVOKE sobre un privilegio que ya no existe no falla (no-op
-- silencioso en Postgres) — este archivo puede correrse más de una vez sin
-- efectos distintos a la primera corrida.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── Fix 1: vistas legacy — revocar SELECT de anon/authenticated ───────────
REVOKE SELECT ON public.membresia_actual FROM anon, authenticated;
REVOKE SELECT ON public.alertas_membresia FROM anon, authenticated;
REVOKE SELECT ON public.reservas_con_cupo FROM anon, authenticated;

-- ─── Fix 2: funciones admin_insert_* — revocar EXECUTE de anon/authenticated ─
REVOKE ALL ON FUNCTION public.admin_insert_reserva(UUID, UUID, reserva_estado)
  FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_insert_clase_score(UUID, UUID, UUID, TEXT, clase_score_tipo, NUMERIC, BOOLEAN, BOOLEAN, TEXT)
  FROM anon, authenticated;


-- ═══════════════════════════════════════════════════════════════════════════
-- VERIFY — correr después de aplicar lo de arriba. Ambas queries deben
-- devolver 0 filas (idéntica lógica a 03_verify_rls.sql §4/§6 y
-- 08_verify_security.sql §6/§7, la misma evidencia usada para diagnosticar).
-- ═══════════════════════════════════════════════════════════════════════════

-- Debe devolver 0 filas:
SELECT table_name, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('membresia_actual', 'alertas_membresia', 'reservas_con_cupo')
  AND grantee IN ('anon', 'authenticated');

-- Debe devolver 0 filas:
SELECT routine_name, grantee, privilege_type
FROM information_schema.role_routine_grants
WHERE routine_schema = 'public'
  AND routine_name IN ('admin_insert_reserva', 'admin_insert_clase_score')
  AND grantee IN ('anon', 'authenticated', 'PUBLIC');


-- ═══════════════════════════════════════════════════════════════════════════
-- ROLLBACK — comentado a propósito. Descomentar y correr manualmente SOLO si
-- hace falta revertir por una razón documentada: esto reabre exactamente los
-- 2 hallazgos de seguridad que esta migración cierra.
-- ═══════════════════════════════════════════════════════════════════════════

-- GRANT SELECT ON public.membresia_actual TO anon, authenticated;
-- GRANT SELECT ON public.alertas_membresia TO anon, authenticated;
-- GRANT SELECT ON public.reservas_con_cupo TO anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.admin_insert_reserva(UUID, UUID, reserva_estado)
--   TO anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.admin_insert_clase_score(UUID, UUID, UUID, TEXT, clase_score_tipo, NUMERIC, BOOLEAN, BOOLEAN, TEXT)
--   TO anon, authenticated;
