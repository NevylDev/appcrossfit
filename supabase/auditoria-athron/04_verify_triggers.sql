-- ═══════════════════════════════════════════════════════════════════════════
-- 04_verify_triggers.sql — ATHRON: triggers esperados, especialmente
-- handle_new_user (on_auth_user_created) y los de reservas/membresías/perfiles
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SOLO LECTURA.
-- ═══════════════════════════════════════════════════════════════════════════


-- ─── 1. Triggers esperados (tabla, nombre, timing, evento) ───────────────────
WITH expected(table_name, trigger_name) AS (
  VALUES
    ('auth.users', 'on_auth_user_created'),
    ('atleta_skills', 'trg_atleta_skill_historial'),
    ('membresias', 'trg_sync_membresia_estado'),
    ('clases', 'trg_validate_coach'),
    ('reservas', 'trg_check_reserva_cupo'),
    ('reservas', 'trg_reserva_timing'),
    ('profiles', 'trg_prevent_profile_self_privilege_escalation'),
    ('plans', 'plans_updated_at'),
    ('box_subscriptions', 'box_subscriptions_updated_at'),
    ('box_feature_overrides', 'box_feature_overrides_updated_at'),
    ('atleta_objetivos', 'trg_atleta_objetivos_updated'),
    ('atleta_perfil_deportivo', 'trg_atleta_perfil_deportivo_updated'),
    ('clase_scores', 'trg_clase_scores_updated'),
    ('ranking_config', 'trg_ranking_config_updated'),
    ('seguimientos_atleta', 'seguimientos_atleta_updated_at')
),
actual AS (
  SELECT
    (t.trigger_schema || '.' || t.event_object_table) AS full_table,
    t.event_object_table AS table_name,
    t.trigger_name,
    t.action_timing,
    string_agg(DISTINCT t.event_manipulation, '/') AS events
  FROM information_schema.triggers t
  WHERE t.trigger_schema IN ('public', 'auth')
  GROUP BY t.trigger_schema, t.event_object_table, t.trigger_name, t.action_timing
)
SELECT
  e.table_name,
  e.trigger_name,
  a.action_timing,
  a.events,
  CASE WHEN a.trigger_name IS NOT NULL THEN 'OK' ELSE '❌ FALTANTE' END AS status
FROM expected e
LEFT JOIN actual a
  ON (a.table_name = e.table_name OR a.full_table = e.table_name)
 AND a.trigger_name = e.trigger_name
ORDER BY status DESC, e.table_name, e.trigger_name;


-- ─── 2. Triggers deshabilitados (existen pero no corren) ─────────────────────
-- tgenabled: 'O' = origin (activo, normal), 'D' = disabled, 'R' = replica only,
-- 'A' = always. Cualquier cosa distinta de 'O' en un trigger de negocio es
-- sospechosa (por ejemplo, admin_insert_reserva() los deshabilita TEMPORALMENTE
-- dentro de su propia transacción vía "ALTER TABLE ... DISABLE TRIGGER USER" y
-- los reactiva al final — si un seed se interrumpió a mitad de camino, podrían
-- haber quedado deshabilitados).
SELECT
  c.relname AS table_name,
  t.tgname AS trigger_name,
  CASE t.tgenabled
    WHEN 'O' THEN 'origin (activo)'
    WHEN 'D' THEN 'DISABLED'
    WHEN 'R' THEN 'replica only'
    WHEN 'A' THEN 'always'
  END AS estado,
  CASE WHEN t.tgenabled = 'O' THEN 'OK' ELSE '⚠ ADVERTENCIA: no está en modo normal' END AS status
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'auth')
  AND NOT t.tgisinternal
ORDER BY status DESC, table_name, trigger_name;


-- ─── 3. handle_new_user(): confirma que es la versión ENDURECIDA actual ──────
-- Evolución: schema.sql (básica) → fase1 (+ box_id) → fase2-box-admin
-- (+ autoregistro de gym) → patch-handle-new-user-rol-seguro.sql (bloquea
-- auto-elevación a coach/admin vía metadata — ÚLTIMA versión esperada).
-- Si el marcador de la versión endurecida no aparece, la función vigente es
-- una versión VIEJA y vulnerable a que cualquiera se auto-asigne rol admin/coach
-- en el registro público.
SELECT
  proname,
  prosecdef AS security_definer,
  CASE
    WHEN prosrc LIKE '%v_rol IN (''coach'', ''admin'')%' AND prosrc LIKE '%v_rol := ''socio''%'
      THEN 'OK (versión endurecida: bloquea auto-elevación a coach/admin)'
    WHEN prosrc LIKE '%box_admin%'
      THEN '❌ DESACTUALIZADA: versión fase2-box-admin sin bloqueo de auto-elevación (patch-handle-new-user-rol-seguro.sql no aplicado)'
    WHEN prosrc LIKE '%box_id%'
      THEN '❌ MUY DESACTUALIZADA: versión fase1 (sin registro de gym ni bloqueo de auto-elevación)'
    ELSE '❌ MUY DESACTUALIZADA: versión original de schema.sql (sin box_id siquiera)'
  END AS status
FROM pg_proc
WHERE proname = 'handle_new_user' AND pronamespace = 'public'::regnamespace;


-- ─── 4. check_reserva_cupo(): FOR UPDATE + SECURITY DEFINER + 3 estados ──────
-- Evolución: schema.sql (sin lock) → migration-check-reserva-cupo-for-update.sql
-- (+ FOR UPDATE, corrige race condition de sobre-reserva) →
-- migration-check-reserva-cupo-security-definer.sql (+ SECURITY DEFINER, corrige
-- error "Clase no encontrada" para socios por culpa de RLS en el SELECT interno).
SELECT
  proname,
  prosecdef AS security_definer,
  CASE
    WHEN prosecdef IS NOT TRUE THEN '❌ FALTANTE: sin SECURITY DEFINER (socios verán "Clase no encontrada")'
    WHEN prosrc NOT LIKE '%FOR UPDATE%' THEN '❌ FALTANTE: sin FOR UPDATE (riesgo de sobre-reserva por race condition)'
    WHEN prosrc NOT LIKE '%no_asistio%' THEN '⚠ ADVERTENCIA: no cuenta no_asistio como cupo ocupado (migration-reserva-cupo-counts-no-asistio.sql no aplicado)'
    ELSE 'OK'
  END AS status
FROM pg_proc
WHERE proname = 'check_reserva_cupo' AND pronamespace = 'public'::regnamespace;


-- ─── 5. check_reserva_timing(): debe ser box-aware (timezone por box) ────────
-- schema.sql usa 'America/Mexico_City' fijo. migration-athron-fase1.sql lo
-- reemplaza por lookup de boxes.timezone vía el coach de la clase (o el box
-- del propio usuario si la clase no tiene coach). Boxes en otras zonas horarias
-- tendrían ventanas de reserva/corte incorrectas si sigue en la versión vieja.
SELECT
  proname,
  CASE
    WHEN prosrc LIKE '%JOIN boxes%' THEN 'OK (box-aware, usa boxes.timezone)'
    ELSE '❌ DESACTUALIZADA: usa America/Mexico_City fijo para todos los boxes (versión schema.sql original)'
  END AS status
FROM pg_proc
WHERE proname = 'check_reserva_timing' AND pronamespace = 'public'::regnamespace;


-- ─── 6. prevent_profile_self_privilege_escalation: existe y está activo ─────
-- CRÍTICO: sin este trigger, un socio autenticado puede auto-asignarse
-- rol=admin, box_id de otro box, is_super_admin=true o estado_cuenta=activo
-- vía UPDATE directo a su propia fila (profiles_update_own_or_admin nunca tuvo
-- WITH CHECK — ver comentario en CONSOLIDADO §2 y migration-security-hardening §5).
SELECT
  CASE WHEN count(*) = 1 THEN 'OK'
       WHEN count(*) = 0 THEN '❌ CRÍTICO: trigger no existe — auto-escalación de privilegios posible'
       ELSE '⚠ ADVERTENCIA: existe más de una copia del trigger'
  END AS status,
  count(*) AS encontrados
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
WHERE t.tgname = 'trg_prevent_profile_self_privilege_escalation'
  AND c.relname = 'profiles';
