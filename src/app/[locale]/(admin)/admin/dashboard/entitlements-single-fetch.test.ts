import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Regresión: el dashboard admin llamaba getBoxEntitlements 3 veces (una por
 * cada sección con su propio Suspense boundary) para el mismo box en la
 * misma carga de página — 3 queries de plans/subscription/usage redundantes.
 * Ahora se calcula una sola vez en la página y se pasa como prop.
 */
function read(relativeToDir: string): string {
  return readFileSync(path.resolve(__dirname, relativeToDir), "utf-8");
}

describe("dashboard admin — regresión de entitlements duplicados", () => {
  it("page.tsx llama getBoxEntitlements exactamente una vez", () => {
    const source = read("./page.tsx");
    const matches = source.match(/getBoxEntitlements\(/g) ?? [];
    expect(matches).toHaveLength(1);
  });

  it("las 3 secciones reciben entitlements por prop, no lo calculan ellas mismas", () => {
    const sections = [
      "../../../../../components/admin/dashboard/dashboard-plan-card-section.tsx",
      "../../../../../components/admin/dashboard/dashboard-weekly-report-section.tsx",
      "../../../../../components/admin/dashboard/dashboard-heavy-section.tsx",
    ];
    for (const relative of sections) {
      const source = read(relative);
      expect(source).not.toMatch(/getBoxEntitlements\(/);
      // entitlements NO opcional: si page.tsx no lo pasara, `tsc --noEmit`
      // fallaría (ya verificado limpio) — es una garantía de tipos, no solo
      // de texto.
      expect(source).toMatch(/entitlements:\s*BoxEntitlements/);
      expect(source).not.toMatch(/entitlements\?:\s*BoxEntitlements/);
    }
  });

  it("page.tsx efectivamente pasa la MISMA variable `entitlements` a las 3 secciones (no una nueva por sección)", () => {
    const source = read("./page.tsx");
    const jsxPropOccurrences = source.match(/entitlements=\{entitlements\}/g) ?? [];
    // 3 call sites: DashboardPlanCardSection, DashboardWeeklyReportSection, DashboardHeavySection
    expect(jsxPropOccurrences).toHaveLength(3);
  });
});
