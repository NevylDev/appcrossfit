-- ═══════════════════════════════════════════════════════════════════════════
-- 06_verify_views.sql — ATHRON: las vistas legacy existen y son consultables
-- ═══════════════════════════════════════════════════════════════════════════
--
-- SOLO LECTURA (usa una tabla TEMPORAL de sesión para acumular resultados;
-- desaparece sola al cerrar la conexión del SQL Editor — no persiste nada).
--
-- Nota de contexto (migration-hotfix-security-pilot.sql): estas 3 vistas ya
-- NO son usadas por la app — son legacy de schema/migrations. Se revocó su
-- SELECT para anon/authenticated (ver 03_verify_rls.sql sección 4). Aun así
-- deben seguir siendo válidas/consultables por postgres/service_role, porque
-- borrarlas o dejarlas rotas sin decisión explícita no está en el alcance de
-- esta auditoría.
-- ═══════════════════════════════════════════════════════════════════════════

DROP TABLE IF EXISTS _view_check;
CREATE TEMP TABLE _view_check (
  view_name TEXT,
  status TEXT,
  detail TEXT
);

DO $$
DECLARE
  v_count INT;
BEGIN
  BEGIN
    EXECUTE 'SELECT count(*) FROM public.membresia_actual' INTO v_count;
    INSERT INTO _view_check VALUES ('membresia_actual', 'OK', v_count || ' filas visibles para el rol actual');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO _view_check VALUES ('membresia_actual', '❌ ERROR AL CONSULTAR', SQLERRM);
  END;

  BEGIN
    EXECUTE 'SELECT count(*) FROM public.alertas_membresia' INTO v_count;
    INSERT INTO _view_check VALUES ('alertas_membresia', 'OK', v_count || ' filas visibles para el rol actual');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO _view_check VALUES ('alertas_membresia', '❌ ERROR AL CONSULTAR', SQLERRM);
  END;

  BEGIN
    EXECUTE 'SELECT count(*) FROM public.reservas_con_cupo' INTO v_count;
    INSERT INTO _view_check VALUES ('reservas_con_cupo', 'OK', v_count || ' filas visibles para el rol actual');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO _view_check VALUES ('reservas_con_cupo', '❌ ERROR AL CONSULTAR', SQLERRM);
  END;
END $$;

SELECT * FROM _view_check ORDER BY status DESC, view_name;


-- ─── 2. Columnas actuales de cada vista (para detectar drift silencioso) ─────
-- Si una columna que la vista referencia fue renombrada/eliminada en la tabla
-- base, la vista deja de ser válida (el bloque anterior ya lo habría
-- capturado como ERROR). Esto es solo para inspección visual del "shape" actual.
SELECT
  table_name AS view_name,
  column_name,
  ordinal_position,
  data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('membresia_actual', 'alertas_membresia', 'reservas_con_cupo')
ORDER BY table_name, ordinal_position;


-- ─── 3. reservas_con_cupo es legacy — confirma que la app usa clases_cupo_ocupado() ─
-- Nota (patch-clase-cupo-socio.sql): "La app usa clases_cupo_ocupado() para
-- cupos actuales" — reservas_con_cupo NO se mantiene sincronizada con ese
-- criterio (cuenta cupo con su propia subquery, potencialmente distinta).
-- Esto es informativo, no un error: solo para que no se use por error como
-- fuente de verdad de cupo real.
SELECT 'reservas_con_cupo es legacy — la fuente de verdad de cupo actual es la función clases_cupo_ocupado(), no esta vista.' AS nota;
