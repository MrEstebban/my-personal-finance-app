import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export type TelegramLinkRow = { id: string; chatId: string; username: string | null; createdAt: string };

/** Chats vinculados del usuario (para Configuración). */
export async function listTelegramLinks(userId: string): Promise<TelegramLinkRow[]> {
  const links = await db.telegramLink.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  return links.map((l) => ({ id: l.id, chatId: l.chatId, username: l.username, createdAt: l.createdAt.toISOString() }));
}

export function isTelegramBotConfigured(): boolean {
  const e = env();
  return Boolean(e.TELEGRAM_BOT_TOKEN && e.TELEGRAM_WEBHOOK_SECRET);
}

let cachedUsername: { value: string | null; at: number } | undefined;

/**
 * @usuario del bot (para el enlace t.me). Se consulta a Telegram (getMe) y se
 * guarda en memoria 1 hora. Si falla, devuelve null sin romper la página.
 */
export async function getTelegramBotUsername(): Promise<string | null> {
  const token = env().TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  if (cachedUsername && Date.now() - cachedUsername.at < 3_600_000) return cachedUsername.value;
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
    return null;
  }
}
