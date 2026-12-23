import "server-only";
import { Bot, GrammyError, InlineKeyboard, type Context } from "grammy";
import type { Update } from "grammy/types";
import { UserError } from "@/lib/action-result";
import { env } from "@/lib/env";
import { todayIso } from "@/lib/dates";
import { isAiConfigured } from "./ai";
import {
  CARD_PAYMENT_HELP_TEXT,
  GENERIC_ERROR_TEXT,
  HELP_TEXT,
  INVALID_DATE_TEXT,
  LOAN_HELP_TEXT,
  NOT_LINKED_TEXT,
  NOT_UNDERSTOOD_TEXT,
  accountsListText,
  balancesText,
  cardPaymentDraftText,
  cardPaymentRecordedText,
  cardPaymentUndoneText,
  cardsText,
  categoriesListText,
  draftText,
  escapeHtml,
  lastMovementsText,
  linkedText,
  loanDraftText,
  loanRecordedText,
  loansText,
  loanUndoneText,
  monthSummaryText,
  recordedText,
  startText,
  undoneText,
} from "./messages";
import { parseEntry } from "./parser";
import {
  cancelDraft,
  categoryChoicesFor,
  changeTelegramTransactionCategory,
  confirmDraft,
  consumeLinkCode,
  draftCardPaymentFromText,
  draftLoanFromText,
  findLinkByChatId,
  getBalances,
  getChatAccounts,
  getChatCards,
  getChatCategories,
  getChatLoans,
  getLastMovements,
  getMonthSummary,
  getTelegramTransactionSummary,
  recordFromText,
  undoLastTelegramTransaction,
  undoTelegramCardPayment,
  undoTelegramLoanMovement,
  undoTelegramTransaction,
  unlinkByChatId,
  type CardPaymentOutcome,
  type LoanChatOutcome,
  type LinkedUser,
} from "./service";

/**
 * Bot de Telegram (grammY). Se construye de forma perezosa a partir de
 * TELEGRAM_BOT_TOKEN; lo usan el webhook (producción) y el script de
 * long polling (desarrollo).
 *
 * Seguridad: solo los chats privados vinculados (TelegramLink) pueden usar
 * el bot; sin vínculo solo funcionan /start, /ayuda y /vincular CODIGO.
 */

type BotContext = Context & { linked?: LinkedUser | null };

const HTML = { parse_mode: "HTML", link_preview_options: { is_disabled: true } } as const;
const MAX_CALLBACK_DATA = 64;

let instance: Bot<BotContext> | undefined;
let initPromise: Promise<void> | undefined;

export function isBotConfigured(): boolean {
  return Boolean(env().TELEGRAM_BOT_TOKEN);
}

export function getBot(): Bot<BotContext> {
  const token = env().TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN no está configurado");
  instance ??= buildBot(token);
  return instance;
}

/** Procesa una actualización del webhook. `bot.init()` (getMe) se hace una sola vez por instancia. */
export async function handleWebhookUpdate(update: Update): Promise<void> {
  const bot = getBot();
  initPromise ??= bot.init().catch((error) => {
    initPromise = undefined;
    throw error;
  });
  await initPromise;
  await bot.handleUpdate(update);
}

// ───────────── Teclados ─────────────

function entryKeyboard(transactionId: string) {
  return new InlineKeyboard()
    .text("↩️ Deshacer", `undo:${transactionId}`)
    .text("🏷️ Cambiar categoría", `cat:${transactionId}`);
}

function draftKeyboard(draftId: string, okLabel = "✅ Guardar") {
  return new InlineKeyboard().text(okLabel, `draft:ok:${draftId}`).text("❌ Cancelar", `draft:no:${draftId}`);
}

function paymentKeyboard(transactionId: string) {
  return new InlineKeyboard().text("↩️ Deshacer", `undopay:${transactionId}`);
}

function loanKeyboard(transactionId: string) {
  return new InlineKeyboard().text("↩️ Deshacer", `undoloan:${transactionId}`);
}

function categoryKeyboard(
  transactionId: string,
  categories: { id: string; name: string }[],
  currentCategoryId: string | null,
) {
  const keyboard = new InlineKeyboard();
  let inRow = 0;
  for (const c of categories) {
    const data = `setcat:${transactionId}:${c.id}`;
    if (data.length > MAX_CALLBACK_DATA) continue;
    keyboard.text(c.id === currentCategoryId ? `• ${c.name}` : c.name, data);
    if (++inRow === 2) {
      keyboard.row();
      inRow = 0;
    }
  }
  if (inRow) keyboard.row();
  return keyboard.text("⬅️ Volver", `back:${transactionId}`);
}

// ───────────── Utilidades ─────────────

function isNotModified(error: unknown): boolean {
  return error instanceof GrammyError && error.description.includes("message is not modified");
}

async function editText(ctx: BotContext, text: string, keyboard?: InlineKeyboard) {
  try {
    await ctx.editMessageText(text, { ...HTML, reply_markup: keyboard });
  } catch (error) {
    if (!isNotModified(error)) throw error;
  }
}

async function editKeyboard(ctx: BotContext, keyboard?: InlineKeyboard) {
  try {
    await ctx.editMessageReplyMarkup({ reply_markup: keyboard });
  } catch (error) {
    if (!isNotModified(error)) throw error;
  }
}

function linkedUser(ctx: BotContext): LinkedUser {
  if (!ctx.linked) throw new Error("Chat sin vincular");
  return ctx.linked;
}

function chatId(ctx: BotContext): string {
  if (!ctx.chat) throw new Error("Actualización sin chat");
  return String(ctx.chat.id);
}

function plain(text: string): string {
  return text.replace(/<[^>]+>/g, "").slice(0, 190);
}

/** Respuesta a un pago de tarjeta: borrador con confirmación, o por qué no se puede. */
async function replyCardPayment(ctx: BotContext, outcome: CardPaymentOutcome) {
  const today = todayIso();
  switch (outcome.kind) {
    case "draft":
      await ctx.reply(cardPaymentDraftText(outcome.summary, today, outcome.warning), {
        ...HTML,
        reply_markup: draftKeyboard(outcome.draftId, "✅ Pagar"),
      });
      return;
    case "no_kind":
      await ctx.reply(CARD_PAYMENT_HELP_TEXT, HTML);
      return;
    case "invalid_date":
      await ctx.reply(INVALID_DATE_TEXT, HTML);
      return;
    case "no_cards":
      await ctx.reply("Aún no tienes tarjetas de crédito 💳. Créalas en la app (Tarjetas).", HTML);
      return;
    case "choose_card":
      await ctx.reply(
        `¿Cuál tarjeta? 💳 Escríbela por su nombre o sus últimos 4 dígitos:\n${outcome.cards
          .map((c) => `• ${escapeHtml(c)}`)
          .join("\n")}`,
        HTML,
      );
      return;
    case "error":
      await ctx.reply(`😕 ${escapeHtml(outcome.message)}`, HTML);
  }
}

/** Respuesta a un mensaje de préstamo: borrador con confirmación, o por qué no se puede. */
async function replyLoan(ctx: BotContext, outcome: LoanChatOutcome) {
  switch (outcome.kind) {
    case "draft":
      await ctx.reply(loanDraftText(outcome.summary, todayIso(), outcome.notes), {
        ...HTML,
        reply_markup: draftKeyboard(outcome.draftId, "✅ Registrar"),
      });
      return;
    case "help":
      await ctx.reply(LOAN_HELP_TEXT, HTML);
      return;
    case "invalid_date":
      await ctx.reply(INVALID_DATE_TEXT, HTML);
      return;
    case "choose_loan":
      await ctx.reply(
        `¿Cuál préstamo? 🤝 Escribe el nombre completo de la persona:\n${outcome.loans
          .map((l) => `• ${escapeHtml(l)}`)
          .join("\n")}`,
        HTML,
      );
      return;
    case "error":
      await ctx.reply(`😕 ${escapeHtml(outcome.message)}`, HTML);
  }
}

async function handleEntry(ctx: BotContext, text: string) {
  const user = linkedUser(ctx);
  const today = todayIso();
  // "pago tarjeta …" va antes: "pagué …" sería un gasto.
  const payment = await draftCardPaymentFromText(user.userId, chatId(ctx), text, today);
  if (payment) {
    await replyCardPayment(ctx, payment);
    return;
  }
  // "juan me pagó …", "le presté …": un préstamo ("le pagué a la señora …" sin préstamo sigue siendo un gasto).
  const loan = await draftLoanFromText(user.userId, chatId(ctx), text, today);
  if (loan) {
    await replyLoan(ctx, loan);
    return;
  }
  // Si va a intervenir la IA, se muestra "escribiendo…" mientras responde.
  if (!parseEntry(text, today).ok && isAiConfigured()) await ctx.replyWithChatAction("typing").catch(() => undefined);

  const outcome = await recordFromText(user.userId, chatId(ctx), text, today);
  switch (outcome.kind) {
    case "recorded":
      await ctx.reply(recordedText(outcome.summary, today, outcome.warnings), {
        ...HTML,
        reply_markup: entryKeyboard(outcome.transactionId),
      });
      return;
    case "draft":
      await ctx.reply(draftText(outcome.summary, today), { ...HTML, reply_markup: draftKeyboard(outcome.draftId) });
      return;
    case "invalid_date":
      await ctx.reply(INVALID_DATE_TEXT, HTML);
      return;
    case "no_accounts":
      await ctx.reply("Aún no tienes cuentas 🏦. Crea al menos una en la app y vuelve a intentarlo.", HTML);
      return;
    case "not_transaction":
      await ctx.reply(
        "Solo sé registrar gastos, ingresos, pagos de tarjeta y préstamos 🙂. Por ejemplo: <code>pago tarjeta visa minimo</code> o <code>juan me pagó 200k</code>. /ayuda tiene más ejemplos.",
        HTML,
      );
      return;
    default:
      await ctx.reply(NOT_UNDERSTOOD_TEXT, HTML);
  }
}

// ───────────── Construcción del bot ─────────────

function buildBot(token: string): Bot<BotContext> {
  const bot = new Bot<BotContext>(token);

  // 1. Errores: nunca se muestran detalles técnicos al usuario.
  bot.use(async (ctx, next) => {
    try {
      await next();
    } catch (error) {
      const message = error instanceof UserError ? error.message : GENERIC_ERROR_TEXT;
      if (!(error instanceof UserError)) console.error("[telegram] error procesando actualización", error);
      try {
        if (ctx.callbackQuery) await ctx.answerCallbackQuery({ text: plain(message), show_alert: true });
        else if (ctx.chat) await ctx.reply(message, HTML);
      } catch {
        // Si ni siquiera se puede responder, no hay nada más que hacer.
      }
    }
  });

  // 2. Solo chats privados; se resuelve el usuario vinculado.
  bot.use(async (ctx, next) => {
    if (!ctx.chat) return;
    if (ctx.chat.type !== "private") {
      if (ctx.message) await ctx.reply("Solo funciono en chats privados 🔒.");
      return;
    }
    ctx.linked = await findLinkByChatId(String(ctx.chat.id));
    await next();
  });

  // 3. Comandos disponibles sin vincular.
  // /start CODIGO llega desde el enlace t.me/<bot>?start=CODIGO de Configuración: vincula de una vez.
  bot.command("start", async (ctx) => {
    const code = ctx.match.trim();
    if (code && !ctx.linked) {
      const { displayName } = await consumeLinkCode(code, chatId(ctx), ctx.from?.username ?? null);
      await ctx.reply(linkedText(displayName), HTML);
      return;
    }
    await ctx.reply(startText(ctx.linked?.displayName ?? null), HTML);
  });

  bot.command(["ayuda", "help"], (ctx) => ctx.reply(ctx.linked ? HELP_TEXT : startText(null), HTML));

  bot.command("vincular", async (ctx) => {
    const code = ctx.match.trim();
    if (!code) {
      await ctx.reply(
        "Envíame el código así: <code>/vincular ABCD2345</code>. Lo generas en la app (Configuración → Telegram).",
        HTML,
      );
      return;
    }
    const { displayName } = await consumeLinkCode(code, chatId(ctx), ctx.from?.username ?? null);
    await ctx.reply(linkedText(displayName), HTML);
  });

  // 4. A partir de aquí, solo chats vinculados.
  bot.use(async (ctx, next) => {
    if (ctx.linked) return next();
    if (ctx.callbackQuery) await ctx.answerCallbackQuery({ text: "Este chat no está vinculado 🔒", show_alert: true });
    else await ctx.reply(NOT_LINKED_TEXT, HTML);
  });

  bot.command(["gasto", "g", "ingreso", "i"], (ctx) => handleEntry(ctx, ctx.msg.text ?? ""));

  bot.command("pagar", async (ctx) => {
    const outcome = await draftCardPaymentFromText(linkedUser(ctx).userId, chatId(ctx), ctx.msg.text ?? "", todayIso());
    await replyCardPayment(ctx, outcome ?? { kind: "no_kind" });
  });

  bot.command("prestamos", async (ctx) => {
    await ctx.reply(loansText(await getChatLoans(linkedUser(ctx).userId)), HTML);
  });

  bot.command("tarjetas", async (ctx) => {
    await ctx.reply(cardsText(await getChatCards(linkedUser(ctx).userId)), HTML);
  });

  bot.command("deshacer", async (ctx) => {
    const undone = await undoLastTelegramTransaction(linkedUser(ctx).userId);
    const today = todayIso();
    await ctx.reply(
      !undone
        ? "No tienes movimientos registrados por chat para deshacer 🤷."
        : undone.kind === "payment"
          ? cardPaymentUndoneText(undone.summary, today)
          : undone.kind === "loan"
            ? loanUndoneText(undone.summary, today)
            : undoneText(undone.summary, today),
      HTML,
    );
  });

  bot.command("saldo", async (ctx) => {
    await ctx.reply(balancesText(await getBalances(linkedUser(ctx).userId)), HTML);
  });

  bot.command("resumen", async (ctx) => {
    await ctx.reply(monthSummaryText(await getMonthSummary(linkedUser(ctx).userId)), HTML);
  });

  bot.command("ultimos", async (ctx) => {
    await ctx.reply(lastMovementsText(await getLastMovements(linkedUser(ctx).userId, 5)), HTML);
  });

  bot.command("cuentas", async (ctx) => {
    const { accounts, defaultAccountId } = await getChatAccounts(linkedUser(ctx).userId);
    await ctx.reply(accountsListText(accounts, defaultAccountId), HTML);
  });

  bot.command("categorias", async (ctx) => {
    await ctx.reply(categoriesListText(await getChatCategories(linkedUser(ctx).userId)), HTML);
  });

  bot.command("desvincular", async (ctx) => {
    await unlinkByChatId(chatId(ctx));
    await ctx.reply("Listo, desvinculé este chat 👋. Puedes volver a vincularlo cuando quieras.", HTML);
  });

  // 5. Botones.
  bot.callbackQuery(/^undo:(.+)$/, async (ctx) => {
    const summary = await undoTelegramTransaction(linkedUser(ctx).userId, ctx.match[1]);
    if (!summary) {
      await ctx.answerCallbackQuery({ text: "Ese movimiento ya no existe." });
      await editKeyboard(ctx);
      return;
    }
    await ctx.answerCallbackQuery({ text: "Movimiento eliminado ↩️" });
    await editText(ctx, undoneText(summary, todayIso()));
  });

  bot.callbackQuery(/^undopay:(.+)$/, async (ctx) => {
    const summary = await undoTelegramCardPayment(linkedUser(ctx).userId, ctx.match[1]);
    if (!summary) {
      await ctx.answerCallbackQuery({ text: "Ese pago ya no existe." });
      await editKeyboard(ctx);
      return;
    }
    await ctx.answerCallbackQuery({ text: "Pago eliminado ↩️" });
    await editText(ctx, cardPaymentUndoneText(summary, todayIso()));
  });

  bot.callbackQuery(/^undoloan:(.+)$/, async (ctx) => {
    const summary = await undoTelegramLoanMovement(linkedUser(ctx).userId, ctx.match[1]);
    if (!summary) {
      await ctx.answerCallbackQuery({ text: "Ese movimiento ya no existe." });
      await editKeyboard(ctx);
      return;
    }
    await ctx.answerCallbackQuery({ text: "Eliminado ↩️" });
    await editText(ctx, loanUndoneText(summary, todayIso()));
  });

  bot.callbackQuery(/^cat:(.+)$/, async (ctx) => {
    const transactionId = ctx.match[1];
    const choices = await categoryChoicesFor(linkedUser(ctx).userId, transactionId);
    if (!choices) {
      await ctx.answerCallbackQuery({ text: "Ese movimiento ya no existe." });
      await editKeyboard(ctx);
      return;
    }
    await ctx.answerCallbackQuery();
    await editKeyboard(ctx, categoryKeyboard(transactionId, choices.categories, choices.currentCategoryId));
  });

  bot.callbackQuery(/^setcat:([^:]+):([^:]+)$/, async (ctx) => {
    const [, transactionId, categoryId] = ctx.match;
    const summary = await changeTelegramTransactionCategory(linkedUser(ctx).userId, transactionId, categoryId);
    if (!summary) {
      await ctx.answerCallbackQuery({ text: "Ese movimiento ya no existe." });
      await editKeyboard(ctx);
      return;
    }
    await ctx.answerCallbackQuery({ text: `Categoría: ${summary.categoryName ?? "sin categoría"}` });
    await editText(ctx, recordedText(summary, todayIso()), entryKeyboard(transactionId));
  });

  bot.callbackQuery(/^back:(.+)$/, async (ctx) => {
    const transactionId = ctx.match[1];
    const summary = await getTelegramTransactionSummary(linkedUser(ctx).userId, transactionId);
    await ctx.answerCallbackQuery();
    await editKeyboard(ctx, summary ? entryKeyboard(transactionId) : undefined);
  });

  bot.callbackQuery(/^draft:(ok|no):(.+)$/, async (ctx) => {
    const [, action, draftId] = ctx.match;
    const user = linkedUser(ctx);
    if (action === "no") {
      await cancelDraft(user.userId, chatId(ctx), draftId);
      await ctx.answerCallbackQuery({ text: "Cancelado" });
      await editText(ctx, "❌ Listo, no guardé nada.");
      return;
    }
    const outcome = await confirmDraft(user.userId, chatId(ctx), draftId);
    if (outcome.kind === "expired") {
      await ctx.answerCallbackQuery({ text: "Este borrador ya venció ⏰" });
      await editText(ctx, "⏰ Este borrador venció o ya se procesó. Envíame el movimiento de nuevo.");
      return;
    }
    if (outcome.kind === "payment_recorded") {
      await ctx.answerCallbackQuery({ text: "Pago registrado ✅" });
      await editText(
        ctx,
        cardPaymentRecordedText(outcome.summary, todayIso(), outcome.warning),
        paymentKeyboard(outcome.transactionId),
      );
      return;
    }
    if (outcome.kind === "loan_recorded") {
      await ctx.answerCallbackQuery({ text: "Registrado ✅" });
      await editText(ctx, loanRecordedText(outcome.summary, todayIso()), loanKeyboard(outcome.transactionId));
      return;
    }
    await ctx.answerCallbackQuery({ text: "Guardado ✅" });
    await editText(ctx, recordedText(outcome.summary, todayIso()), entryKeyboard(outcome.transactionId));
  });

  bot.on("callback_query:data", (ctx) => ctx.answerCallbackQuery({ text: "Este botón ya no está disponible." }));

  // 6. Texto libre → movimiento.
  bot.on("message:text", async (ctx) => {
    const text = ctx.msg.text;
    if (text.startsWith("/")) {
      await ctx.reply("No conozco ese comando 🤔. Escribe /ayuda para ver lo que sé hacer.", HTML);
      return;
    }
    await handleEntry(ctx, text);
  });

  bot.on("message", (ctx) => ctx.reply("Por ahora solo entiendo mensajes de texto 📝.", HTML));

  // Respaldo para long polling (en webhook los errores ya se atrapan arriba).
  bot.catch((error) => console.error("[telegram] error no controlado", error.error));

  return bot;
}
