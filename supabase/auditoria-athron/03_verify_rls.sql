-- ═══════════════════════════════════════════════════════════════════════════
-- 03_verify_rls.sql — ATHRON: RLS habilitado, policies esperadas, permisos de
-- anon/authenticated/service_role, referencias rotas (funciones inexistentes)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SOLO LECTURA.
-- ═══════════════════════════════════════════════════════════════════════════


-- ─── 1. RLS debe estar HABILITADO en todas las tablas multi-tenant ───────────
WITH expected(table_name) AS (
  VALUES
    ('profiles'), ('planes'), ('membresias'), ('clases'), ('reservas'),
    ('atleta_pr_marcas'), ('atleta_skills'), ('atleta_skill_historial'),
    ('boxes'), ('plans'), ('box_subscriptions'), ('box_feature_overrides'),
    ('atleta_objetivos'), ('atleta_perfil_deportivo'), ('clase_scores'),
    ('ranking_config'), ('ranking_point_events'), ('ranking_monthly_awards'),
    ('audit_log'), ('seguimientos_atleta'), ('box_deletion_jobs')
)
SELECT
  e.table_name,
  c.relrowsecurity AS rls_enabled,
  CASE
    WHEN c.relname IS NULL THEN '❌ TABLA NO EXISTE'
    WHEN c.relrowsecurity IS TRUE THEN 'OK'
    ELSE '❌ CRÍTICO: RLS DESHABILITADO'
  END AS status
FROM expected e
LEFT JOIN pg_class c
  ON c.relname = e.table_name AND c.relnamespace = 'public'::regnamespace
ORDER BY status DESC, e.table_name;


-- ─── 2. Policies esperadas (estado FINAL tras todas las migraciones/patches) ─
-- Nota: varias policies fueron redefinidas más de una vez en el tiempo
-- (schema.sql → CONSOLIDADO → migration-security-hardening-2026-07.sql). Esta
-- lista representa SOLO el estado final esperado hoy, no cada versión histórica.
WITH expected(tablename, policyname) AS (
  VALUES
    -- profiles (schema.sql, no tocadas por CONSOLIDADO)
    ('profiles', 'profiles_insert_own'),
    ('profiles', 'profiles_insert_admin'),
    -- profiles (redefinidas para multi-tenant / hardening)
    ('profiles', 'profiles_select_own_or_staff'),
    ('profiles', 'profiles_update_own_or_admin'),
    ('profiles', 'profiles_select_coaches'),
    ('profiles', 'profiles_public_ranking'),
    -- planes
    ('planes', 'planes_select_all_authenticated'),
    ('planes', 'planes_admin_all'),
    -- membresias
    ('membresias', 'membresias_select_own_or_admin'),
    ('membresias', 'membresias_admin_all'),
    -- clases
    ('clases', 'clases_admin_all'),
    ('clases', 'clases_select_authenticated'),
    ('clases', 'clases_update_coach_assigned'),
    ('clases', 'clases_public_ranking'),
    -- reservas
    ('reservas', 'reservas_select_own_or_admin'),
    ('reservas', 'reservas_insert_own'),
    ('reservas', 'reservas_update_own_or_admin'),
    ('reservas', 'reservas_select_coach_of_class'),
    ('reservas', 'reservas_update_coach_of_class'),
    -- atleta_pr_marcas
    ('atleta_pr_marcas', 'atleta_pr_select'),
    ('atleta_pr_marcas', 'atleta_pr_insert_own'),
    ('atleta_pr_marcas', 'atleta_pr_update_own'),
    ('atleta_pr_marcas', 'atleta_pr_delete_own'),
    -- atleta_skills
    ('atleta_skills', 'atleta_skills_select'),
    ('atleta_skills', 'atleta_skills_insert_own'),
    ('atleta_skills', 'atleta_skills_update_own'),
    ('atleta_skills', 'atleta_skills_delete_own'),
    -- atleta_skill_historial
    ('atleta_skill_historial', 'atleta_skill_hist_select'),
    ('atleta_skill_historial', 'atleta_skill_hist_delete_own'),
    -- boxes
    ('boxes', 'boxes_public_select_active'),
    ('boxes', 'boxes_public_ranking'),
    -- atleta_objetivos
    ('atleta_objetivos', 'atleta_objetivos_select'),
    ('atleta_objetivos', 'atleta_objetivos_insert_own'),
    ('atleta_objetivos', 'atleta_objetivos_update_own'),
    ('atleta_objetivos', 'atleta_objetivos_delete_own'),
    -- atleta_perfil_deportivo
    ('atleta_perfil_deportivo', 'atleta_perfil_deportivo_select'),
    ('atleta_perfil_deportivo', 'atleta_perfil_deportivo_insert_own'),
    ('atleta_perfil_deportivo', 'atleta_perfil_deportivo_update_own'),
    ('atleta_perfil_deportivo', 'atleta_perfil_deportivo_delete_own'),
    ('atleta_perfil_deportivo', 'atleta_perfil_ranking_read'),
    -- clase_scores
    ('clase_scores', 'clase_scores_select_box'),
    ('clase_scores', 'clase_scores_insert_own'),
    ('clase_scores', 'clase_scores_update_own'),
    ('clase_scores', 'clase_scores_delete_own'),
    ('clase_scores', 'clase_scores_public_ranking'),
    -- ranking_config / ranking_point_events / ranking_monthly_awards
    ('ranking_config', 'ranking_config_admin'),
    ('ranking_config', 'ranking_config_public_read'),
    ('ranking_point_events', 'ranking_events_select'),
    ('ranking_monthly_awards', 'ranking_awards_select'),
    ('ranking_monthly_awards', 'ranking_awards_admin'),
    -- plans / box_subscriptions / box_feature_overrides
    ('plans', 'plans_select_authenticated'),
    ('plans', 'plans_super_admin_all'),
    ('box_subscriptions', 'box_subscriptions_select_own'),
    ('box_subscriptions', 'box_subscriptions_super_admin_write'),
    ('box_feature_overrides', 'box_feature_overrides_select_own'),
    ('box_feature_overrides', 'box_feature_overrides_super_admin_write'),
    -- audit_log
    ('audit_log', 'audit_log_select_admin_own_box'),
    -- seguimientos_atleta
    ('seguimientos_atleta', 'seguimientos_atleta_select_admin'),
    ('seguimientos_atleta', 'seguimientos_atleta_insert_admin')
),
checklist AS (
  SELECT
    e.tablename,
    e.policyname,
    CASE WHEN p.policyname IS NOT NULL THEN 'OK' ELSE '❌ FALTANTE' END AS status
  FROM expected e
  LEFT JOIN pg_policies p
    ON p.schemaname = 'public'
   AND p.tablename = e.tablename
   AND p.policyname = e.policyname
)
SELECT * FROM checklist ORDER BY status DESC, tablename, policyname;

-- Resumen
WITH expected(tablename, policyname) AS (
  VALUES
    ('profiles', 'profiles_insert_own'), ('profiles', 'profiles_insert_admin'),
    ('profiles', 'profiles_select_own_or_staff'), ('profiles', 'profiles_update_own_or_admin'),
    ('profiles', 'profiles_select_coaches'), ('profiles', 'profiles_public_ranking'),
    ('planes', 'planes_select_all_authenticated'), ('planes', 'planes_admin_all'),
    ('membresias', 'membresias_select_own_or_admin'), ('membresias', 'membresias_admin_all'),
    ('clases', 'clases_admin_all'), ('clases', 'clases_select_authenticated'),
    ('clases', 'clases_update_coach_assigned'), ('clases', 'clases_public_ranking'),
    ('reservas', 'reservas_select_own_or_admin'), ('reservas', 'reservas_insert_own'),
    ('reservas', 'reservas_update_own_or_admin'), ('reservas', 'reservas_select_coach_of_class'),
    ('reservas', 'reservas_update_coach_of_class'),
    ('atleta_pr_marcas', 'atleta_pr_select'), ('atleta_pr_marcas', 'atleta_pr_insert_own'),
    ('atleta_pr_marcas', 'atleta_pr_update_own'), ('atleta_pr_marcas', 'atleta_pr_delete_own'),
    ('atleta_skills', 'atleta_skills_select'), ('atleta_skills', 'atleta_skills_insert_own'),
    ('atleta_skills', 'atleta_skills_update_own'), ('atleta_skills', 'atleta_skills_delete_own'),
    ('atleta_skill_historial', 'atleta_skill_hist_select'), ('atleta_skill_historial', 'atleta_skill_hist_delete_own'),
    ('boxes', 'boxes_public_select_active'), ('boxes', 'boxes_public_ranking'),
    ('atleta_objetivos', 'atleta_objetivos_select'), ('atleta_objetivos', 'atleta_objetivos_insert_own'),
    ('atleta_objetivos', 'atleta_objetivos_update_own'), ('atleta_objetivos', 'atleta_objetivos_delete_own'),
    ('atleta_perfil_deportivo', 'atleta_perfil_deportivo_select'), ('atleta_perfil_deportivo', 'atleta_perfil_deportivo_insert_own'),
    ('atleta_perfil_deportivo', 'atleta_perfil_deportivo_update_own'), ('atleta_perfil_deportivo', 'atleta_perfil_deportivo_delete_own'),
    ('atleta_perfil_deportivo', 'atleta_perfil_ranking_read'),
    ('clase_scores', 'clase_scores_select_box'), ('clase_scores', 'clase_scores_insert_own'),
    ('clase_scores', 'clase_scores_update_own'), ('clase_scores', 'clase_scores_delete_own'),
    ('clase_scores', 'clase_scores_public_ranking'),
    ('ranking_config', 'ranking_config_admin'), ('ranking_config', 'ranking_config_public_read'),
    ('ranking_point_events', 'ranking_events_select'),
    ('ranking_monthly_awards', 'ranking_awards_select'), ('ranking_monthly_awards', 'ranking_awards_admin'),
    ('plans', 'plans_select_authenticated'), ('plans', 'plans_super_admin_all'),
    ('box_subscriptions', 'box_subscriptions_select_own'), ('box_subscriptions', 'box_subscriptions_super_admin_write'),
    ('box_feature_overrides', 'box_feature_overrides_select_own'), ('box_feature_overrides', 'box_feature_overrides_super_admin_write'),
    ('audit_log', 'audit_log_select_admin_own_box'),
    ('seguimientos_atleta', 'seguimientos_atleta_select_admin'), ('seguimientos_atleta', 'seguimientos_atleta_insert_admin')
)
SELECT
  count(*) FILTER (WHERE p.policyname IS NOT NULL) AS ok_count,
  count(*) FILTER (WHERE p.policyname IS NULL) AS missing_count,
  count(*) AS total_expected
FROM expected e
LEFT JOIN pg_policies p
  ON p.schemaname = 'public' AND p.tablename = e.tablename AND p.policyname = e.policyname;


-- ─── 3. Policy que NUNCA debe existir (reabriría un hoyo ya cerrado) ─────────
-- ranking_events_insert_service fue eliminada por migration-hotfix-security-pilot.sql
-- (Fase 3) y reconfirmada eliminada en CONSOLIDADO §7 y migration-security-hardening
-- §3a. Si existe, alguien la recreó (posiblemente re-corriendo una versión vieja
-- de patch-ranking-athron-v1.sql, que SÍ la crea con WITH CHECK(true)).
SELECT
  CASE WHEN count(*) = 0
    THEN 'OK (sin policy INSERT — correcto, solo service_role inserta)'
    ELSE '❌ CRÍTICO: existe policy INSERT en ranking_point_events — reabre fuga de puntos forjados'
  END AS status,
  count(*) AS policies_encontradas
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'ranking_point_events'
  AND cmd = 'INSERT';


-- ─── 4. Grants de tabla/vista para anon y authenticated ──────────────────────
-- Las 3 vistas legacy deben estar REVOCADAS de anon/authenticated
-- (migration-hotfix-security-pilot.sql, Fase 2). Solo postgres/service_role
-- deben conservar acceso.
-- Nota: migration-hotfix-security-pilot.sql solo revoca SELECT (son vistas de
-- solo lectura; INSERT/UPDATE/DELETE/etc. residuales no son el hallazgo que
-- esta migración corrige). El status solo marca CRÍTICO privilege_type =
-- SELECT; otros privilegios de anon/authenticated se listan como "info" para
-- contexto, no como hallazgo.
SELECT
  table_name,
  grantee,
  privilege_type,
  CASE
    WHEN table_name IN ('membresia_actual', 'alertas_membresia', 'reservas_con_cupo')
         AND grantee IN ('anon', 'authenticated')
         AND privilege_type = 'SELECT'
      THEN '❌ CRÍTICO: vista legacy expuesta a ' || grantee
    ELSE 'info'
  END AS status
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('membresia_actual', 'alertas_membresia', 'reservas_con_cupo')
  AND grantee IN ('anon', 'authenticated', 'service_role', 'postgres')
ORDER BY table_name, grantee, privilege_type;


-- ─── 5. box_deletion_jobs: no debe tener grants para anon/authenticated ──────
-- Fuente: migration-box-deletion-jobs-2026-07.sql — REVOKE ALL FROM PUBLIC/anon/
-- authenticated, GRANT ALL solo a service_role. Sin policies (RLS habilitado
-- pero cerrado por completo salvo service_role, que bypassea RLS).
SELECT
  grantee,
  privilege_type,
  CASE WHEN grantee IN ('anon', 'authenticated') THEN '❌ CRÍTICO: acceso indebido' ELSE 'info' END AS status
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name = 'box_deletion_jobs'
ORDER BY grantee, privilege_type;


-- ─── 6. Grants sobre funciones sensibles SECURITY DEFINER ────────────────────
-- Estas funciones deben ejecutarse SOLO vía service_role (nunca anon/authenticated
-- directo por PostgREST/RPC).
SELECT
  routine_name,
  grantee,
  privilege_type,
  CASE WHEN grantee IN ('anon', 'authenticated', 'PUBLIC')
    THEN '❌ CRÍTICO: función administrativa expuesta a ' || grantee
    ELSE 'info'
  END AS status
FROM information_schema.role_routine_grants
WHERE routine_schema = 'public'
  AND routine_name IN (
    'execute_box_deletion_postgres',
    'box_deletion_job_is_complete',
    'admin_insert_reserva',
    'admin_insert_clase_score'
  )
ORDER BY routine_name, grantee;


-- ─── 7. Referencias rotas: funciones invocadas en policies que ya no existen ─
-- Extrae nombres de función usados dentro de qual/with_check y confirma que
-- cada uno existe en pg_proc. Es una heurística por texto (regex), no un
-- parser SQL completo — revisa manualmente cualquier NOT FOUND.
WITH policy_text AS (
  SELECT tablename, policyname, coalesce(qual, '') || ' ' || coalesce(with_check, '') AS body
  FROM pg_policies
  WHERE schemaname = 'public'
),
candidate_fns AS (
  SELECT DISTINCT
    tablename,
    policyname,
    (regexp_matches(body, '\y([a-z_][a-z0-9_]*)\s*\(', 'g'))[1] AS fn_name
  FROM policy_text
)
SELECT
  c.tablename,
  c.policyname,
  c.fn_name,
  CASE WHEN p.proname IS NOT NULL THEN 'OK' ELSE '❌ REFERENCIA ROTA: función no existe' END AS status
FROM candidate_fns c
LEFT JOIN pg_proc p ON p.proname = c.fn_name AND p.pronamespace = 'public'::regnamespace
WHERE c.fn_name NOT IN ('exists', 'select', 'and', 'or', 'not', 'in', 'is', 'null', 'true', 'false', 'distinct')
ORDER BY status DESC, c.tablename, c.policyname;
