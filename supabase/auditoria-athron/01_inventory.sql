-- ═══════════════════════════════════════════════════════════════════════════
-- 01_inventory.sql — ATHRON: inventario completo del proyecto Supabase real
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SOLO LECTURA. No modifica nada (ni siquiera tablas temporales).
-- Ejecutar COMPLETO en el SQL Editor del proyecto Supabase que confirmaste
-- como el real de ATHRON (NO Riviera Open / padel-app).
--
-- Qué hace: lista, sin comparar contra lo esperado (eso lo hace
-- 02_verify_schema.sql en adelante), todo lo que existe hoy en:
--   extensions, enums (+ valores), tablas (+ RLS on/off), vistas (+ definición),
--   funciones (+ SECURITY DEFINER, volatility, search_path), triggers
--   (public y auth), policies RLS, índices.
--
-- Cada bloque es un SELECT independiente: en el SQL Editor de Supabase,
-- selecciona un bloque a la vez (o usa "Run" completo si tu editor te
-- muestra varios result sets) para revisarlos todos.
-- ═══════════════════════════════════════════════════════════════════════════


-- ─── 0. Identidad del proyecto (para descartar confusión con otro proyecto) ──
SELECT
  current_database()               AS database,
  current_setting('server_version') AS pg_version,
  now()                             AS checked_at;


-- ─── 1. Extensions instaladas ─────────────────────────────────────────────────
SELECT
  e.extname,
  e.extversion,
  n.nspname AS installed_in_schema
FROM pg_extension e
JOIN pg_namespace n ON n.oid = e.extnamespace
ORDER BY e.extname;


-- ─── 2. Enums y sus valores (orden de declaración) ───────────────────────────
SELECT
  t.typname  AS enum_name,
  e.enumlabel AS value,
  e.enumsortorder
FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public'
ORDER BY t.typname, e.enumsortorder;


-- ─── 3. Tablas (schema public) + estado de RLS ────────────────────────────────
SELECT
  c.relname                AS table_name,
  c.relrowsecurity         AS rls_enabled,
  c.relforcerowsecurity    AS rls_forced,
  pg_size_pretty(pg_total_relation_size(c.oid)) AS total_size,
  (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname;


-- ─── 4. Vistas (schema public) + definición ──────────────────────────────────
SELECT
  viewname,
  definition
FROM pg_views
WHERE schemaname = 'public'
ORDER BY viewname;


-- ─── 5. Funciones (schema public) ─────────────────────────────────────────────
SELECT
  p.proname                                   AS function_name,
  pg_get_function_identity_arguments(p.oid)   AS args,
  pg_get_function_result(p.oid)               AS returns,
  p.prosecdef                                 AS security_definer,
  CASE p.provolatile
    WHEN 'i' THEN 'IMMUTABLE'
    WHEN 's' THEN 'STABLE'
    WHEN 'v' THEN 'VOLATILE'
  END                                          AS volatility,
  l.lanname                                   AS language,
  p.proconfig                                 AS config_settings  -- busca aquí search_path
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
JOIN pg_language l ON l.oid = p.prolang
WHERE n.nspname = 'public'
ORDER BY p.proname;


-- ─── 6. Triggers (public + auth, incluye on_auth_user_created) ───────────────
SELECT
  t.trigger_schema,
  t.event_object_table AS table_name,
  t.trigger_name,
  t.action_timing,
  t.event_manipulation,
  t.action_statement
FROM information_schema.triggers t
WHERE t.trigger_schema IN ('public', 'auth')
ORDER BY t.trigger_schema, t.event_object_table, t.trigger_name, t.event_manipulation;


-- ─── 7. Policies RLS (schema public) ─────────────────────────────────────────
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;


-- ─── 8. Storage policies (bucket avatars y otros) ────────────────────────────
SELECT
  schemaname,
  tablename,
  policyname,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'storage'
ORDER BY tablename, policyname;

SELECT id, name, public, created_at
FROM storage.buckets
ORDER BY id;


-- ─── 9. Índices (schema public) ──────────────────────────────────────────────
SELECT
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;


-- ─── 10. Foreign keys (referencia rápida; detalle completo en 07) ────────────
SELECT
  conname                          AS constraint_name,
  conrelid::regclass::text         AS table_name,
  confrelid::regclass::text        AS references_table,
  pg_get_constraintdef(oid)        AS definition
FROM pg_constraint
WHERE contype = 'f'
  AND connamespace = 'public'::regnamespace
ORDER BY table_name, constraint_name;
