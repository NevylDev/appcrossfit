-- ATHRON — Box deletion jobs (proceso persistente, recuperable e idempotente)
-- Fecha: 2026-07-24
--
-- Problema: delete-box.ts hacía DELETE secuenciales sin transacción global.
-- Además seguimientos_atleta.autor_id → profiles(id) ON DELETE RESTRICT
-- puede bloquear el borrado de profiles a mitad de camino.
--
-- Solución: bitácora box_deletion_jobs + RPC SECURITY DEFINER transaccional
-- para PostgreSQL; Storage y Auth se limpian fuera de la TX y se reintentan
-- por operation_id.

-- ─── Tabla (sin FKs a boxes/profiles/auth.users) ─────────────────────────────

CREATE TABLE IF NOT EXISTS public.box_deletion_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  box_id UUID NOT NULL,
  box_slug TEXT,
  box_name TEXT,
  requested_by_user_id UUID,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'postgres_in_progress',
      'postgres_failed',
      'postgres_completed',
      'cleanup_in_progress',
      'cleanup_partial',
      'completed'
    )),
  profile_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  auth_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  storage_object_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  auth_failed_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  storage_failed_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  postgres_attempts INTEGER NOT NULL DEFAULT 0,
  storage_attempts INTEGER NOT NULL DEFAULT 0,
  auth_attempts INTEGER NOT NULL DEFAULT 0,
  postgres_completed_at TIMESTAMPTZ,
  storage_completed_at TIMESTAMPTZ,
  auth_completed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.box_deletion_jobs IS
  'Bitácora de borrado permanente de boxes. Sin FKs: debe sobrevivir al DELETE del box.';

CREATE INDEX IF NOT EXISTS idx_box_deletion_jobs_box_id
  ON public.box_deletion_jobs (box_id);

CREATE INDEX IF NOT EXISTS idx_box_deletion_jobs_status
  ON public.box_deletion_jobs (status);

-- Un solo job activo por box; se permite historial de completed.
CREATE UNIQUE INDEX IF NOT EXISTS uq_box_deletion_jobs_active_box
  ON public.box_deletion_jobs (box_id)
  WHERE status <> 'completed';

ALTER TABLE public.box_deletion_jobs ENABLE ROW LEVEL SECURITY;

-- Sin policies para authenticated/anon: solo service_role / SECURITY DEFINER.
REVOKE ALL ON public.box_deletion_jobs FROM PUBLIC;
REVOKE ALL ON public.box_deletion_jobs FROM anon;
REVOKE ALL ON public.box_deletion_jobs FROM authenticated;
GRANT ALL ON public.box_deletion_jobs TO service_role;

-- ─── Helpers de estado ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.box_deletion_job_is_complete(j public.box_deletion_jobs)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    j.postgres_completed_at IS NOT NULL
    AND j.storage_completed_at IS NOT NULL
    AND j.auth_completed_at IS NOT NULL
    AND COALESCE(jsonb_array_length(j.storage_failed_paths), 0) = 0
    AND COALESCE(jsonb_array_length(j.auth_failed_user_ids), 0) = 0;
$$;

REVOKE ALL ON FUNCTION public.box_deletion_job_is_complete(public.box_deletion_jobs) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.box_deletion_job_is_complete(public.box_deletion_jobs) FROM anon;
REVOKE ALL ON FUNCTION public.box_deletion_job_is_complete(public.box_deletion_jobs) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.box_deletion_job_is_complete(public.box_deletion_jobs) TO service_role;

-- ─── RPC: borrado PostgreSQL atómico ─────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.execute_box_deletion_postgres(
  p_operation_id UUID
)
RETURNS public.box_deletion_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job public.box_deletion_jobs;
  v_box RECORD;
  v_profile_ids UUID[];
  v_clase_ids UUID[];
  -- Debe coincidir con APP_CONFIG.DEFAULT_BOX_SLUG en la app.
  v_demo_slug TEXT := 'parabellum-cross';
BEGIN
  -- Reclamar job (compare-and-swap). Evita doble ejecución destructiva.
  UPDATE public.box_deletion_jobs j
  SET
    status = 'postgres_in_progress',
    postgres_attempts = j.postgres_attempts + 1,
    last_error = NULL,
    updated_at = now()
  WHERE j.id = p_operation_id
    AND j.status IN ('pending', 'postgres_failed')
  RETURNING * INTO v_job;

  IF NOT FOUND THEN
    SELECT * INTO v_job
    FROM public.box_deletion_jobs
    WHERE id = p_operation_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'BOX_DELETION_JOB_NOT_FOUND';
    END IF;

    -- Ya reclamado o ya avanzado: no repetir DELETE destructivos.
    IF v_job.postgres_completed_at IS NOT NULL
       OR v_job.status IN (
         'postgres_completed',
         'cleanup_in_progress',
         'cleanup_partial',
         'completed'
       ) THEN
      RETURN v_job;
    END IF;

    IF v_job.status = 'postgres_in_progress' THEN
      RAISE EXCEPTION 'BOX_DELETION_POSTGRES_IN_PROGRESS';
    END IF;

    RAISE EXCEPTION 'BOX_DELETION_INVALID_STATUS:%', v_job.status;
  END IF;

  -- Bloque anidado = savepoint: si falla, los DELETE hacen rollback
  -- pero el claim + status postgres_failed SÍ persisten.
  BEGIN
    SELECT id, slug, name, status
    INTO v_box
    FROM public.boxes
    WHERE id = v_job.box_id
    FOR UPDATE;

    IF NOT FOUND THEN
      UPDATE public.box_deletion_jobs
      SET
        status = 'postgres_completed',
        postgres_completed_at = COALESCE(postgres_completed_at, now()),
        updated_at = now(),
        last_error = NULL
      WHERE id = v_job.id
      RETURNING * INTO v_job;
      RETURN v_job;
    END IF;

    IF lower(v_box.slug) = lower(v_demo_slug) THEN
      RAISE EXCEPTION 'BOX_DELETION_DEMO_BLOCKED';
    END IF;

    IF v_box.status = 'active' THEN
      RAISE EXCEPTION 'BOX_DELETION_BOX_ACTIVE';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.box_id = v_job.box_id AND p.is_super_admin IS TRUE
    ) THEN
      RAISE EXCEPTION 'BOX_DELETION_SUPER_ADMIN_PRESENT';
    END IF;

    SELECT COALESCE(array_agg(p.id), ARRAY[]::UUID[])
    INTO v_profile_ids
    FROM public.profiles p
    WHERE p.box_id = v_job.box_id;

    UPDATE public.boxes
    SET owner_user_id = NULL
    WHERE id = v_job.box_id;

    -- CRÍTICO: seguimientos.autor_id ON DELETE RESTRICT → antes de profiles
    DELETE FROM public.seguimientos_atleta
    WHERE box_id = v_job.box_id;

    SELECT COALESCE(array_agg(DISTINCT c.id), ARRAY[]::UUID[])
    INTO v_clase_ids
    FROM (
      SELECT id FROM public.clases WHERE box_id = v_job.box_id
      UNION
      SELECT r.clase_id
      FROM public.reservas r
      WHERE cardinality(v_profile_ids) > 0
        AND r.usuario_id = ANY (v_profile_ids)
    ) c;

    IF cardinality(v_clase_ids) > 0 THEN
      DELETE FROM public.clase_scores WHERE clase_id = ANY (v_clase_ids);
      DELETE FROM public.reservas WHERE clase_id = ANY (v_clase_ids);
      DELETE FROM public.clases WHERE id = ANY (v_clase_ids);
    END IF;

    IF cardinality(v_profile_ids) > 0 THEN
      DELETE FROM public.clase_scores WHERE usuario_id = ANY (v_profile_ids);
      DELETE FROM public.reservas WHERE usuario_id = ANY (v_profile_ids);
      DELETE FROM public.membresias WHERE usuario_id = ANY (v_profile_ids);
      DELETE FROM public.atleta_pr_marcas WHERE usuario_id = ANY (v_profile_ids);
      DELETE FROM public.atleta_skills WHERE usuario_id = ANY (v_profile_ids);
      DELETE FROM public.atleta_objetivos WHERE usuario_id = ANY (v_profile_ids);
      DELETE FROM public.atleta_perfil_deportivo WHERE usuario_id = ANY (v_profile_ids);

      BEGIN
        DELETE FROM public.atleta_skill_historial
        WHERE usuario_id = ANY (v_profile_ids);
      EXCEPTION
        WHEN undefined_table THEN
          NULL;
      END;

      DELETE FROM public.ranking_point_events
      WHERE usuario_id = ANY (v_profile_ids);
      DELETE FROM public.ranking_monthly_awards
      WHERE usuario_id = ANY (v_profile_ids);
    END IF;

    DELETE FROM public.ranking_point_events WHERE box_id = v_job.box_id;
    DELETE FROM public.ranking_monthly_awards WHERE box_id = v_job.box_id;
    DELETE FROM public.ranking_config WHERE box_id = v_job.box_id;

    BEGIN
      DELETE FROM public.box_feature_overrides WHERE box_id = v_job.box_id;
    EXCEPTION WHEN undefined_table THEN NULL;
    END;

    BEGIN
      DELETE FROM public.box_subscriptions WHERE box_id = v_job.box_id;
    EXCEPTION WHEN undefined_table THEN NULL;
    END;

    BEGIN
      DELETE FROM public.audit_log WHERE box_id = v_job.box_id;
    EXCEPTION WHEN undefined_table THEN NULL;
    END;

    DELETE FROM public.planes WHERE box_id = v_job.box_id;

    IF cardinality(v_profile_ids) > 0 THEN
      DELETE FROM public.profiles WHERE id = ANY (v_profile_ids);
    END IF;

    DELETE FROM public.boxes WHERE id = v_job.box_id;

    UPDATE public.box_deletion_jobs
    SET
      status = 'postgres_completed',
      postgres_completed_at = now(),
      updated_at = now(),
      last_error = NULL
    WHERE id = v_job.id
    RETURNING * INTO v_job;

    RETURN v_job;
  EXCEPTION
    WHEN OTHERS THEN
      UPDATE public.box_deletion_jobs
      SET
        status = 'postgres_failed',
        last_error = left(SQLERRM, 2000),
        updated_at = now()
      WHERE id = p_operation_id
        AND status = 'postgres_in_progress'
      RETURNING * INTO v_job;

      IF NOT FOUND THEN
        SELECT * INTO v_job
        FROM public.box_deletion_jobs
        WHERE id = p_operation_id;
      END IF;

      RETURN v_job;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.execute_box_deletion_postgres(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.execute_box_deletion_postgres(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.execute_box_deletion_postgres(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.execute_box_deletion_postgres(UUID) TO service_role;

COMMENT ON FUNCTION public.execute_box_deletion_postgres(UUID) IS
  'Borra datos PostgreSQL de un box de forma atómica. Reclama el job por CAS. La fila box_deletion_jobs sobrevive.';
