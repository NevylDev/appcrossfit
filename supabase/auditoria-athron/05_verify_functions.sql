-- ═══════════════════════════════════════════════════════════════════════════
-- 05_verify_functions.sql — ATHRON: funciones esperadas, SECURITY DEFINER
-- correcto, y dependencias/firmas rotas
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SOLO LECTURA.
-- ═══════════════════════════════════════════════════════════════════════════


-- ─── 1. Funciones esperadas + SECURITY DEFINER esperado ──────────────────────
WITH expected(function_name, expected_secdef) AS (
  VALUES
    ('is_admin', true),
    ('is_coach_or_admin', true),
    ('get_my_profile_id', true),
    ('get_my_box_id', true),
    ('is_super_admin', true),
    ('is_my_box_active', true),
    ('is_coach_of_clase', true),
    ('log_atleta_skill_change', true),
    ('sync_membresia_estado', false),
    ('validate_coach_profile', false),
    ('check_reserva_cupo', true),
    ('check_reserva_timing', false),
    ('refresh_vencidas_membresias', false),
    ('handle_new_user', true),
    ('prevent_profile_self_privilege_escalation', true),
    ('set_updated_at', false),
    ('atleta_objetivos_set_updated_at', false),
    ('atleta_perfil_deportivo_set_updated_at', false),
    ('set_clase_scores_updated_at', false),
    ('ranking_config_set_updated_at', false),
    ('clases_cupo_ocupado', true),
    ('admin_insert_reserva', true),
    ('admin_insert_clase_score', true),
    ('box_deletion_job_is_complete', false),
    ('execute_box_deletion_postgres', true)
),
actual AS (
  SELECT proname, prosecdef, count(*) OVER (PARTITION BY proname) AS overload_count
  FROM pg_proc
  WHERE pronamespace = 'public'::regnamespace
)
SELECT
  e.function_name,
  e.expected_secdef,
  a.prosecdef AS actual_secdef,
  CASE
    WHEN a.proname IS NULL THEN '❌ FALTANTE'
    WHEN a.overload_count > 1 THEN '⚠ ADVERTENCIA: múltiples sobrecargas — revisar manualmente'
    WHEN a.prosecdef IS DISTINCT FROM e.expected_secdef THEN '❌ SECURITY DEFINER incorrecto'
    ELSE 'OK'
  END AS status
FROM expected e
LEFT JOIN actual a ON a.proname = e.function_name
ORDER BY status DESC, e.function_name;


-- ─── 2. clases_cupo_ocupado: debe validar el box del caller ──────────────────
-- Versión original (patch-clase-cupo-socio.sql / migration-reserva-cupo-counts-
-- no-asistio.sql) YA incluía el chequeo de box; migration-security-hardening
-- §4 la reconfirma sin cambiar la firma. Si el chequeo de auth.uid() no está,
-- cualquier authenticated puede pedir cupo/headcount de clases de OTRO box.
SELECT
  proname,
  pg_get_function_identity_arguments(oid) AS args,
  CASE
    WHEN prosrc LIKE '%auth.uid()%' THEN 'OK (valida box del caller)'
    ELSE '❌ CRÍTICO: no valida box del caller — fuga de headcount entre boxes'
  END AS status
FROM pg_proc
WHERE proname = 'clases_cupo_ocupado' AND pronamespace = 'public'::regnamespace;


-- ─── 3. is_admin() / is_coach_or_admin(): deben incluir box_admin ────────────
-- Redefinidas en CONSOLIDADO §0.1 para incluir el rol box_admin (admin de gym
-- vía autoregistro). Si la base aún tiene la versión de schema.sql (solo
-- 'admin' / 'admin','coach'), la UI de box_admin funciona pero cualquier
-- escritura vía RLS para ese rol será rechazada.
SELECT
  proname,
  CASE
    WHEN prosrc LIKE '%box_admin%' THEN 'OK (incluye box_admin)'
    ELSE '❌ DESACTUALIZADA: no incluye box_admin (CONSOLIDADO §0.1 no aplicado) — RLS rechaza writes de box_admin'
  END AS status
FROM pg_proc
WHERE proname IN ('is_admin', 'is_coach_or_admin')
  AND pronamespace = 'public'::regnamespace
ORDER BY proname;


-- ─── 4. Funciones SECURITY DEFINER sin SET search_path ───────────────────────
-- (duplicado intencional del check en 08_verify_security.sql — aquí en
-- contexto de "funciones esperadas", allá como hallazgo de seguridad agregado)
SELECT
  proname,
  proconfig,
  CASE
    WHEN prosecdef IS NOT TRUE THEN 'n/a (no es SECURITY DEFINER)'
    WHEN proconfig IS NULL THEN '❌ RIESGO: SECURITY DEFINER sin search_path fijo'
    WHEN NOT EXISTS (SELECT 1 FROM unnest(proconfig) c WHERE c LIKE 'search_path=%')
      THEN '❌ RIESGO: SECURITY DEFINER sin search_path fijo'
    ELSE 'OK'
  END AS status
FROM pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND prosecdef = true
ORDER BY status DESC, proname;


-- ─── 5. Funciones en la BD que NO están documentadas en el repo ──────────────
WITH expected(function_name) AS (
  VALUES
    ('is_admin'), ('is_coach_or_admin'), ('get_my_profile_id'), ('get_my_box_id'),
    ('is_super_admin'), ('is_my_box_active'), ('is_coach_of_clase'),
    ('log_atleta_skill_change'), ('sync_membresia_estado'), ('validate_coach_profile'),
    ('check_reserva_cupo'), ('check_reserva_timing'), ('refresh_vencidas_membresias'),
    ('handle_new_user'), ('prevent_profile_self_privilege_escalation'), ('set_updated_at'),
    ('atleta_objetivos_set_updated_at'), ('atleta_perfil_deportivo_set_updated_at'),
    ('set_clase_scores_updated_at'), ('ranking_config_set_updated_at'),
    ('clases_cupo_ocupado'), ('admin_insert_reserva'), ('admin_insert_clase_score'),
    ('box_deletion_job_is_complete'), ('execute_box_deletion_postgres')
)
SELECT p.proname AS funcion_no_documentada_en_repo, p.prosecdef AS security_definer
FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname NOT IN (SELECT function_name FROM expected)
ORDER BY p.proname;
