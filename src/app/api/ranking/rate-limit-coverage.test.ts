import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { checkRateLimit } from "@/lib/security/rate-limit";

/**
 * Regresión: las 8 rutas de ranking/** no tenían rate limiting (a diferencia
 * del resto de rutas mutantes del proyecto), permitiendo martillar los
 * endpoints de otorgar/revocar puntos sin freno.
 *
 * Este test es CONDUCTUAL, no solo de texto: extrae el routeKey y el límite
 * real que cada route.ts pasa a rateLimitOrNull, y ejercita checkRateLimit()
 * (el limitador real que usan todas las rutas del proyecto) con esos valores
 * exactos, probando que la request número límite+1 efectivamente se bloquea.
 * Si alguien cambia el número en el route.ts sin querer, el test lo detecta
 * porque re-lee el archivo en cada corrida — no hay un número hardcodeado
 * separado que pueda quedar desincronizado.
 */
const ROUTES = [
  "award-achievement",
  "award-attendance",
  "award-pr-achievements",
  "award-wod",
  "reconcile-pr-achievements",
  "repair-pr-achievements",
  "revoke-achievement",
  "revoke-pr-achievements",
];

function extractRateLimitCall(source: string): { routeKey: string; limit: number } {
  const match = source.match(
    /rateLimitOrNull\(\s*request,\s*["']([^"']+)["'],\s*(\d+)\s*\)/
  );
  if (!match) {
    throw new Error("No se encontró la llamada a rateLimitOrNull en el archivo");
  }
  return { routeKey: match[1], limit: Number(match[2]) };
}

describe("rutas ranking/** — rate limiting real (no solo texto)", () => {
  for (const route of ROUTES) {
    it(`${route}/route.ts: el límite declarado bloquea de verdad la request límite+1`, () => {
      const source = readFileSync(
        path.resolve(__dirname, `./${route}/route.ts`),
        "utf-8"
      );
      expect(source).toMatch(/from ["']@\/lib\/security\/rate-limit["']/);

      const { routeKey, limit } = extractRateLimitCall(source);
      expect(routeKey).toBe(`ranking:${route}`);
      expect(limit).toBeGreaterThan(0);

      // Key única por test para no interferir con otras rutas/tests.
      const key = `${routeKey}:test-ip-${route}`;

      for (let i = 0; i < limit; i++) {
        const result = checkRateLimit(key, limit);
        expect(result.allowed).toBe(true);
      }

      // La request límite+1 debe bloquearse — comportamiento real, no texto.
      const blocked = checkRateLimit(key, limit);
      expect(blocked.allowed).toBe(false);
      if (!blocked.allowed) {
        expect(blocked.retryAfterSec).toBeGreaterThan(0);
      }
    });
  }

  it("los límites son coherentes con el uso legítimo esperado (>= 30/min)", () => {
    // award-attendance se dispara una vez por atleta marcado en clase; el
    // resto son acciones puntuales de coach/admin. 30/min da margen amplio
    // para una sesión normal sin bloquear un flujo real.
    for (const route of ROUTES) {
      const source = readFileSync(
        path.resolve(__dirname, `./${route}/route.ts`),
        "utf-8"
      );
      const { limit } = extractRateLimitCall(source);
      expect(limit).toBeGreaterThanOrEqual(30);
    }
  });
});
