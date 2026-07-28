-- ═══════════════════════════════════════════════════════════════════════════
-- 02_verify_schema.sql — ATHRON: verifica que existan los objetos de esquema
-- que el repo espera (tablas, vistas, enums, valores de enum, columnas clave)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SOLO LECTURA. Estado esperado reconstruido cronológicamente a partir de
-- (en este orden, por README + fecha de archivo, NO solo schema.sql):
--   schema.sql → migration-athron-fase1.sql → migration-athron-fase2-enum.sql
--   → migration-athron-fase2-box-admin.sql → patch-handle-new-user-rol-seguro.sql
--   → patch-atleta-expediente-fase1.sql → patch-atleta-legacy.sql
--   → patch-clase-scores.sql → patch-ranking-athron-v1.sql
--   → patch-clase-cupo-socio.sql → patch-admin-insert-reserva.sql
--   → patch-reservas-realtime.sql → CONSOLIDADO-rls-multitenant.sql
--   → patch-audit-log.sql → migration-seguimientos-atleta.sql
--   → migration-athron-plans-v1.sql → migration-athron-plans-cleanup-features.sql
--   → migration-box-deletion-jobs-2026-07.sql
--
-- Todas las filas deben decir OK. Cualquier FALTANTE es un objeto que el
-- repo espera y la base real no tiene (o viceversa, ver secciones "extra").
-- ═══════════════════════════════════════════════════════════════════════════


-- ─── 1. Tablas esperadas ──────────────────────────────────────────────────────
WITH expected(table_name) AS (
  VALUES
    ('profiles'), ('planes'), ('membresias'), ('clases'), ('reservas'),
    ('atleta_pr_marcas'), ('atleta_skills'), ('atleta_skill_historial'),
    ('boxes'),
    ('plans'), ('box_subscriptions'), ('box_feature_overrides'),
    ('atleta_objetivos'), ('atleta_perfil_deportivo'),
    ('clase_scores'),
    ('ranking_config'), ('ranking_point_events'), ('ranking_monthly_awards'),
    ('audit_log'),
    ('seguimientos_atleta'),
    ('box_deletion_jobs')
)
SELECT
  e.table_name,
  CASE WHEN c.relname IS NOT NULL THEN 'OK' ELSE '❌ FALTANTE' END AS status
FROM expected e
LEFT JOIN pg_class c
  ON c.relname = e.table_name
 AND c.relkind = 'r'
 AND c.relnamespace = 'public'::regnamespace
ORDER BY status DESC, e.table_name;


-- ─── 2. Tablas presentes en la BD que NO están en la lista esperada ──────────
-- (no es necesariamente un error — puede ser algo legítimo agregado después
-- de esta auditoría; revisar manualmente cada fila.)
WITH expected(table_name) AS (
  VALUES
    ('profiles'), ('planes'), ('membresias'), ('clases'), ('reservas'),
    ('atleta_pr_marcas'), ('atleta_skills'), ('atleta_skill_historial'),
    ('boxes'), ('plans'), ('box_subscriptions'), ('box_feature_overrides'),
    ('atleta_objetivos'), ('atleta_perfil_deportivo'), ('clase_scores'),
    ('ranking_config'), ('ranking_point_events'), ('ranking_monthly_awards'),
    ('audit_log'), ('seguimientos_atleta'), ('box_deletion_jobs')
)
SELECT c.relname AS tabla_no_documentada_en_repo
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname NOT IN (SELECT table_name FROM expected)
ORDER BY c.relname;


-- ─── 3. Vistas esperadas ──────────────────────────────────────────────────────
WITH expected(view_name) AS (
  VALUES ('membresia_actual'), ('alertas_membresia'), ('reservas_con_cupo')
)
SELECT
  e.view_name,
  CASE WHEN v.viewname IS NOT NULL THEN 'OK' ELSE '❌ FALTANTE' END AS status
FROM expected e
LEFT JOIN pg_views v ON v.viewname = e.view_name AND v.schemaname = 'public'
ORDER BY status DESC, e.view_name;


-- ─── 4. Enums esperados (tipo) ────────────────────────────────────────────────
WITH expected(enum_name) AS (
  VALUES
    ('user_role'), ('account_status'), ('plan_tipo'), ('membresia_estado'),
    ('metodo_asignacion'), ('clase_estado'), ('reserva_estado'),
    ('pr_unidad'), ('skill_estado'), ('record_tipo'),
    ('box_status'), ('box_plan'),
    ('clase_score_tipo'), ('ranking_event_type'), ('ranking_award_type')
)
SELECT
  e.enum_name,
  CASE WHEN t.typname IS NOT NULL THEN 'OK' ELSE '❌ FALTANTE' END AS status
FROM expected e
LEFT JOIN pg_type t ON t.typname = e.enum_name AND t.typnamespace = 'public'::regnamespace
ORDER BY status DESC, e.enum_name;


-- ─── 5. Valores de enum críticos (agregados por migraciones posteriores) ─────
-- user_role.box_admin viene de migration-athron-fase2-enum.sql — sin esto,
-- CONSOLIDADO-rls-multitenant.sql §0.1 NUNCA pudo aplicarse (aborta con RAISE
-- EXCEPTION), lo cual en cascada deja is_admin()/is_coach_or_admin() en su
-- versión vieja (sin box_admin). Ver 05_verify_functions.sql para esa validación.
SELECT
  'user_role.box_admin' AS enum_value,
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'user_role' AND e.enumlabel = 'box_admin'
  ) THEN 'OK' ELSE '❌ FALTANTE (bloquea CONSOLIDADO §0.1 y handle_new_user actual)' END AS status
UNION ALL
SELECT
  'pr_unidad.kg',
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'pr_unidad' AND e.enumlabel = 'kg'
  ) THEN 'OK' ELSE '❌ FALTANTE (patch-atleta-expediente-fase1.sql no aplicado)' END;


-- ─── 6. Columnas clave multi-tenant ───────────────────────────────────────────
WITH expected(table_name, column_name) AS (
  VALUES
    ('profiles', 'box_id'),
    ('profiles', 'is_super_admin'),
    ('planes', 'box_id'),
    ('clases', 'box_id'),
    ('atleta_perfil_deportivo', 'fecha_nacimiento'),
    ('atleta_perfil_deportivo', 'disciplina'),
    ('atleta_perfil_deportivo', 'nivel_deportivo'),
    ('atleta_perfil_deportivo', 'frase_legacy'),
    ('ranking_point_events', 'idempotency_key')
)
SELECT
  e.table_name,
  e.column_name,
  CASE WHEN col.column_name IS NOT NULL THEN 'OK' ELSE '❌ FALTANTE' END AS status,
  col.is_nullable
FROM expected e
LEFT JOIN information_schema.columns col
  ON col.table_schema = 'public'
 AND col.table_name = e.table_name
 AND col.column_name = e.column_name
ORDER BY status DESC, e.table_name, e.column_name;


-- ─── 7. Nullability esperada en columnas box_id (multi-tenant) ──────────────
-- profiles.box_id y planes.box_id DEBEN ser NOT NULL (migration-athron-fase1.sql
-- y CONSOLIDADO §1 respectivamente las fuerzan tras backfill).
-- clases.box_id puede seguir siendo NULLABLE: migration-clases-box-id.sql deja
-- el ALTER COLUMN ... SET NOT NULL comentado ("ejecutar solo después de resolver
-- manualmente clases huérfanas"). Si aquí sale NOT NULL, alguien ya lo aplicó
-- manualmente — no es un error, solo confírmalo antes de asumir lo contrario.
SELECT
  table_name,
  column_name,
  is_nullable,
  CASE
    WHEN table_name IN ('profiles', 'planes') AND is_nullable = 'YES'
      THEN '⚠ ADVERTENCIA: se esperaba NOT NULL'
    WHEN table_name = 'clases' AND is_nullable = 'YES'
      THEN 'ℹ️ NULLABLE (esperado por defecto salvo resolución manual — ver 07_verify_foreign_keys.sql para huérfanas)'
    ELSE 'OK'
  END AS status
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'planes', 'clases')
  AND column_name = 'box_id';


-- ─── 8. Constraint de unicidad esperado en ranking_point_events ──────────────
-- Fuente: migration-ranking-idempotency-unique.sql
SELECT
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ranking_point_events_idempotency_key_key'
  ) THEN 'OK'
  ELSE '❌ FALTANTE: constraint UNIQUE(idempotency_key) no existe'
  END AS status;
