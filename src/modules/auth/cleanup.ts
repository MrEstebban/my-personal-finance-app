import "server-only";
import { db } from "@/lib/db";

/** Los intentos de inicio de sesión se guardan como auditoría (Configuración → Seguridad) por 90 días. */
export const LOGIN_ATTEMPT_RETENTION_DAYS = 90;

/** Borra sesiones vencidas e intentos de inicio de sesión viejos (cron diario). */
export async function cleanupAuthData(now: Date = new Date()) {
  const attemptsBefore = new Date(now.getTime() - LOGIN_ATTEMPT_RETENTION_DAYS * 86_400_000);
  const [sessions, attempts] = await Promise.all([
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.loginAttempt.deleteMany({ where: { createdAt: { lt: attemptsBefore } } }),
  ]);
  return { expiredSessions: sessions.count, oldLoginAttempts: attempts.count };
}
