-- ═══════════════════════════════════════════════════════════════════════════
-- 07_verify_foreign_keys.sql — ATHRON: integridad referencial, FKs huérfanas
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SOLO LECTURA — pero con una excepción de diseño OBLIGATORIA que debes
-- conocer antes de ejecutar:
--
--   Este archivo usa DOS TABLAS TEMPORALES DE SESIÓN (_fk_check y
--   _clases_huerfanas). Son indispensables aquí y solo aquí en toda la
--   auditoría, por esta razón concreta:
--
--   En PostgreSQL, "SELECT count(*) FROM profiles" falla en el PARSEO
--   (error 42P01 "relation does not exist") si profiles no existe —
--   ANTES de que cualquier CASE/WHERE/IF pueda evaluarse. Ningún SQL
--   estático puede evitarlo. La única forma de comprobar de forma segura
--   los datos de una tabla que PODRÍA no existir (que es justo lo que
--   esta auditoría necesita poder hacer) es con SQL dinámico (EXECUTE)
--   dentro de un bloque protegido por to_regclass(...) IS NOT NULL, y
--   volcar cada resultado a algún lado visible — de ahí la tabla temporal.
--
--   Ambas tablas son de sesión (ON COMMIT PRESERVE ROWS por defecto en
--   TEMP, pero se destruyen solas al cerrar la conexión del SQL Editor).
--   No se crea ni modifica NINGÚN objeto persistente. No hay INSERT/UPDATE/
--   DELETE sobre tablas reales del proyecto — todo INSERT aquí es sobre
--   las tablas temporales mismas.
--
-- Cada check que depende de una tabla ausente se marca '⏭ OMITIDO' (no
-- '❌ ERROR') y sigue con el resto — nunca detiene el diagnóstico.
-- ═══════════════════════════════════════════════════════════════════════════


-- ─── 1. Todas las foreign keys declaradas (catálogo — siempre seguro) ───────
SELECT
  conname AS constraint_name,
  conrelid::regclass::text AS table_name,
  confrelid::regclass::text AS references_table,
  CASE confdeltype
    WHEN 'a' THEN 'NO ACTION'
    WHEN 'r' THEN 'RESTRICT'
    WHEN 'c' THEN 'CASCADE'
    WHEN 'n' THEN 'SET NULL'
    WHEN 'd' THEN 'SET DEFAULT'
  END AS on_delete,
  pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE contype = 'f'
  AND connamespace = 'public'::regnamespace
ORDER BY table_name, constraint_name;


-- ─── 2. Preparar tablas temporales de sesión ──────────────────────────────────
DROP TABLE IF EXISTS _fk_check;
CREATE TEMP TABLE _fk_check (
  seccion    TEXT,
  check_name TEXT,
  status     TEXT,
  detalle    TEXT
);

DROP TABLE IF EXISTS _clases_huerfanas;
CREATE TEMP TABLE _clases_huerfanas (
  id UUID, nombre TEXT, fecha DATE, coach_id UUID, box_id UUID
);


-- ─── 3. Ejecutar todos los checks, cada uno protegido por to_regclass() ──────
DO $$
DECLARE
  has_profiles                boolean := to_regclass('public.profiles') IS NOT NULL;
  has_boxes                   boolean := to_regclass('public.boxes') IS NOT NULL;
  has_planes                  boolean := to_regclass('public.planes') IS NOT NULL;
  has_clases                  boolean := to_regclass('public.clases') IS NOT NULL;
  has_reservas                boolean := to_regclass('public.reservas') IS NOT NULL;
  has_membresias              boolean := to_regclass('public.membresias') IS NOT NULL;
  has_atleta_pr_marcas        boolean := to_regclass('public.atleta_pr_marcas') IS NOT NULL;
  has_atleta_skills           boolean := to_regclass('public.atleta_skills') IS NOT NULL;
  has_atleta_skill_historial  boolean := to_regclass('public.atleta_skill_historial') IS NOT NULL;
  has_atleta_objetivos        boolean := to_regclass('public.atleta_objetivos') IS NOT NULL;
  has_atleta_perfil_deportivo boolean := to_regclass('public.atleta_perfil_deportivo') IS NOT NULL;
  has_clase_scores            boolean := to_regclass('public.clase_scores') IS NOT NULL;
  has_ranking_point_events    boolean := to_regclass('public.ranking_point_events') IS NOT NULL;
  has_ranking_monthly_awards  boolean := to_regclass('public.ranking_monthly_awards') IS NOT NULL;
  has_seguimientos_atleta     boolean := to_regclass('public.seguimientos_atleta') IS NOT NULL;
  has_box_subscriptions       boolean := to_regclass('public.box_subscriptions') IS NOT NULL;
  has_box_feature_overrides   boolean := to_regclass('public.box_feature_overrides') IS NOT NULL;
  has_plans                   boolean := to_regclass('public.plans') IS NOT NULL;
  v_count BIGINT;
BEGIN

  -- ── §2 box_id: NULL / huérfano ──────────────────────────────────────────
  IF has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.profiles WHERE box_id IS NULL' INTO v_count;
    INSERT INTO _fk_check VALUES ('2', 'profiles.box_id NULL', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO (columna NOT NULL, no debería pasar)' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('2', 'profiles.box_id NULL', '⏭ OMITIDO', 'tabla profiles no existe — ver 02_verify_schema.sql');
  END IF;

  IF has_profiles AND has_boxes THEN
    EXECUTE 'SELECT count(*) FROM public.profiles p WHERE p.box_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.boxes b WHERE b.id = p.box_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('2', 'profiles.box_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('2', 'profiles.box_id huérfano', '⏭ OMITIDO', 'falta profiles o boxes');
  END IF;

  IF has_planes THEN
    EXECUTE 'SELECT count(*) FROM public.planes WHERE box_id IS NULL' INTO v_count;
    INSERT INTO _fk_check VALUES ('2', 'planes.box_id NULL', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO (columna NOT NULL, no debería pasar)' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('2', 'planes.box_id NULL', '⏭ OMITIDO', 'tabla planes no existe');
  END IF;

  IF has_planes AND has_boxes THEN
    EXECUTE 'SELECT count(*) FROM public.planes pl WHERE pl.box_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.boxes b WHERE b.id = pl.box_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('2', 'planes.box_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('2', 'planes.box_id huérfano', '⏭ OMITIDO', 'falta planes o boxes');
  END IF;

  IF has_clases THEN
    EXECUTE 'SELECT count(*) FROM public.clases WHERE box_id IS NULL' INTO v_count;
    INSERT INTO _fk_check VALUES ('2', 'clases.box_id NULL (huérfanas, invisibles salvo super_admin)', CASE WHEN v_count = 0 THEN 'OK' ELSE '⚠ ADVERTENCIA' END, v_count || ' filas — resolver manualmente antes de SET NOT NULL');
  ELSE
    INSERT INTO _fk_check VALUES ('2', 'clases.box_id NULL', '⏭ OMITIDO', 'tabla clases no existe');
  END IF;

  IF has_clases AND has_boxes THEN
    EXECUTE 'SELECT count(*) FROM public.clases c WHERE c.box_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.boxes b WHERE b.id = c.box_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('2', 'clases.box_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('2', 'clases.box_id huérfano', '⏭ OMITIDO', 'falta clases o boxes');
  END IF;

  -- ── §3 detalle de clases huérfanas (para decidir a qué box asignarlas) ──
  IF has_clases THEN
    INSERT INTO _clases_huerfanas
      SELECT id, nombre, fecha, coach_id, box_id FROM public.clases WHERE box_id IS NULL;
  END IF;

  -- ── §4 núcleo de negocio ─────────────────────────────────────────────────
  IF has_reservas AND has_clases THEN
    EXECUTE 'SELECT count(*) FROM public.reservas r WHERE NOT EXISTS (SELECT 1 FROM public.clases c WHERE c.id = r.clase_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'reservas.clase_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'reservas.clase_id huérfano', '⏭ OMITIDO', 'falta reservas o clases');
  END IF;

  IF has_reservas AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.reservas r WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = r.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'reservas.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'reservas.usuario_id huérfano', '⏭ OMITIDO', 'falta reservas o profiles');
  END IF;

  IF has_membresias AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.membresias m WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = m.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'membresias.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'membresias.usuario_id huérfano', '⏭ OMITIDO', 'falta membresias o profiles');
  END IF;

  IF has_membresias AND has_planes THEN
    EXECUTE 'SELECT count(*) FROM public.membresias m WHERE NOT EXISTS (SELECT 1 FROM public.planes pl WHERE pl.id = m.plan_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'membresias.plan_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'membresias.plan_id huérfano', '⏭ OMITIDO', 'falta membresias o planes');
  END IF;

  IF has_clases AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.clases c WHERE c.coach_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = c.coach_id AND p.rol IN (''admin'', ''coach'', ''box_admin''))' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'clases.coach_id sin rol admin/coach/box_admin', CASE WHEN v_count = 0 THEN 'OK' ELSE '⚠ ADVERTENCIA (bypass histórico de trg_validate_coach)' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'clases.coach_id sin rol válido', '⏭ OMITIDO', 'falta clases o profiles');
  END IF;

  IF has_atleta_pr_marcas AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.atleta_pr_marcas a WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = a.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'atleta_pr_marcas.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'atleta_pr_marcas.usuario_id huérfano', '⏭ OMITIDO', 'falta atleta_pr_marcas o profiles');
  END IF;

  IF has_atleta_skills AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.atleta_skills a WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = a.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'atleta_skills.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'atleta_skills.usuario_id huérfano', '⏭ OMITIDO', 'falta atleta_skills o profiles');
  END IF;

  IF has_atleta_skill_historial AND has_atleta_skills THEN
    EXECUTE 'SELECT count(*) FROM public.atleta_skill_historial h WHERE NOT EXISTS (SELECT 1 FROM public.atleta_skills s WHERE s.id = h.skill_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'atleta_skill_historial.skill_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'atleta_skill_historial.skill_id huérfano', '⏭ OMITIDO', 'falta atleta_skill_historial o atleta_skills');
  END IF;

  IF has_atleta_objetivos AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.atleta_objetivos a WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = a.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'atleta_objetivos.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'atleta_objetivos.usuario_id huérfano', '⏭ OMITIDO', 'falta atleta_objetivos o profiles');
  END IF;

  IF has_atleta_perfil_deportivo AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.atleta_perfil_deportivo a WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = a.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('4', 'atleta_perfil_deportivo.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('4', 'atleta_perfil_deportivo.usuario_id huérfano', '⏭ OMITIDO', 'falta atleta_perfil_deportivo o profiles');
  END IF;

  -- ── §5 clase_scores, ranking, seguimientos, plans/subscriptions ─────────
  IF has_clase_scores AND has_clases THEN
    EXECUTE 'SELECT count(*) FROM public.clase_scores cs WHERE NOT EXISTS (SELECT 1 FROM public.clases c WHERE c.id = cs.clase_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'clase_scores.clase_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('5', 'clase_scores.clase_id huérfano', '⏭ OMITIDO', 'falta clase_scores o clases');
  END IF;

  IF has_clase_scores AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.clase_scores cs WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = cs.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'clase_scores.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('5', 'clase_scores.usuario_id huérfano', '⏭ OMITIDO', 'falta clase_scores o profiles');
  END IF;

  IF has_ranking_point_events AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.ranking_point_events r WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = r.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'ranking_point_events.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('5', 'ranking_point_events.usuario_id huérfano', '⏭ OMITIDO', 'falta ranking_point_events o profiles');
  END IF;

  IF has_ranking_point_events AND has_boxes THEN
    EXECUTE 'SELECT count(*) FROM public.ranking_point_events r WHERE NOT EXISTS (SELECT 1 FROM public.boxes b WHERE b.id = r.box_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'ranking_point_events.box_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('5', 'ranking_point_events.box_id huérfano', '⏭ OMITIDO', 'falta ranking_point_events o boxes');
  END IF;

  IF has_ranking_monthly_awards AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.ranking_monthly_awards r WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = r.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'ranking_monthly_awards.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('5', 'ranking_monthly_awards.usuario_id huérfano', '⏭ OMITIDO', 'falta ranking_monthly_awards o profiles');
  END IF;

  IF has_seguimientos_atleta AND has_profiles THEN
    EXECUTE 'SELECT count(*) FROM public.seguimientos_atleta s WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = s.usuario_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'seguimientos_atleta.usuario_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');

    EXECUTE 'SELECT count(*) FROM public.seguimientos_atleta s WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = s.autor_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'seguimientos_atleta.autor_id huérfano (ON DELETE RESTRICT)', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('5', 'seguimientos_atleta.usuario_id/autor_id huérfano', '⏭ OMITIDO', 'falta seguimientos_atleta o profiles');
  END IF;

  IF has_box_subscriptions AND has_boxes THEN
    EXECUTE 'SELECT count(*) FROM public.box_subscriptions bs WHERE NOT EXISTS (SELECT 1 FROM public.boxes b WHERE b.id = bs.box_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'box_subscriptions.box_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('5', 'box_subscriptions.box_id huérfano', '⏭ OMITIDO', 'falta box_subscriptions o boxes');
  END IF;

  IF has_box_subscriptions AND has_plans THEN
    EXECUTE 'SELECT count(*) FROM public.box_subscriptions bs WHERE NOT EXISTS (SELECT 1 FROM public.plans p WHERE p.id = bs.plan_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'box_subscriptions.plan_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('5', 'box_subscriptions.plan_id huérfano', '⏭ OMITIDO', 'falta box_subscriptions o plans');
  END IF;

  IF has_box_feature_overrides AND has_boxes THEN
    EXECUTE 'SELECT count(*) FROM public.box_feature_overrides bfo WHERE NOT EXISTS (SELECT 1 FROM public.boxes b WHERE b.id = bfo.box_id)' INTO v_count;
    INSERT INTO _fk_check VALUES ('5', 'box_feature_overrides.box_id huérfano', CASE WHEN v_count = 0 THEN 'OK' ELSE '❌ CRÍTICO' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('5', 'box_feature_overrides.box_id huérfano', '⏭ OMITIDO', 'falta box_feature_overrides o boxes');
  END IF;

  -- ── §6 eventos de ranking 'achievement' de PR/RM huérfanos ──────────────
  IF has_ranking_point_events AND has_atleta_pr_marcas THEN
    EXECUTE $q$
      SELECT count(*) FROM public.ranking_point_events rpe
      WHERE rpe.event_type = 'achievement'
        AND rpe.metadata->>'marca_id' IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM public.atleta_pr_marcas apm WHERE apm.id = (rpe.metadata->>'marca_id')::uuid)
    $q$ INTO v_count;
    INSERT INTO _fk_check VALUES ('6', 'ranking_point_events achievement PR huérfano (marca borrada)', CASE WHEN v_count = 0 THEN 'OK' ELSE '⚠ ADVERTENCIA (ver diagnostic-orphan-pr-ranking-events.sql ya existente en el repo)' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('6', 'ranking_point_events achievement PR huérfano', '⏭ OMITIDO', 'falta ranking_point_events o atleta_pr_marcas');
  END IF;

  -- ── §7 reservas cruzando boxes ───────────────────────────────────────────
  IF has_reservas AND has_profiles AND has_clases THEN
    EXECUTE $q$
      SELECT count(*) FROM public.reservas r
      JOIN public.profiles p ON p.id = r.usuario_id
      JOIN public.clases c ON c.id = r.clase_id
      WHERE c.box_id IS NOT NULL AND p.box_id IS NOT NULL AND c.box_id <> p.box_id
    $q$ INTO v_count;
    INSERT INTO _fk_check VALUES ('7', 'reservas cruzando boxes (socio de box A en clase de box B)', CASE WHEN v_count = 0 THEN 'OK' ELSE '⚠ ADVERTENCIA (probablemente datos anteriores al fix de aislamiento)' END, v_count || ' filas');
  ELSE
    INSERT INTO _fk_check VALUES ('7', 'reservas cruzando boxes', '⏭ OMITIDO', 'falta reservas, profiles o clases');
  END IF;

END $$;


-- ─── 4. Resultado: checklist completo ─────────────────────────────────────────
SELECT seccion, check_name, status, detalle
FROM _fk_check
ORDER BY
  CASE WHEN status LIKE '❌%' THEN 0 WHEN status LIKE '⚠%' THEN 1 WHEN status LIKE '⏭%' THEN 2 ELSE 3 END,
  seccion, check_name;

-- ─── 5. Resultado: detalle de clases huérfanas (si las hay) ─────────────────
SELECT * FROM _clases_huerfanas ORDER BY fecha DESC;
