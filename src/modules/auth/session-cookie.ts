/**
 * Cookie de sesión, compartida por `session.ts` (la crea y la borra) y por
 * `proxy.ts` (renueva su vencimiento en cada navegación). Sin "server-only":
 * el proxy también la importa.
 */
export const SESSION_COOKIE = "fin_session";
export const SESSION_TTL_DAYS = 14;
export const SESSION_TTL_MS = SESSION_TTL_DAYS * 86_400_000;

export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

/**
 * ¿Se renueva la cookie en esta request? Solo en navegaciones (`GET`) que ya la
 * traen: las Server Actions van por `POST` y el cierre de sesión la borra ahí,
 * así que renovarla en ese mismo response la "reviviría".
 */
export function shouldRefreshSessionCookie(method: string, hasCookie: boolean): boolean {
  return hasCookie && method === "GET";
}
