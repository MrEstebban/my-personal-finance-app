/**
 * Corre el bot de Telegram en local por long polling (sin webhook ni HTTPS).
 *
 *   npm run bot:dev                     arranca el bot (Ctrl+C para detenerlo)
 *   npm run bot:dev -- --drop-pending   descarta los mensajes que llegaron mientras estaba apagado
 *   npm run bot:dev -- --force          quita el webhook si lo hay (¡deja sin bot a producción!)
 *
 * Usa el mismo código que el webhook (src/modules/telegram/bot.ts) y la base de
 * datos de .env. Recomendado: un bot de pruebas aparte creado con @BotFather.
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { getBot } from "@/modules/telegram/bot";
import { BOT_COMMANDS } from "@/modules/telegram/messages";

async function main() {
  const { values } = parseArgs({
    options: {
      force: { type: "boolean", default: false },
      "drop-pending": { type: "boolean", default: false },
    },
  });
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error(
      "Falta TELEGRAM_BOT_TOKEN en .env (el token que te da @BotFather).",
    );
  }
  const bot = getBot();

  // Telegram no entrega mensajes por polling si hay un webhook registrado (error 409).
  const info = await bot.api.getWebhookInfo();
  if (info.url) {
    if (!values.force) {
      throw new Error(
        `Este bot tiene un webhook registrado (${info.url}). Si es el bot de producción, usa otro bot para pruebas. ` +
          "Si de verdad quieres quitarlo, corre: npm run bot:dev -- --force (luego vuelve a registrarlo con npm run telegram:set-webhook).",
      );
    }
    await bot.api.deleteWebhook();
    console.log(
      `⚠ Webhook eliminado (${info.url}). Recuerda volver a registrarlo con npm run telegram:set-webhook.`,
    );
  }

  await bot.api.setMyCommands(
    BOT_COMMANDS.map((c) => ({
      command: c.command,
      description: c.description,
    })),
  );

  const stop = () => {
    console.log("\nDeteniendo el bot…");
    void bot.stop();
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  await bot.start({
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: values["drop-pending"],
    onStart: (me) => {
      console.log(
        `✓ @${me.username} escuchando (long polling). Escríbele en Telegram; Ctrl+C para detenerlo.`,
      );
      console.log(
        "  Para vincular el chat: genera un código en Configuración → Telegram y envía /vincular CODIGO.",
      );
    },
  });
}

main().catch((error) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
