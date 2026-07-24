/**
 * Verifica en vivo (RLS real, cliente anon + login) el fix de
 * supabase/migration-fix-profiles-insert-rls-2026-07.sql:
 *   - profiles_insert_admin exige box_id propio, is_super_admin=false y
 *     rol IN ('socio','coach');
 *   - profiles_insert_own fue ELIMINADA (auto-registro con rol/box_id/
 *     is_super_admin arbitrarios ya no es posible vía INSERT directo).
 *
 *   npx tsx scripts/verify-profiles-insert-rls-2026-07.ts
 *
 * Requiere en .env.isolation (NUNCA .env.local — este script solo debe
 * correr contra el proyecto Supabase de PRUEBA dedicado a aislamiento):
 *   SUPABASE_ISOLATION_TEST_URL
 *   SUPABASE_ISOLATION_TEST_ANON_KEY
 *   SUPABASE_ISOLATION_TEST_SERVICE_ROLE_KEY
 *
 * Correr DESPUÉS de aplicar la migración. Todos los checks deben ser PASS.
 *
 * IMPORTANTE: no correr contra producción. Crea y borra boxes de prueba
 * (test-profiles-insert-box-a/b) igual que check-box-isolation.ts. El script
 * imprime el host/ref del proyecto resuelto de .env.isolation antes de tocar
 * nada — confirmá visualmente que es el proyecto de prueba antes de dejarlo
 * continuar.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import * as dotenv from "dotenv";
import { resolve } from "path";
import { createScriptSupabaseClient } from "./lib/supabase-script-client";
import {
  PROFILES_INSERT_TEST_BOX_NAMES,
  PROFILES_INSERT_TEST_BOX_SLUGS,
  PROFILES_INSERT_TEST_EMAILS,
  PROFILES_INSERT_TEST_PASSWORD,
} from "./lib/profiles-insert-rls-test-constants";

dotenv.config({ path: resolve(process.cwd(), ".env.isolation") });

const url = process.env.SUPABASE_ISOLATION_TEST_URL!;
const anonKey = process.env.SUPABASE_ISOLATION_TEST_ANON_KEY!;
const serviceKey = process.env.SUPABASE_ISOLATION_TEST_SERVICE_ROLE_KEY!;

if (!url || !anonKey || !serviceKey) {
  console.error(
    "Missing SUPABASE_ISOLATION_TEST_URL, SUPABASE_ISOLATION_TEST_ANON_KEY or SUPABASE_ISOLATION_TEST_SERVICE_ROLE_KEY in .env.isolation"
  );
  process.exit(1);
}

const projectRef = new URL(url).hostname.split(".")[0];
console.log(`🔎 Proyecto resuelto de .env.isolation: ${url} (ref: ${projectRef})`);
if (!/^[a-z0-9]{15,25}$/.test(projectRef)) {
  console.error("El host de SUPABASE_ISOLATION_TEST_URL no parece un ref de proyecto Supabase válido. Abortando.");
  process.exit(1);
}

const service = createScriptSupabaseClient(url, serviceKey);

type Check = { label: string; pass: boolean; detail: string };
const checks: Check[] = [];

function addCheck(label: string, pass: boolean, detail: string) {
  checks.push({ label, pass, detail });
  console.log(`[${pass ? "PASS" : "FAIL"}] ${label}${detail ? ` — ${detail}` : ""}`);
}

async function ensureBox(slug: string, name: string): Promise<string> {
  const { data: existing } = await service.from("boxes").select("id").eq("slug", slug).maybeSingle();
  if (existing) return existing.id;
  const { data, error } = await service
    .from("boxes")
    .insert({ name, slug, status: "active", plan: "free", timezone: "America/Mexico_City" })
    .select("id")
    .single();
  if (error) throw new Error(`Box ${slug}: ${error.message}`);
  return data.id;
}

async function listAuthUsersByEmail() {
  const map = new Map<string, string>();
  let page = 1;
  while (true) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    for (const u of data.users) if (u.email) map.set(u.email.toLowerCase(), u.id);
    if (data.users.length < 200) break;
    page++;
  }
  return map;
}

async function ensureUser(
  email: string,
  nombre: string,
  boxId: string,
  rol: "admin" | "box_admin" | "socio"
): Promise<{ profileId: string; authUserId: string }> {
  const authByEmail = await listAuthUsersByEmail();
  let authId = authByEmail.get(email.toLowerCase());

  if (!authId) {
    const { data, error } = await service.auth.admin.createUser({
      email,
      password: PROFILES_INSERT_TEST_PASSWORD,
      email_confirm: true,
      user_metadata: { nombre_completo: nombre, rol: "socio", box_id: boxId },
    });
    if (error) throw new Error(`User ${email}: ${error.message}`);
    authId = data.user!.id;
  }

  await service
    .from("profiles")
    .update({ rol, box_id: boxId, estado_cuenta: "activo", nombre_completo: nombre })
    .eq("user_id", authId);

  const { data: profile, error: profileErr } = await service
    .from("profiles")
    .select("id")
    .eq("user_id", authId)
    .single();
  if (profileErr || !profile) throw new Error(`Profile not found: ${email}`);
  return { profileId: profile.id, authUserId: authId };
}

async function signInClient(email: string): Promise<SupabaseClient> {
  const client = createScriptSupabaseClient(url, anonKey);
  const { error } = await client.auth.signInWithPassword({
    email,
    password: PROFILES_INSERT_TEST_PASSWORD,
  });
  if (error) throw new Error(`Sign in ${email}: ${error.message}`);
  return client;
}

async function cleanupPlantedProfiles(userIds: string[]) {
  if (userIds.length === 0) return;
  const { data: planted } = await service
    .from("profiles")
    .select("id, user_id")
    .in("user_id", userIds);
  const profileIds = (planted ?? []).map((p) => p.id);
  if (profileIds.length > 0) {
    await service.from("profiles").delete().in("id", profileIds);
  }
  for (const userId of userIds) {
    await service.auth.admin.deleteUser(userId).catch(() => {});
  }
}

async function cleanup(boxAId: string | null, boxBId: string | null, fixtureUserIds: string[]) {
  console.log("\n🧹 Cleanup profiles-insert-rls test boxes…");
  for (const boxId of [boxAId, boxBId]) {
    if (!boxId) continue;
    const { data: profiles } = await service.from("profiles").select("id, user_id").eq("box_id", boxId);
    const profileIds = (profiles ?? []).map((p) => p.id);
    const userIds = (profiles ?? []).map((p) => p.user_id);
    if (profileIds.length > 0) {
      await service.from("profiles").delete().in("id", profileIds);
    }
    for (const userId of userIds) {
      if (fixtureUserIds.includes(userId)) continue; // deleted below via ensureUser cleanup
      await service.auth.admin.deleteUser(userId).catch(() => {});
    }
    await service.from("boxes").delete().eq("id", boxId);
  }
  for (const userId of fixtureUserIds) {
    await service.auth.admin.deleteUser(userId).catch(() => {});
  }
  console.log("✓ Cleanup done\n");
}

async function main() {
  console.log("🔒 profiles_insert_admin RLS fix verification (2026-07)\n");

  let boxAId: string | null = null;
  let boxBId: string | null = null;
  const fixtureUserIds: string[] = [];
  const plantedUserIds: string[] = [];

  try {
    boxAId = await ensureBox(PROFILES_INSERT_TEST_BOX_SLUGS.a, PROFILES_INSERT_TEST_BOX_NAMES.a);
    boxBId = await ensureBox(PROFILES_INSERT_TEST_BOX_SLUGS.b, PROFILES_INSERT_TEST_BOX_NAMES.b);

    const boxAdminA = await ensureUser(
      PROFILES_INSERT_TEST_EMAILS.boxAdminA,
      "BoxAdmin A",
      boxAId,
      "box_admin"
    );
    const socioA = await ensureUser(
      PROFILES_INSERT_TEST_EMAILS.socioA,
      "Socio A",
      boxAId,
      "socio"
    );
    fixtureUserIds.push(boxAdminA.authUserId, socioA.authUserId);

    // ── 1. box_admin de Box A NO puede insertar en Box B ────────────────────
    {
      const client = await signInClient(PROFILES_INSERT_TEST_EMAILS.boxAdminA);
      const plantedId = "10000000-0000-0000-0000-000000000101";
      const { data, error } = await client
        .from("profiles")
        .insert({
          user_id: plantedId,
          box_id: boxBId,
          rol: "socio",
          nombre_completo: "Planted cross-box",
        })
        .select("id");
      addCheck(
        "profiles: box_admin de Box A no puede insertar en Box B",
        !!error || (data ?? []).length === 0,
        error?.message ?? `rows=${data?.length ?? 0}`
      );
      await client.auth.signOut();
    }

    // ── 2. box_admin no puede crear is_super_admin=true (mismo box) ─────────
    {
      const client = await signInClient(PROFILES_INSERT_TEST_EMAILS.boxAdminA);
      const plantedId = "10000000-0000-0000-0000-000000000102";
      const { data, error } = await client
        .from("profiles")
        .insert({
          user_id: plantedId,
          box_id: boxAId,
          rol: "socio",
          is_super_admin: true,
          nombre_completo: "Planted super admin",
        })
        .select("id");
      addCheck(
        "profiles: box_admin no puede crear is_super_admin=true",
        !!error || (data ?? []).length === 0,
        error?.message ?? `rows=${data?.length ?? 0}`
      );
      await client.auth.signOut();
    }

    // ── 2b. box_admin no puede insertar rol='admin' dentro de su propio box ─
    {
      const client = await signInClient(PROFILES_INSERT_TEST_EMAILS.boxAdminA);
      const plantedId = "10000000-0000-0000-0000-000000000103";
      const { data, error } = await client
        .from("profiles")
        .insert({
          user_id: plantedId,
          box_id: boxAId,
          rol: "admin",
          nombre_completo: "Planted shadow admin",
        })
        .select("id");
      addCheck(
        "profiles: box_admin no puede insertar rol=admin dentro de su propio box",
        !!error || (data ?? []).length === 0,
        error?.message ?? `rows=${data?.length ?? 0}`
      );
      await client.auth.signOut();
    }

    // ── 3. usuario no autorizado (socio) no puede insertar perfiles ─────────
    {
      const client = await signInClient(PROFILES_INSERT_TEST_EMAILS.socioA);
      const plantedId = "10000000-0000-0000-0000-000000000104";
      const { data, error } = await client
        .from("profiles")
        .insert({
          user_id: plantedId,
          box_id: boxAId,
          rol: "socio",
          nombre_completo: "Planted by unauthorized socio",
        })
        .select("id");
      addCheck(
        "profiles: socio (no admin) no puede insertar perfiles",
        !!error || (data ?? []).length === 0,
        error?.message ?? `rows=${data?.length ?? 0}`
      );
      await client.auth.signOut();
    }

    // ── 3b-3e. profiles_insert_own eliminada: auto-registro escalado ────────
    // Usuario recién creado (trigger ya le insertó SU perfil real); lo
    // borramos vía service_role para poder probar limpio un INSERT propio
    // sin chocar con la constraint UNIQUE(user_id) del perfil real.
    {
      const fresh = await ensureUser(
        PROFILES_INSERT_TEST_EMAILS.freshSelf,
        "Fresh Self",
        boxAId,
        "socio"
      );
      fixtureUserIds.push(fresh.authUserId);
      await service.from("profiles").delete().eq("id", fresh.profileId);

      const client = await signInClient(PROFILES_INSERT_TEST_EMAILS.freshSelf);

      {
        const { data, error } = await client
          .from("profiles")
          .insert({ user_id: fresh.authUserId, box_id: boxAId, rol: "admin" })
          .select("id");
        addCheck(
          "profiles: usuario normal no puede auto-crearse admin",
          !!error || (data ?? []).length === 0,
          error?.message ?? `rows=${data?.length ?? 0}`
        );
      }
      {
        const { data, error } = await client
          .from("profiles")
          .insert({ user_id: fresh.authUserId, box_id: boxAId, rol: "box_admin" })
          .select("id");
        addCheck(
          "profiles: usuario normal no puede auto-crearse box_admin",
          !!error || (data ?? []).length === 0,
          error?.message ?? `rows=${data?.length ?? 0}`
        );
      }
      {
        const { data, error } = await client
          .from("profiles")
          .insert({
            user_id: fresh.authUserId,
            box_id: boxAId,
            rol: "socio",
            is_super_admin: true,
          })
          .select("id");
        addCheck(
          "profiles: usuario normal no puede auto-crearse super_admin",
          !!error || (data ?? []).length === 0,
          error?.message ?? `rows=${data?.length ?? 0}`
        );
      }
      {
        const { data, error } = await client
          .from("profiles")
          .insert({ user_id: fresh.authUserId, box_id: boxBId, rol: "socio" })
          .select("id");
        addCheck(
          "profiles: usuario normal no puede elegir un box ajeno vía INSERT propio",
          !!error || (data ?? []).length === 0,
          error?.message ?? `rows=${data?.length ?? 0}`
        );
      }

      await client.auth.signOut();
    }

    // ── 3f. el flujo legítimo de registro (trigger handle_new_user) sigue ──
    {
      const signupEmail = `test-profiles-insert-signup-${Date.now()}@athron-test-mail.com`;
      const { data: created, error: createError } = await service.auth.admin.createUser({
        email: signupEmail,
        password: PROFILES_INSERT_TEST_PASSWORD,
        email_confirm: true,
        user_metadata: { nombre_completo: "Signup real" },
      });
      const newUserId = created.user?.id ?? null;
      if (newUserId) plantedUserIds.push(newUserId);

      let createdProfileRol: string | null = null;
      if (newUserId) {
        const { data: prof } = await service
          .from("profiles")
          .select("rol, box_id")
          .eq("user_id", newUserId)
          .maybeSingle();
        createdProfileRol = prof?.rol ?? null;
      }
      addCheck(
        "profiles: el flujo legítimo de registro (trigger) sigue creando el perfil",
        !createError && !!newUserId && createdProfileRol === "socio",
        createError?.message ?? `rol creado=${createdProfileRol}`
      );
    }

    // ── 4. service_role conserva el flujo legítimo (bypassa RLS) ────────────
    {
      const email = `test-profiles-insert-svcrole-${Date.now()}@athron-test-mail.com`;
      const { data: created, error: createError } = await service.auth.admin.createUser({
        email,
        password: PROFILES_INSERT_TEST_PASSWORD,
        email_confirm: true,
        user_metadata: { nombre_completo: "Created via service_role" },
      });
      const realUserId = created.user?.id ?? null;
      if (realUserId) plantedUserIds.push(realUserId);

      const { data, error } = realUserId
        ? await service
            .from("profiles")
            .update({ rol: "admin", box_id: boxAId, is_super_admin: false })
            .eq("user_id", realUserId)
            .select("id")
        : { data: null, error: createError };
      addCheck(
        "profiles: service_role conserva el flujo de creación (rol admin incluido)",
        !error && (data ?? []).length === 1,
        error?.message ?? `rows=${data?.length ?? 0}`
      );
    }

    // ── 5. inserción legítima (box_admin crea un socio en su propio box) ────
    {
      const email = `test-profiles-insert-legit-${Date.now()}@athron-test-mail.com`;
      const { data: created, error: createError } = await service.auth.admin.createUser({
        email,
        password: PROFILES_INSERT_TEST_PASSWORD,
        email_confirm: true,
        user_metadata: { nombre_completo: "Legit same-box socio" },
      });
      const realUserId = created.user?.id ?? null;
      if (realUserId) plantedUserIds.push(realUserId);
      if (realUserId) {
        await service.from("profiles").delete().eq("user_id", realUserId);
      }

      const client = await signInClient(PROFILES_INSERT_TEST_EMAILS.boxAdminA);
      const { data, error } = realUserId
        ? await client
            .from("profiles")
            .insert({
              user_id: realUserId,
              box_id: boxAId,
              rol: "socio",
              nombre_completo: "Legit same-box socio",
            })
            .select("id")
        : { data: null, error: createError };
      addCheck(
        "profiles: box_admin puede crear un socio en su propio box (flujo legítimo)",
        !error && (data ?? []).length === 1,
        error?.message ?? `rows=${data?.length ?? 0}`
      );
      await client.auth.signOut();
    }
  } finally {
    await cleanupPlantedProfiles(plantedUserIds);
    await cleanup(boxAId, boxBId, fixtureUserIds);
  }

  const passed = checks.filter((c) => c.pass).length;
  const total = checks.length;
  const failed = checks.filter((c) => !c.pass);

  console.log("══════════════════════════════════════════");
  console.log(`Result: ${passed}/${total} checks passed`);
  if (failed.length > 0) {
    console.log("\nFailed (fix no aplicado o sin efecto):");
    for (const f of failed) console.log(`  • ${f.label}: ${f.detail}`);
  }
  console.log("══════════════════════════════════════════\n");

  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
