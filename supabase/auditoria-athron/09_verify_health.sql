-- ═══════════════════════════════════════════════════════════════════════════
-- 09_verify_health.sql — ATHRON: resumen final de salud (✅ / ⚠ / ⏭ / ❌)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SOLO LECTURA — con la misma excepción de diseño que 07 y 08 (ver ahí para
-- la explicación completa): usa UNA tabla TEMPORAL de sesión (_health_check),
-- indispensable porque varios checks necesitan leer datos de tablas
-- (profiles, clases, reservas, boxes) que podrían no existir — que es
-- precisamente parte de lo que esta auditoría diagnostica. SQL estático no
-- puede hacer "FROM tabla_que_podría_no_existir" sin fallar en el parseo
-- ANTES de evaluar cualquier condición; solo EXECUTE dinámico protegido por
-- to_regclass() lo permite. La tabla es de sesión, se destruye sola al
-- cerrar la conexión, y no se toca ningún objeto persistente ni tabla real.
--
-- CORRECCIÓN respecto a la versión anterior: aquella usaba dos sentencias
-- "WITH checks AS (...) SELECT ..." separadas por ";" y una tercera
-- "SELECT ... FROM checks" SIN su propio WITH — inválido, porque un CTE
-- solo vive dentro de la sentencia que lo declara. Aquí se resuelve
-- ejecutando cada check UNA sola vez dentro de un DO, guardando el
-- resultado en la tabla temporal, y leyendo esa tabla con un único SELECT
-- final (detalle) — no depende de un CTE ajeno.
--
-- El SELECT de detalle es la ÚNICA sentencia final a propósito: el SQL
-- Editor de Supabase solo muestra el resultado del último statement de la
-- ejecución, así que debe haber un solo SELECT al final para ver las 18
-- filas de detalle en una sola pasada (correr el archivo completo, no un
-- SELECT aislado — _health_check es TEMP y no existe fuera de esta sesión).
--
-- Es autocontenido: puede ejecutarse solo, sin correr antes 01-08.
-- ═══════════════════════════════════════════════════════════════════════════

DROP TABLE IF EXISTS _health_check;
CREATE TEMP TABLE _health_check (
  archivo_fuente TEXT,
  check_name     TEXT,
  status         TEXT
);

DO $$
DECLARE
  has_profiles  boolean := to_regclass('public.profiles') IS NOT NULL;
  has_boxes     boolean := to_regclass('public.boxes') IS NOT NULL;
  has_clases    boolean := to_regclass('public.clases') IS NOT NULL;
  has_reservas  boolean := to_regclass('public.reservas') IS NOT NULL;
  has_rpe       boolean := to_regclass('public.ranking_point_events') IS NOT NULL;
  v_bool BOOLEAN;
  v_count BIGINT;
BEGIN

  -- (02) Tablas núcleo existen — catálogo, siempre seguro sin EXECUTE
  SELECT count(*) = 6 INTO v_bool
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
    AND c.relname IN ('profiles', 'boxes', 'clases', 'reservas', 'membresias', 'planes');
  INSERT INTO _health_check VALUES ('02', 'Tablas núcleo (profiles, boxes, clases, reservas, membresias, planes)', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);

  -- (02) enum user_role incluye box_admin
  SELECT EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'user_role' AND e.enumlabel = 'box_admin'
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('02', 'Enum user_role incluye box_admin', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);

  -- (03) RLS habilitado en todas las tablas públicas existentes
  SELECT NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('03', 'RLS habilitado en todas las tablas públicas existentes', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);

  -- (03) ranking_point_events sin policy INSERT abierta (solo aplica si la tabla existe)
  IF has_rpe THEN
    SELECT NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ranking_point_events' AND cmd = 'INSERT'
    ) INTO v_bool;
    INSERT INTO _health_check VALUES ('03', 'ranking_point_events sin policy INSERT abierta', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);
  ELSE
    INSERT INTO _health_check VALUES ('03', 'ranking_point_events sin policy INSERT abierta', '⏭ OMITIDO (tabla no existe)');
  END IF;

  -- (03) vistas legacy no expuestas a anon/authenticated (solo SELECT: es lo
  -- único que migration-hotfix-security-pilot.sql revoca y lo único que
  -- constituye fuga de datos vía estas vistas de solo lectura)
  SELECT NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name IN ('membresia_actual', 'alertas_membresia', 'reservas_con_cupo')
      AND grantee IN ('anon', 'authenticated')
      AND privilege_type = 'SELECT'
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('03', 'Vistas legacy no expuestas a anon/authenticated', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);

  -- (04) trigger on_auth_user_created activo
  SELECT EXISTS (
    SELECT 1 FROM information_schema.triggers
    WHERE trigger_schema = 'auth' AND event_object_table = 'users' AND trigger_name = 'on_auth_user_created'
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('04', 'Trigger on_auth_user_created activo', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);

  -- (04) handle_new_user endurecida
  SELECT EXISTS (
    SELECT 1 FROM pg_proc WHERE proname = 'handle_new_user' AND pronamespace = 'public'::regnamespace
      AND prosrc LIKE '%v_rol IN (''coach'', ''admin'')%'
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('04', 'handle_new_user() bloquea auto-elevación a coach/admin', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR (ver 04_verify_triggers.sql §3)' END);

  -- (04) trigger anti-escalación en profiles
  SELECT EXISTS (
    SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    WHERE t.tgname = 'trg_prevent_profile_self_privilege_escalation' AND c.relname = 'profiles'
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('04', 'Trigger anti-auto-escalación en profiles activo', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR (riesgo de auto-escalación de privilegios)' END);

  -- (04) check_reserva_cupo con lock + security definer
  SELECT EXISTS (
    SELECT 1 FROM pg_proc WHERE proname = 'check_reserva_cupo' AND pronamespace = 'public'::regnamespace
      AND prosecdef = true AND prosrc LIKE '%FOR UPDATE%'
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('04', 'check_reserva_cupo() con FOR UPDATE + SECURITY DEFINER', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);

  -- (05) is_admin/is_coach_or_admin reconocen box_admin
  SELECT count(*) = 2 INTO v_bool
  FROM pg_proc WHERE proname IN ('is_admin', 'is_coach_or_admin')
    AND pronamespace = 'public'::regnamespace AND prosrc LIKE '%box_admin%';
  INSERT INTO _health_check VALUES ('05', 'is_admin()/is_coach_or_admin() reconocen box_admin', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR (CONSOLIDADO §0.1 no aplicado del todo)' END);

  -- (05) funciones SECURITY DEFINER con search_path fijo
  SELECT NOT EXISTS (
    SELECT 1 FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND prosecdef = true
      AND (proconfig IS NULL OR NOT EXISTS (SELECT 1 FROM unnest(proconfig) c WHERE c LIKE 'search_path=%'))
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('05', 'Funciones SECURITY DEFINER con search_path fijo', CASE WHEN v_bool THEN '✅ OK' ELSE '⚠ ADVERTENCIA (ver 08_verify_security.sql §3)' END);

  -- (07) profiles.box_id sin NULL ni huérfanos — requiere EXECUTE protegido
  IF has_profiles AND has_boxes THEN
    EXECUTE $q$
      SELECT NOT EXISTS (SELECT 1 FROM public.profiles WHERE box_id IS NULL)
         AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE NOT EXISTS (SELECT 1 FROM public.boxes b WHERE b.id = p.box_id))
    $q$ INTO v_bool;
    INSERT INTO _health_check VALUES ('07', 'profiles.box_id: sin NULL ni huérfanos', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);
  ELSE
    INSERT INTO _health_check VALUES ('07', 'profiles.box_id: sin NULL ni huérfanos', '⏭ OMITIDO (falta profiles o boxes)');
  END IF;

  -- (07) clases.box_id sin huérfanos (NULL se reporta aparte, es tolerado)
  IF has_clases AND has_boxes THEN
    EXECUTE $q$
      SELECT NOT EXISTS (SELECT 1 FROM public.clases c WHERE c.box_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.boxes b WHERE b.id = c.box_id))
    $q$ INTO v_bool;
    INSERT INTO _health_check VALUES ('07', 'clases.box_id: sin huérfanos', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);

    EXECUTE 'SELECT count(*) FROM public.clases WHERE box_id IS NULL' INTO v_count;
    INSERT INTO _health_check VALUES ('07', 'clases.box_id: filas NULL', CASE WHEN v_count = 0 THEN '✅ OK' ELSE '⚠ ADVERTENCIA (' || v_count || ' filas — ver 07_verify_foreign_keys.sql)' END);
  ELSE
    INSERT INTO _health_check VALUES ('07', 'clases.box_id: sin huérfanos', '⏭ OMITIDO (falta clases o boxes)');
    INSERT INTO _health_check VALUES ('07', 'clases.box_id: filas NULL', '⏭ OMITIDO (falta clases)');
  END IF;

  -- (07) reservas sin huérfanos
  IF has_reservas AND has_clases AND has_profiles THEN
    EXECUTE $q$
      SELECT NOT EXISTS (SELECT 1 FROM public.reservas r WHERE NOT EXISTS (SELECT 1 FROM public.clases c WHERE c.id = r.clase_id))
         AND NOT EXISTS (SELECT 1 FROM public.reservas r WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = r.usuario_id))
    $q$ INTO v_bool;
    INSERT INTO _health_check VALUES ('07', 'reservas: sin huérfanos', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);

    EXECUTE $q$
      SELECT NOT EXISTS (
        SELECT 1 FROM public.reservas r
        JOIN public.profiles p ON p.id = r.usuario_id
        JOIN public.clases c ON c.id = r.clase_id
        WHERE c.box_id IS NOT NULL AND p.box_id IS NOT NULL AND c.box_id <> p.box_id
      )
    $q$ INTO v_bool;
    INSERT INTO _health_check VALUES ('07', 'Sin reservas cruzando boxes', CASE WHEN v_bool THEN '✅ OK' ELSE '⚠ ADVERTENCIA' END);
  ELSE
    INSERT INTO _health_check VALUES ('07', 'reservas: sin huérfanos', '⏭ OMITIDO (falta reservas, clases o profiles)');
    INSERT INTO _health_check VALUES ('07', 'Sin reservas cruzando boxes', '⏭ OMITIDO (falta reservas, clases o profiles)');
  END IF;

  -- (08) sin grants directos a PUBLIC
  SELECT NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'public' AND grantee = 'PUBLIC'
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('08', 'Sin grants directos a PUBLIC sobre tablas', CASE WHEN v_bool THEN '✅ OK' ELSE '⚠ ADVERTENCIA' END);

  -- (08) funciones administrativas no expuestas
  SELECT NOT EXISTS (
    SELECT 1 FROM information_schema.role_routine_grants
    WHERE routine_schema = 'public'
      AND routine_name IN ('execute_box_deletion_postgres', 'box_deletion_job_is_complete', 'admin_insert_reserva', 'admin_insert_clase_score')
      AND grantee IN ('anon', 'authenticated', 'PUBLIC')
  ) INTO v_bool;
  INSERT INTO _health_check VALUES ('08', 'Funciones administrativas no ejecutables por anon/authenticated', CASE WHEN v_bool THEN '✅ OK' ELSE '❌ ERROR' END);

END $$;


-- ─── Detalle completo (única sentencia final — ver nota arriba) ────────────
SELECT archivo_fuente, check_name, status
FROM _health_check
ORDER BY
  CASE WHEN status LIKE '❌%' THEN 0 WHEN status LIKE '⚠%' THEN 1 WHEN status LIKE '⏭%' THEN 2 ELSE 3 END,
  archivo_fuente, check_name;
