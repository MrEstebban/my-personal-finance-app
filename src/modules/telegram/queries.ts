import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export type TelegramLinkRow = { id: string; chatId: string; username: string | null; createdAt: string };

/** Chats vinculados del usuario (para Configuración). */
export async function listTelegramLinks(userId: string): Promise<TelegramLinkRow[]> {
  const links = await db.telegramLink.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  return links.map((l) => ({ id: l.id, chatId: l.chatId, username: l.username, createdAt: l.createdAt.toISOString() }));
}

/** Hay token del bot (basta para `npm run bot:dev`; en producción además hace falta el secreto del webhook). */
export function isTelegramBotConfigured(): boolean {
  return Boolean(env().TELEGRAM_BOT_TOKEN);
}

export function isTelegramWebhookSecretConfigured(): boolean {
  return Boolean(env().TELEGRAM_WEBHOOK_SECRET);
}

let cachedUsername: { value: string | null; at: number } | undefined;

/**
 * @usuario del bot (para el enlace t.me). Se consulta a Telegram (getMe) y se
 * guarda en memoria 1 hora; un fallo se guarda 10 minutos para no frenar cada
 * carga de Configuración (el timeout es de 3 s). Si falla, devuelve null.
 */
export async function getTelegramBotUsername(): Promise<string | null> {
  const token = env().TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  if (cachedUsername && Date.now() - cachedUsername.at < (cachedUsername.value ? 3_600_000 : 600_000)) {
    return cachedUsername.value;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
      signal: AbortSignal.timeout(3_000),
      cache: "no-store",
    });
    const body = (await res.json()) as { ok?: boolean; result?: { username?: string } };
    const value = body.ok ? (body.result?.username ?? null) : null;
    cachedUsername = { value, at: Date.now() };
    return value;
  } catch {
    cachedUsername = { value: null, at: Date.now() };
    return null;
  }
}
