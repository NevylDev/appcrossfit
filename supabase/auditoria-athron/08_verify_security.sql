-- ═══════════════════════════════════════════════════════════════════════════
-- 08_verify_security.sql — ATHRON: equivalente manual al Security Advisor de
-- Supabase (SECURITY DEFINER sin search_path, RLS deshabilitado, permisos
-- excesivos, funciones administrativas expuestas)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SOLO LECTURA. Complementa (no reemplaza) el Security Advisor real del
-- dashboard de Supabase — revísalo también ahí, ya incluye checks que no son
-- replicables por SQL puro (ej. leaked password protection, MFA).
-- ═══════════════════════════════════════════════════════════════════════════


-- ─── 1. RLS deshabilitado en tablas públicas (== "RLS Disabled in Public") ──
SELECT
  c.relname AS table_name,
  '❌ CRÍTICO: RLS deshabilitado — tabla completamente expuesta vía PostgREST' AS status
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND NOT c.relrowsecurity
ORDER BY c.relname;


-- ─── 2. RLS habilitado pero SIN ninguna policy (mesa completamente cerrada) ──
-- No es necesariamente un error: box_deletion_jobs se diseñó así a propósito
-- (solo service_role, que bypassea RLS, debe tocarla). Pero en cualquier OTRA
-- tabla de negocio normal, esto suele significar "nadie autenticado puede
-- verla ni escribirla", lo cual puede ser un bug si la app sí espera acceso.
SELECT
  c.relname AS table_name,
  CASE WHEN c.relname = 'box_deletion_jobs'
    THEN 'ℹ️ INFO: esperado — solo service_role debe tocar esta tabla'
    ELSE '⚠ ADVERTENCIA: RLS activo sin policies — revisar si es intencional'
  END AS status
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relrowsecurity
  AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname)
ORDER BY c.relname;


-- ─── 3. Funciones SECURITY DEFINER sin SET search_path fijo ─────────────────
-- ("Function Search Path Mutable" en el Security Advisor). Sin search_path
-- fijo, una función SECURITY DEFINER puede ser engañada para resolver
-- objetos de un schema atacante si el caller manipula su propio search_path.
SELECT
  proname AS function_name,
  '❌ RIESGO: SECURITY DEFINER sin search_path fijo (Function Search Path Mutable)' AS status
FROM pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND prosecdef = true
  AND (
    proconfig IS NULL
    OR NOT EXISTS (SELECT 1 FROM unnest(proconfig) c WHERE c LIKE 'search_path=%')
  )
ORDER BY proname;


-- ─── 4. Policies completamente abiertas (qual o with_check = 'true' literal) ─
-- No siempre es un error (ej. planes_select_all_authenticated combina esto
-- con otras condiciones), pero cualquier policy con USING/CHECK true puro,
-- sin ningún AND, merece revisión manual — sobre todo si es de tipo
-- INSERT/UPDATE/DELETE (más peligroso que SELECT abierto).
SELECT
  tablename,
  policyname,
  cmd,
  qual,
  with_check,
  '⚠ REVISAR: condición completamente abierta (true)' AS status
FROM pg_policies
WHERE schemaname = 'public'
  AND (trim(both '() ' from coalesce(qual, '')) = 'true'
    OR trim(both '() ' from coalesce(with_check, '')) = 'true')
ORDER BY tablename, policyname;


-- ─── 5. Grants directos a PUBLIC sobre tablas (deberían pasar por RLS, no por PUBLIC) ─
SELECT
  table_name,
  privilege_type,
  '⚠ ADVERTENCIA: grant directo a PUBLIC — bypassea el propósito de RLS granular' AS status
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee = 'PUBLIC'
ORDER BY table_name, privilege_type;


-- ─── 6. Funciones administrativas SECURITY DEFINER expuestas a anon/authenticated ─
-- (duplicado deliberado del check en 03_verify_rls.sql §6, aquí agrupado con
-- el resto de hallazgos de seguridad para lectura de una sola pasada)
SELECT
  routine_name,
  grantee,
  '❌ CRÍTICO: función administrativa ejecutable directo por PostgREST/RPC' AS status
FROM information_schema.role_routine_grants
WHERE routine_schema = 'public'
  AND routine_name IN (
    'execute_box_deletion_postgres', 'box_deletion_job_is_complete',
    'admin_insert_reserva', 'admin_insert_clase_score'
  )
  AND grantee IN ('anon', 'authenticated', 'PUBLIC')
ORDER BY routine_name, grantee;


-- ─── 7. Vistas legacy re-expuestas a anon/authenticated ──────────────────────
-- (duplicado deliberado del check en 03_verify_rls.sql §4 — el hallazgo es
-- lo bastante crítico como para aparecer también en el resumen de seguridad)
SELECT
  table_name AS view_name,
  grantee,
  '❌ CRÍTICO: vista legacy expuesta — debía quedar revocada (migration-hotfix-security-pilot.sql)' AS status
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('membresia_actual', 'alertas_membresia', 'reservas_con_cupo')
  AND grantee IN ('anon', 'authenticated')
  AND privilege_type = 'SELECT'
ORDER BY table_name, grantee;


-- ─── 8. Extensiones instaladas fuera de un schema dedicado ───────────────────
-- Buena práctica (no crítico en Supabase, que por defecto instala pgcrypto en
-- public): reportar solo para que quede documentado, no como error bloqueante.
SELECT
  e.extname,
  n.nspname AS schema,
  CASE WHEN n.nspname = 'public' THEN 'ℹ️ INFO: instalada en public (común en Supabase, no crítico)' ELSE 'OK' END AS status
FROM pg_extension e
JOIN pg_namespace n ON n.oid = e.extnamespace
ORDER BY e.extname;


-- ─── 9. is_super_admin: cuántos perfiles tienen esta bandera (sanity check) ──
-- Debe ser un número PEQUEÑO y conocido por ti. Un salto inesperado en este
-- número (o super_admins en boxes que no deberían tenerlos) es señal de
-- escalación de privilegios exitosa en algún momento.
--
-- NOTA DE DISEÑO: "FROM profiles" fallaría en el parseo si la tabla no
-- existiera, deteniendo TODO el script. Se usa una tabla TEMP de sesión +
-- SQL dinámico protegido por to_regclass(), igual que en
-- 07_verify_foreign_keys.sql, únicamente por esa razón.
DROP TABLE IF EXISTS _super_admins;
CREATE TEMP TABLE _super_admins (
  id UUID, user_id UUID, nombre_completo TEXT, rol TEXT, box_id UUID, created_at TIMESTAMPTZ
);

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    INSERT INTO _super_admins
      SELECT id, user_id, nombre_completo, rol::text, box_id, created_at
      FROM public.profiles
      WHERE is_super_admin IS TRUE;
  END IF;
END $$;

SELECT
  CASE WHEN to_regclass('public.profiles') IS NULL THEN '⏭ OMITIDO: tabla profiles no existe'
       ELSE 'OK (ver filas abajo)' END AS status;

SELECT * FROM _super_admins ORDER BY created_at;
