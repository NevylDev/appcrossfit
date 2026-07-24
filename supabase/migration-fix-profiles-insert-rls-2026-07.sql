-- ─────────────────────────────────────────────────────────────────────────────
-- Fix: profiles_insert_admin sin box_id/rol/is_super_admin — auditoría 2026-07
--
-- Causa exacta: profiles_insert_admin (schema.sql) tiene WITH CHECK (is_admin())
-- únicamente. is_admin() fue ampliada por CONSOLIDADO-rls-multitenant.sql (la
-- última migración en aplicarse, según el orden documentado en README.md) a
-- `rol IN ('admin', 'box_admin')` — pero nadie volvió a tocar
-- profiles_insert_admin desde entonces. Efecto: cualquier admin/box_admin de
-- CUALQUIER box puede insertar directamente (vía API REST de Supabase, sin
-- pasar por la app) una fila nueva en profiles con box_id de OTRO box,
-- rol='admin'/'box_admin' y is_super_admin=true. Verificado con una
-- reproducción local en Postgres desechable (no producción): el INSERT es
-- aceptado por la policy vigente.
--
-- Regla aplicada: un admin/box_admin, insertando vía el cliente ligado a
-- sesión (RLS), solo puede crear perfiles:
--   - dentro de su propio box (box_id = get_my_box_id());
--   - con is_super_admin = false (nunca true);
--   - con rol IN ('socio', 'coach') — NUNCA 'admin' ni 'box_admin'. La
--     creación real de cuentas admin/coach en este proyecto pasa por
--     service_role (auth.admin.createUser + escritura directa en profiles,
--     ver src/lib/queries/coaches.ts, src/app/api/admin/crear-usuario), que
--     bypasa RLS por diseño y no se ve afectado por este cambio. Insertar un
--     perfil admin/box_admin nuevo NUNCA es una operación legítima vía este
--     camino — evita que un admin normal se cree un "admin en la sombra"
--     dentro de su propio box sin pasar por el flujo auditado.
--
-- ─────────────────────────────────────────────────────────────────────────────
-- Fix #2 (mismo cierre de seguridad): profiles_insert_own permite auto-registro
-- con rol/box_id/is_super_admin arbitrarios.
--
-- Causa exacta: profiles_insert_own tiene WITH CHECK (user_id = auth.uid())
-- ÚNICAMENTE — no dice nada sobre box_id, rol ni is_super_admin. Reproducido en
-- Postgres local desechable (no producción): una sesión autenticada cualquiera
-- pudo insertar su propio profile con rol='admin' + is_super_admin=true +
-- box_id de cualquier box, y por separado con rol='box_admin' y con box_id
-- arbitrario para un rol='socio' — los 3 casos aceptados por la policy vigente.
--
-- Búsqueda exhaustiva (grep) de todo src/: CERO llamadas a
-- `.from("profiles").insert(...)` en código de aplicación. El único INSERT
-- real a profiles es el trigger handle_new_user() (SECURITY DEFINER, última
-- versión en patch-handle-new-user-rol-seguro.sql), que corre con privilegios
-- elevados (bypasa RLS por completo, independientemente de esta policy) y ya
-- valida server-side que rol no pueda escalar vía metadata del cliente
-- (fuerza 'coach'/'admin' → 'socio'; box_admin solo permitido al crear un box
-- nuevo, con box_id derivado del INSERT en boxes, nunca del cliente).
--
-- Conclusión: profiles_insert_own no tiene ningún propósito legítimo — el
-- alta de perfiles siempre ocurre vía el trigger SECURITY DEFINER (registro
-- público) o vía service_role (alta por un admin). Se ELIMINA por completo en
-- vez de intentar acotarla, siguiendo la regla: si el alta real nunca pasa por
-- esta policy, no debe existir una policy de INSERT propio en absoluto.
--
-- IDEMPOTENTE: DROP POLICY IF EXISTS + CREATE POLICY, se puede correr más de
-- una vez sin efectos adicionales. Aplicar manualmente en el SQL Editor de
-- Supabase (no producción sin autorización explícita del owner).
-- ─────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "profiles_insert_admin" ON profiles;
CREATE POLICY "profiles_insert_admin"
  ON profiles FOR INSERT
  WITH CHECK (
    is_admin()
    AND box_id = get_my_box_id()
    AND is_super_admin IS NOT TRUE
    AND rol IN ('socio', 'coach')
  );

DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;

-- ─────────────────────────────────────────────────────────────────────────────
-- Verificación (correr después de aplicar, contra el proyecto donde se aplicó):
--
--   SELECT polname, pg_get_expr(polwithcheck, polrelid) AS with_check
--   FROM pg_policy
--   WHERE polrelid = 'profiles'::regclass AND polcmd = 'a';
--
-- Debe mostrar ÚNICAMENTE profiles_insert_admin (con box_id/is_super_admin/rol
-- en el WITH CHECK) — profiles_insert_own ya no debe aparecer. Prueba de
-- integración: npx tsx scripts/verify-profiles-insert-rls-2026-07.ts (contra
-- un proyecto Supabase de PRUEBA, nunca producción).
--
-- ─────────────────────────────────────────────────────────────────────────────
-- Rollback (si hiciera falta revertir, NO recomendado):
--
--   DROP POLICY IF EXISTS "profiles_insert_admin" ON profiles;
--   CREATE POLICY "profiles_insert_admin"
--     ON profiles FOR INSERT
--     WITH CHECK (is_admin());
--
--   CREATE POLICY "profiles_insert_own"
--     ON profiles FOR INSERT
--     WITH CHECK (user_id = auth.uid());
-- ─────────────────────────────────────────────────────────────────────────────
