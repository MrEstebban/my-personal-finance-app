import { safeEqual } from "@/lib/crypto";

/**
 * Vercel Cron envía `Authorization: Bearer <CRON_SECRET>`. Sin secreto
 * configurado nunca se autoriza (el endpoint es público en el proxy).
 */
export function isCronAuthorized(authorization: string | null, secret: string | undefined): boolean {
  if (!secret) return false;
  return safeEqual(authorization ?? "", `Bearer ${secret}`);
}
