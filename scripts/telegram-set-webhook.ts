/**
 * Registra (o quita) el webhook del bot de Telegram y publica su lista de comandos.
 *
 *   npm run telegram:set-webhook                      registra APP_URL/api/telegram/webhook
 *   npm run telegram:set-webhook -- --url https://…   usa otra URL pública (preview de Vercel, ngrok)
 *   npm run telegram:set-webhook -- --drop-pending    además descarta los mensajes pendientes
 *   npm run telegram:set-webhook -- --info            solo muestra el estado actual
 *   npm run telegram:set-webhook -- --delete          quita el webhook (para usar npm run bot:dev)
 *
 * Usa TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET y APP_URL de .env (o de la
 * terminal). No necesita la base de datos: puedes correrlo desde tu computador
 * con los valores de producción.
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { Api } from "grammy";
import { BOT_COMMANDS } from "@/modules/telegram/messages";
import { isValidWebhookSecret, webhookUrlFor } from "@/modules/telegram/setup";

const ALLOWED_UPDATES = ["message", "callback_query"] as const;

async function printInfo(api: Api) {
  const info = await api.getWebhookInfo();
  console.log(
    "Webhook actual:",
    info.url || "(ninguno: el bot no recibe mensajes por webhook)",
  );
  console.log("Mensajes pendientes:", info.pending_update_count);
  if (info.last_error_date) {
    console.log(
      `Último error (${new Date(info.last_error_date * 1000).toLocaleString("es-CO")}): ${info.last_error_message ?? "?"}`,
    );
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      url: { type: "string" },
      delete: { type: "boolean", default: false },
      info: { type: "boolean", default: false },
      "drop-pending": { type: "boolean", default: false },
    },
  });

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token)
    throw new Error(
      "Falta TELEGRAM_BOT_TOKEN (el token que te da @BotFather).",
    );
  const api = new Api(token);
  const me = await api.getMe();
  console.log(`Bot: @${me.username} (${me.first_name})`);

  if (values.info) {
    await printInfo(api);
    return;
  }

  if (values.delete) {
    await api.deleteWebhook({ drop_pending_updates: values["drop-pending"] });
    console.log("✓ Webhook eliminado. Ahora puedes usar npm run bot:dev.");
    await printInfo(api);
    return;
  }

  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret)
    throw new Error(
      "Falta TELEGRAM_WEBHOOK_SECRET. Genera uno con: openssl rand -hex 32",
    );
  if (!isValidWebhookSecret(secret)) {
    throw new Error(
      "TELEGRAM_WEBHOOK_SECRET solo puede tener letras, números, _ y - (máximo 256). Genera uno con: openssl rand -hex 32",
    );
  }
  const url = webhookUrlFor(values.url ?? process.env.APP_URL ?? "");

  await api.setWebhook(url, {
    secret_token: secret,
    allowed_updates: [...ALLOWED_UPDATES],
    drop_pending_updates: values["drop-pending"],
  });
  console.log(`✓ Webhook registrado: ${url}`);

  await api.setMyCommands(
    BOT_COMMANDS.map((c) => ({
      command: c.command,
      description: c.description,
    })),
  );
  console.log(
    `✓ ${BOT_COMMANDS.length} comandos publicados (el menú "/" del chat).`,
  );
  await printInfo(api);
}

main().catch((error) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
