/**
 * Validaciones para registrar el webhook del bot (scripts/telegram-set-webhook.ts).
 * Puras: sin red ni BD.
 */

export const WEBHOOK_PATH = "/api/telegram/webhook";

/** Telegram solo acepta letras, números, "_" y "-" (1 a 256) en el secret_token. */
export function isValidWebhookSecret(secret: string): boolean {
  return /^[A-Za-z0-9_-]{1,256}$/.test(secret);
}

/**
 * URL completa del webhook a partir de la URL pública de la app. Telegram
 * exige HTTPS; en local se usa `npm run bot:dev` (long polling) en su lugar.
 */
export function webhookUrlFor(baseUrl: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error(`URL inválida: "${baseUrl}"`);
  }
  if (url.protocol !== "https:") {
    throw new Error(
      `Telegram exige HTTPS y la URL es "${baseUrl}". En local usa "npm run bot:dev" (long polling) ` +
        "o pasa --url con una URL pública HTTPS (Vercel o un túnel como ngrok).",
    );
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}${WEBHOOK_PATH}`;
}
