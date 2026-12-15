import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { randomToken, sha256, sign, unsign } from "@/lib/crypto";
import { SESSION_COOKIE, SESSION_TTL_MS, sessionCookieOptions } from "./session-cookie";

export { SESSION_COOKIE, SESSION_TTL_DAYS } from "./session-cookie";
const PREAUTH_COOKIE = "fin_preauth";
const PREAUTH_TTL_SECONDS = 5 * 60;
/** Cada cuánto se extiende la expiración de una sesión activa. */
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export type CurrentUser = {
  id: string;
  username: string;
  displayName: string;
  totpEnabled: boolean;
  defaultAccountId: string | null;
  sessionId: string;
};

const cookieBase = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

async function requestMeta() {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  };
}

export async function clientIp(): Promise<string | null> {
  return (await requestMeta()).ip;
}

/** Crea la sesión en BD y escribe la cookie. Solo en Server Actions / Route Handlers. */
export async function createSession(userId: string): Promise<void> {
  const token = randomToken();
  const { ip, userAgent } = await requestMeta();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({ data: { userId, tokenHash: sha256(token), ip, userAgent, expiresAt } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  jar.delete(PREAUTH_COOKIE);
}

export async function destroyCurrentSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

/**
 * Usuario de la sesión actual, o null. Memoizado por request con React.cache
 * para que layout, páginas y acciones no repitan la consulta.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date()) return null;

  // Expiración deslizante: una sesión usada se mantiene viva. Aquí se extiende en la BD (la fuente de
  // verdad); la cookie la renueva proxy.ts en cada navegación, porque al renderizar no se pueden escribir cookies.
  if (Date.now() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    await db.session.update({
      where: { id: session.id },
      data: { lastSeenAt: new Date(), expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
    });
  }

  const { user } = session;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    totpEnabled: user.totpEnabled,
    defaultAccountId: user.defaultAccountId,
    sessionId: session.id,
  };
});

/** Exige sesión válida; si no existe redirige al login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

// ───────────── Pre-autenticación (entre contraseña y código 2FA) ─────────────

export async function setPreAuth(userId: string): Promise<void> {
  const exp = Date.now() + PREAUTH_TTL_SECONDS * 1000;
  (await cookies()).set(PREAUTH_COOKIE, sign(`${userId}|${exp}`), {
    ...cookieBase,
    maxAge: PREAUTH_TTL_SECONDS,
  });
}

export async function getPreAuthUserId(): Promise<string | null> {
  const raw = (await cookies()).get(PREAUTH_COOKIE)?.value;
  const value = raw ? unsign(raw) : null;
  if (!value) return null;
  const [userId, exp] = value.split("|");
  return Number(exp) > Date.now() ? userId : null;
}

export async function clearPreAuth(): Promise<void> {
  (await cookies()).delete(PREAUTH_COOKIE);
}
