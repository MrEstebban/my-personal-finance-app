import "server-only";
import { db } from "@/lib/db";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_USER = 5;
const MAX_FAILURES_PER_IP = 20;

/**
 * Límite de intentos fallidos de login (contraseña o código 2FA): 5 por
 * usuario o 20 por IP en 15 minutos. Persistido en BD porque en Vercel cada
 * request puede caer en una instancia distinta (un contador en memoria no
 * serviría). Los intentos quedan como auditoría (Configuración → Seguridad).
 */
export async function isLoginBlocked(username: string, ip: string | null): Promise<boolean> {
  const windowStart = new Date(Date.now() - WINDOW_MS);
  const lastSuccess = await db.loginAttempt.findFirst({
    where: { username, success: true, createdAt: { gte: windowStart } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  const since = lastSuccess?.createdAt ?? windowStart;
  const [byUser, byIp] = await Promise.all([
    db.loginAttempt.count({ where: { username, success: false, createdAt: { gt: since } } }),
    ip ? db.loginAttempt.count({ where: { ip, success: false, createdAt: { gte: windowStart } } }) : 0,
  ]);
  return byUser >= MAX_FAILURES_PER_USER || byIp >= MAX_FAILURES_PER_IP;
}

export async function recordLoginAttempt(username: string, ip: string | null, success: boolean) {
  await db.loginAttempt.create({ data: { username, ip, success } });
}
