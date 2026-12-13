import type { Update } from "grammy/types";
import { safeEqual } from "@/lib/crypto";
import { env } from "@/lib/env";
import { handleWebhookUpdate } from "@/modules/telegram/bot";

/**
 * Webhook del bot de Telegram. Pública en el proxy; se protege con el
 * header X-Telegram-Bot-Api-Secret-Token (configurado por
 * `npm run telegram:set-webhook`).
 *
 * Siempre responde 200 tras procesar (aunque haya fallado) para que
 * Telegram no reintente la misma actualización y se dupliquen movimientos.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const { TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET } = env();
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_WEBHOOK_SECRET) {
    return Response.json({ ok: false, error: "Bot no configurado" }, { status: 503 });
  }

  const secret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!safeEqual(secret, TELEGRAM_WEBHOOK_SECRET)) {
    return Response.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }

  let update: Update;
  try {
    update = (await request.json()) as Update;
  } catch {
    return Response.json({ ok: false, error: "JSON inválido" }, { status: 400 });
  }
  if (!update || typeof update.update_id !== "number") {
    return Response.json({ ok: false, error: "Actualización inválida" }, { status: 400 });
  }

  try {
    await handleWebhookUpdate(update);
  } catch (error) {
    console.error("[telegram-webhook] error procesando la actualización", update.update_id, error);
  }
  return Response.json({ ok: true });
}
