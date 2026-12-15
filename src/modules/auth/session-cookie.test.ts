import { describe, expect, it } from "vitest";
import { SESSION_TTL_MS, sessionCookieOptions, shouldRefreshSessionCookie } from "./session-cookie";

describe("cookie de sesión", () => {
  it("se renueva en navegaciones GET que ya traen la cookie", () => {
    expect(shouldRefreshSessionCookie("GET", true)).toBe(true);
  });

  it("no se renueva en POST (Server Actions: el cierre de sesión la borra ahí) ni sin cookie", () => {
    expect(shouldRefreshSessionCookie("POST", true)).toBe(false);
    expect(shouldRefreshSessionCookie("GET", false)).toBe(false);
  });

  it("dura 14 días, httpOnly, SameSite=Lax y en toda la app", () => {
    expect(SESSION_TTL_MS).toBe(14 * 24 * 60 * 60 * 1000);
    const expires = new Date("2026-12-29T00:00:00Z");
    expect(sessionCookieOptions(expires)).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", expires });
  });
});
