import { NextResponse, type NextRequest } from "next/server";

/**
 * Primera barrera: sin cookie de sesión no se entra a la app.
 * La validación real (sesión existente y vigente en BD) la hace
 * `requireUser()` en el layout y en cada Server Action / Route Handler.
 */
const SESSION_COOKIE = "fin_session";
const PUBLIC_PATHS = ["/login", "/api/telegram", "/api/cron", "/manifest.webmanifest"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  if (!request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|.*\\.(?:png|svg|ico|webp)$).*)"],
};
