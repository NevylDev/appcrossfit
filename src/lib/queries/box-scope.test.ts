import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetProfile = vi.fn();

vi.mock("@/lib/auth/get-profile", () => ({
  getProfile: () => mockGetProfile(),
}));

import { assertQueryBoxAccess, resolveQueryBoxId } from "./box-scope";

describe("assertQueryBoxAccess", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("permite cuando el box solicitado coincide con el de la sesión", async () => {
    mockGetProfile.mockResolvedValue({ box_id: "box-a", is_super_admin: false });
    await expect(assertQueryBoxAccess("box-a")).resolves.toBe("box-a");
  });

  it("deniega cross-box para un usuario que no es super admin", async () => {
    mockGetProfile.mockResolvedValue({ box_id: "box-a", is_super_admin: false });
    await expect(assertQueryBoxAccess("box-b")).rejects.toThrow(
      "Acceso denegado: box no autorizado"
    );
  });

  it("permite cross-box a un super admin", async () => {
    mockGetProfile.mockResolvedValue({ box_id: "box-a", is_super_admin: true });
    await expect(assertQueryBoxAccess("box-b")).resolves.toBe("box-b");
  });

  it("deniega cuando la sesión no tiene box_id asignado", async () => {
    mockGetProfile.mockResolvedValue({ box_id: null, is_super_admin: false });
    await expect(assertQueryBoxAccess("box-a")).rejects.toThrow(
      "Sin box asignado en la sesión"
    );
  });

  it("deniega cuando no hay perfil en la sesión", async () => {
    mockGetProfile.mockResolvedValue(null);
    await expect(assertQueryBoxAccess("box-a")).rejects.toThrow(
      "Sin box asignado en la sesión"
    );
  });

  it("deniega un box solicitado vacío/inválido para un usuario que no es super admin", async () => {
    mockGetProfile.mockResolvedValue({ box_id: "box-a", is_super_admin: false });
    await expect(assertQueryBoxAccess("")).rejects.toThrow(
      "Acceso denegado: box no autorizado"
    );
  });
});

describe("resolveQueryBoxId", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("usa el box de la sesión cuando no se pasa un box explícito", async () => {
    mockGetProfile.mockResolvedValue({ box_id: "box-a", is_super_admin: false });
    await expect(resolveQueryBoxId()).resolves.toBe("box-a");
  });

  it("permite un box explícito igual al de la sesión", async () => {
    mockGetProfile.mockResolvedValue({ box_id: "box-a", is_super_admin: false });
    await expect(resolveQueryBoxId("box-a")).resolves.toBe("box-a");
  });

  it("deniega un box explícito distinto para un usuario que no es super admin", async () => {
    mockGetProfile.mockResolvedValue({ box_id: "box-a", is_super_admin: false });
    await expect(resolveQueryBoxId("box-b")).rejects.toThrow(
      "Acceso denegado: box no autorizado"
    );
  });

  it("permite un box explícito distinto para un super admin", async () => {
    mockGetProfile.mockResolvedValue({ box_id: "box-a", is_super_admin: true });
    await expect(resolveQueryBoxId("box-b")).resolves.toBe("box-b");
  });

  it("deniega cuando la sesión no tiene box_id, incluso sin box explícito", async () => {
    mockGetProfile.mockResolvedValue({ box_id: null, is_super_admin: false });
    await expect(resolveQueryBoxId()).rejects.toThrow(
      "Sin box asignado en la sesión"
    );
  });
});
