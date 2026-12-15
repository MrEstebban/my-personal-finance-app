import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  sessionCookieOptions,
  shouldRefreshSessionCookie,
} from "@/modules/auth/session-cookie";

/**
 * Primera barrera: sin cookie de sesión no se entra a la app.
 * La validación real (sesión existente y vigente en BD) la hace
 * `requireUser()` en el layout y en cada Server Action / Route Handler.
 *
 * También renueva el vencimiento de la cookie en cada navegación: así la
 * sesión dura 14 días desde el último uso (no desde el login). La BD sigue
 * siendo la que decide si la sesión vale.
 */
const PUBLIC_PATHS = ["/login", "/api/telegram", "/api/cron", "/manifest.webmanifest"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  const response = NextResponse.next();
  if (shouldRefreshSessionCookie(request.method, Boolean(token))) {
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(new Date(Date.now() + SESSION_TTL_MS)));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|.*\\.(?:png|svg|ico|webp)$).*)"],
};
