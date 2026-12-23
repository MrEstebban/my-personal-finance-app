import "server-only";
import { randomInt } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { formatDate, fromDbDate, monthKey, monthRange, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import { listAccounts } from "@/modules/accounts/queries";
import { CARD_NETWORK_LABELS, CARD_PAYMENT_KIND_LABELS } from "@/modules/cards/domain/labels";
import { checkPayment, suggestedPaymentAmount } from "@/modules/cards/domain/statement";
import { paymentPreview } from "@/modules/cards/preview";
import { deleteInstallmentFeesOf } from "@/modules/cards/installments";
import { listCards } from "@/modules/cards/queries";
import { payCard } from "@/modules/cards/statements";
import { createTransaction, deleteTransaction } from "@/modules/transactions/service";
import { LOAN_ACCOUNT_TYPES } from "@/modules/transactions/domain/ledger";
import { projectLoan } from "@/modules/loans/domain/interest";
import { describeLoanRate } from "@/modules/loans/domain/labels";
import { checkLoanPayment, MAX_MONTHLY_RATE_PCT, splitPayment } from "@/modules/loans/domain/loan";
import { loadLoans } from "@/modules/loans/ledger";
import { listLoans } from "@/modules/loans/queries";
import { createLoanInput } from "@/modules/loans/schemas";
import { createLoan, deleteLoan, lendMore, recordLoanPayment } from "@/modules/loans/service";
import { listRecentTransactions } from "@/modules/transactions/queries";
import { TRANSACTION_TYPE_LABELS } from "@/modules/transactions/domain/ledger";
import { extractEntryWithAi, isAiConfigured } from "./ai";
import { matchAccount, matchCard, matchCategory, matchLoan, scoreAccount, type MatchableCard } from "./matching";
import type {
  BalanceLine,
  CardLine,
  CardPaymentSummary,
  EntrySummary,
  LoanChatKind,
  LoanChatSummary,
  LoanLine,
  MonthSummary,
  MovementLine,
} from "./messages";
import { parseCardPayment, parseEntry, parseLoanMessage } from "./parser";
import {
  DRAFT_TTL_MINUTES,
  LINK_CODE_LENGTH,
  LINK_CODE_TTL_MINUTES,
  cardPaymentDraftSchema,
  loanDraftSchema,
  draftPayloadSchema,
  linkCodeSchema,
  type CardPaymentDraft,
  type LoanDraft,
  type DraftPayload,
} from "./schemas";

/**
 * Casos de uso del bot de Telegram. Todo va filtrado por userId; el bot
 * obtiene el userId a partir del chat vinculado (TelegramLink).
 */

// ───────────── Vinculación ─────────────

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function generateCode(): string {
  return Array.from({ length: LINK_CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

/** Crea un código de un solo uso (10 min). Invalida los códigos anteriores del usuario. */
export async function createLinkCode(userId: string): Promise<{ code: string; expiresAt: Date }> {
  const expiresAt = new Date(Date.now() + LINK_CODE_TTL_MINUTES * 60_000);
  await db.telegramLinkCode.deleteMany({ where: { OR: [{ userId }, { expiresAt: { lt: new Date() } }] } });
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode();
    try {
      await db.telegramLinkCode.create({ data: { code, userId, expiresAt } });
      return { code, expiresAt };
    } catch (error) {
      // Colisión de código (muy improbable): se intenta con otro.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue;
      throw error;
    }
  }
  throw new UserError("No se pudo generar el código. Intenta de nuevo.");
}

/** Consume el código (se borra al usarlo) y vincula el chat. */
export async function consumeLinkCode(
  rawCode: string,
  chatId: string,
  username: string | null,
): Promise<{ displayName: string }> {
  const parsed = linkCodeSchema.safeParse(rawCode);
  if (!parsed.success) throw new UserError("Ese código no es válido. Revisa que tenga 8 caracteres.");
  const code = parsed.data;

  return db.$transaction(async (tx) => {
    const found = await tx.telegramLinkCode.findUnique({ where: { code }, include: { user: true } });
    // Borrado condicional: si dos mensajes llegan a la vez, solo uno lo consume.
    const deleted = await tx.telegramLinkCode.deleteMany({ where: { code } });
    if (!found || !deleted.count) throw new UserError("Ese código no existe o ya se usó. Genera uno nuevo en la app.");
    if (found.expiresAt < new Date()) throw new UserError("Ese código ya venció ⏰. Genera uno nuevo en la app.");
    await tx.telegramLink.upsert({
      where: { chatId },
      create: { chatId, userId: found.userId, username },
      update: { userId: found.userId, username },
    });
    return { displayName: found.user.displayName };
  });
}

export type LinkedUser = { userId: string; displayName: string; defaultAccountId: string | null };

export async function findLinkByChatId(chatId: string): Promise<LinkedUser | null> {
  const link = await db.telegramLink.findUnique({
    where: { chatId },
    select: { user: { select: { id: true, displayName: true, defaultAccountId: true } } },
  });
  if (!link) return null;
  return { userId: link.user.id, displayName: link.user.displayName, defaultAccountId: link.user.defaultAccountId };
}

export async function unlinkChat(userId: string, linkId: string) {
  const deleted = await db.telegramLink.deleteMany({ where: { id: linkId, userId } });
  if (!deleted.count) throw new UserError("El chat no existe");
}

export async function unlinkByChatId(chatId: string) {
  await db.telegramLink.deleteMany({ where: { chatId } });
}

// ───────────── Contexto del usuario ─────────────

/**
 * Tipos de cuenta donde tiene sentido registrar gastos/ingresos desde el chat. Las tarjetas de crédito entran por
 * su cuenta de deuda (un gasto ahí es una compra con la tarjeta; un ingreso, una devolución).
 */
const CHAT_ACCOUNT_TYPES = ["BANK", "WALLET", "CASH", "POCKET", "CREDIT_CARD"] as const;
/** Cuentas que se usan por defecto (sin @) y desde las que se paga una tarjeta. */
const PLAIN_ACCOUNT_TYPES = new Set<string>(["BANK", "WALLET", "CASH", "POCKET"]);

type BotAccount = {
  id: string;
  name: string;
  type: (typeof CHAT_ACCOUNT_TYPES)[number];
  currency: "COP" | "USD";
  institutionName: string | null;
};
type BotCategory = { id: string; name: string; kind: "INCOME" | "EXPENSE"; keywords: string[] };
type BotCard = MatchableCard & { accountId: string };

async function loadContext(userId: string) {
  const [user, accounts, categories, cards] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { defaultAccountId: true } }),
    db.account.findMany({
      where: { userId, archived: false, type: { in: [...CHAT_ACCOUNT_TYPES] } },
      select: { id: true, name: true, type: true, currency: true, institution: { select: { name: true } } },
      orderBy: [{ type: "asc" }, { name: "asc" }],
    }),
    db.category.findMany({
      where: { userId, archived: false },
      select: { id: true, name: true, kind: true, keywords: true },
      orderBy: { name: "asc" },
    }),
    db.card.findMany({
      where: { userId, archived: false },
      select: { id: true, name: true, kind: true, network: true, last4: true, accountId: true },
      orderBy: [{ kind: "asc" }, { name: "asc" }],
    }),
  ]);
  return {
    defaultAccountId: user?.defaultAccountId ?? null,
    accounts: accounts.map<BotAccount>((a) => ({
      id: a.id,
      name: a.name,
      type: a.type as BotAccount["type"],
      currency: a.currency,
      institutionName: a.institution?.name ?? null,
    })),
    categories: categories as BotCategory[],
    cards: cards as BotCard[],
  };
}

type BotContextData = Awaited<ReturnType<typeof loadContext>>;

/** "Visa Oro •••• 4321" (o solo el nombre). */
function cardLabel(card: { name: string; last4: string | null }): string {
  return card.last4 ? `${card.name} •••• ${card.last4}` : card.name;
}

/**
 * Cuenta (y tarjeta) de un movimiento a partir de la pista `@…`: una tarjeta (nombre, últimos 4 dígitos o
 * franquicia) gana si coincide al menos igual que la mejor cuenta. La de débito registra en su cuenta; la de crédito,
 * en su cuenta de deuda. Solo los gastos llevan tarjeta (un ingreso con @tarjeta cae en su cuenta: devolución).
 * Sin pista (o sin coincidencia), la cuenta predeterminada (nunca la de una tarjeta de crédito).
 */
function resolveAccount(ctx: BotContextData, hint: string | null, type: "INCOME" | "EXPENSE") {
  const plain = ctx.accounts.filter((a) => PLAIN_ACCOUNT_TYPES.has(a.type));
  const fallback = () => matchAccount(plain.length ? plain : ctx.accounts, null, ctx.defaultAccountId).account!;
  const withCard = (account: BotAccount, card: BotCard | null) => {
    // Un gasto sobre la cuenta de una tarjeta de crédito es con esa tarjeta.
    const used = card ?? (account.type === "CREDIT_CARD" ? ctx.cards.find((c) => c.accountId === account.id) : null);
    return {
      account,
      cardId: type === "EXPENSE" && card ? card.id : null,
      cardLabel: type === "EXPENSE" && used ? cardLabel(used) : null,
    };
  };
  if (hint) {
    const byCard = matchCard(ctx.cards, hint);
    const bestAccountScore = Math.max(0, ...ctx.accounts.map((a) => scoreAccount(hint, a)));
    const cardAccount = byCard.card ? ctx.accounts.find((a) => a.id === byCard.card!.accountId) : undefined;
    if (byCard.card && cardAccount && byCard.score >= bestAccountScore) {
      return { ...withCard(cardAccount, byCard.card), hintUnmatched: false };
    }
    const byAccount = matchAccount(ctx.accounts, hint, ctx.defaultAccountId);
    if (!byAccount.hintUnmatched) return { ...withCard(byAccount.account!, null), hintUnmatched: false };
  }
  return { ...withCard(fallback(), null), hintUnmatched: Boolean(hint) };
}

// ───────────── Registrar desde texto ─────────────

export type RecordOutcome =
  | { kind: "recorded"; transactionId: string; summary: EntrySummary; warnings: string[] }
  | { kind: "draft"; draftId: string; summary: EntrySummary }
  | { kind: "not_understood" }
  | { kind: "not_transaction" }
  | { kind: "invalid_date" }
  | { kind: "no_accounts" };

export async function recordFromText(
  userId: string,
  chatId: string,
  text: string,
  today: IsoDate = todayIso(),
): Promise<RecordOutcome> {
  const parsed = parseEntry(text, today);
  if (!parsed.ok && parsed.reason === "invalid_date") return { kind: "invalid_date" };

  const ctx = await loadContext(userId);
  if (!ctx.accounts.length) return { kind: "no_accounts" };

  if (parsed.ok) {
    const { entry } = parsed;
    const resolved = resolveAccount(ctx, entry.accountHint, entry.type);
    const categoryMatch = matchCategory(ctx.categories, entry.type, entry.categoryHint, entry.note);
    const { account } = resolved;
    const category = categoryMatch.category;

    const warnings: string[] = [];
    if (resolved.hintUnmatched)
      warnings.push(`No encontré la cuenta ni la tarjeta “@${entry.accountHint}”; usé ${account.name}.`);
    if (categoryMatch.hintUnmatched) {
      warnings.push(
        `No encontré la categoría “#${entry.categoryHint}”; usé ${category ? category.name : "sin categoría"}.`,
      );
    }

    const created = await createTransaction(
      userId,
      {
        type: entry.type,
        date: entry.date,
        amount: entry.amount,
        accountId: account.id,
        categoryId: category?.id ?? null,
        // La de crédito también se deduce de su cuenta; la de débito solo se sabe por la pista.
        cardId: resolved.cardId,
        note: entry.note,
      },
      { source: "TELEGRAM" },
    );
    return {
      kind: "recorded",
      transactionId: created.id,
      warnings,
      summary: {
        type: entry.type,
        amount: entry.amount,
        currency: account.currency,
        date: entry.date,
        categoryName: category?.name ?? null,
        accountName: account.name,
        cardLabel: resolved.cardLabel,
        note: entry.note,
      },
    };
  }

  if (parsed.reason !== "no_amount" || !isAiConfigured()) return { kind: "not_understood" };

  // El parser no entendió: se intenta con IA y se deja como borrador.
  const ai = await extractEntryWithAi(text, {
    today,
    loanPeople: [...new Set((await listLoans(userId)).map((l) => l.counterparty))],
    expenseCategories: ctx.categories.filter((c) => c.kind === "EXPENSE").map((c) => c.name),
    incomeCategories: ctx.categories.filter((c) => c.kind === "INCOME").map((c) => c.name),
    accounts: ctx.accounts.filter((a) => a.type !== "CREDIT_CARD").map((a) => a.name),
    cards: ctx.cards.map((c) => ({
      name: c.name,
      detail: [
        c.kind === "CREDIT" ? "credit card" : "debit card",
        c.network === "OTHER" ? null : c.network.toLowerCase(),
        c.last4 ? `last 4 digits ${c.last4}` : null,
      ]
        .filter(Boolean)
        .join(", "),
    })),
  });
  if (!ai.ok) return { kind: ai.reason === "not_transaction" ? "not_transaction" : "not_understood" };

  const { entry } = ai;
  const aiCard = entry.card ? ctx.cards.find((c) => c.name === entry.card) : undefined;
  const cardAccount = aiCard ? ctx.accounts.find((a) => a.id === aiCard.accountId) : undefined;
  const account =
    cardAccount ?? ctx.accounts.find((a) => a.name === entry.account) ?? resolveAccount(ctx, null, entry.type).account;
  const card = cardAccount && entry.type === "EXPENSE" ? aiCard! : null;
  const category =
    ctx.categories.find((c) => c.kind === entry.type && c.name === entry.category) ??
    matchCategory(ctx.categories, entry.type, null, entry.note).category;

  const payload: DraftPayload = {
    type: entry.type,
    amount: entry.amount,
    date: entry.date,
    accountId: account.id,
    categoryId: category?.id ?? null,
    cardId: card?.id ?? null,
    note: entry.note,
  };
  const draft = await createDraft(userId, chatId, payload);
  return {
    kind: "draft",
    draftId: draft.id,
    summary: {
      type: entry.type,
      amount: entry.amount,
      currency: account.currency,
      date: entry.date,
      categoryName: category?.name ?? null,
      accountName: account.name,
      cardLabel: card ? cardLabel(card) : null,
      note: entry.note,
    },
  };
}

// ───────────── Borradores (IA) ─────────────

function draftCutoff(): Date {
  return new Date(Date.now() - DRAFT_TTL_MINUTES * 60_000);
}

async function createDraft(userId: string, chatId: string, payload: DraftPayload | CardPaymentDraft | LoanDraft) {
  // Limpieza oportunista de borradores vencidos.
  await db.telegramDraft.deleteMany({ where: { createdAt: { lt: draftCutoff() } } });
  return db.telegramDraft.create({ data: { userId, chatId, payload } });
}

export type DraftOutcome =
  | { kind: "recorded"; transactionId: string; summary: EntrySummary }
  | { kind: "payment_recorded"; transactionId: string; summary: CardPaymentSummary; warning: string | null }
  | { kind: "loan_recorded"; transactionId: string; summary: LoanChatSummary }
  | { kind: "expired" };

/** Guarda el borrador. Se borra primero para que un doble toque no duplique el movimiento (o el pago). */
export async function confirmDraft(userId: string, chatId: string, draftId: string): Promise<DraftOutcome> {
  const draft = await db.telegramDraft.findFirst({ where: { id: draftId, userId, chatId } });
  if (!draft) return { kind: "expired" };
  const deleted = await db.telegramDraft.deleteMany({ where: { id: draft.id } });
  if (!deleted.count || draft.createdAt < draftCutoff()) return { kind: "expired" };

  const payment = cardPaymentDraftSchema.safeParse(draft.payload);
  if (payment.success) {
    const { cardId, kind, amount, fromAccountId, date } = payment.data;
    const paid = await payCard(
      userId,
      { cardId, kind, amount, fromAccountId, date, note: null },
      { source: "TELEGRAM" },
    );
    const summary = await getTelegramPaymentSummary(userId, paid.id);
    if (!summary) return { kind: "expired" };
    return { kind: "payment_recorded", transactionId: paid.id, summary, warning: paid.warning };
  }

  const loanDraft = loanDraftSchema.safeParse(draft.payload);
  if (loanDraft.success) {
    const transactionId = await recordLoanDraft(userId, loanDraft.data);
    const movement = await loanMovementOf(userId, transactionId);
    if (!movement) return { kind: "expired" };
    return { kind: "loan_recorded", transactionId, summary: movement.summary };
  }

  const payload = draftPayloadSchema.safeParse(draft.payload);
  if (!payload.success) return { kind: "expired" };
  const created = await createTransaction(userId, payload.data, { source: "TELEGRAM" });
  const summary = await getTelegramTransactionSummary(userId, created.id);
  if (!summary) return { kind: "expired" };
  return { kind: "recorded", transactionId: created.id, summary };
}

export async function cancelDraft(userId: string, chatId: string, draftId: string) {
  await db.telegramDraft.deleteMany({ where: { id: draftId, userId, chatId } });
}

// ───────────── Pagar una tarjeta desde el chat ─────────────

export type CardPaymentOutcome =
  | { kind: "draft"; draftId: string; summary: CardPaymentSummary; warning: string | null }
  | { kind: "no_kind" }
  | { kind: "invalid_date" }
  | { kind: "no_cards" }
  | { kind: "choose_card"; cards: string[] }
  | { kind: "error"; message: string };

/**
 * Si el texto es un pago de tarjeta ("pago tarjeta visa minimo @nomina"), prepara el borrador (nunca paga sin
 * confirmar). Devuelve null si el texto no es un pago (se registra como movimiento).
 */
export async function draftCardPaymentFromText(
  userId: string,
  chatId: string,
  text: string,
  today: IsoDate = todayIso(),
): Promise<CardPaymentOutcome | null> {
  const parsed = parseCardPayment(text, today);
  if (!parsed.ok) {
    if (parsed.reason === "not_payment") return null;
    return { kind: parsed.reason };
  }
  const { payment } = parsed;
  if (payment.date > today) return { kind: "error", message: "La fecha del pago no puede ser futura." };

  const [ctx, cards] = await Promise.all([loadContext(userId), listCards(userId)]);
  const credit = cards.filter((c) => c.credit);
  if (!credit.length) return { kind: "no_cards" };
  const creditCards = ctx.cards.filter((c) => c.kind === "CREDIT");
  const matched = payment.cardHint ? matchCard(creditCards, payment.cardHint).card : null;
  const target = matched ?? (!payment.cardHint && creditCards.length === 1 ? creditCards[0] : null);
  const card = target ? credit.find((c) => c.id === target.id) : undefined;
  if (!card) return { kind: "choose_card", cards: credit.map((c) => cardLabel(c)) };

  // Cuenta de origen: la de la pista o la predeterminada (en pesos y que no sea otra tarjeta).
  const sources = ctx.accounts.filter((a) => PLAIN_ACCOUNT_TYPES.has(a.type) && a.currency === "COP");
  if (!sources.length) return { kind: "error", message: "No tienes una cuenta en pesos desde la cual pagar 🏦." };
  const source = matchAccount(sources, payment.accountHint, ctx.defaultAccountId);
  if (source.hintUnmatched) {
    return { kind: "error", message: `No encontré la cuenta “@${payment.accountHint}” para pagar desde ella.` };
  }

  const preview = paymentPreview(card.credit!, today);
  const statement = preview.statement;
  const suggested =
    payment.kind === "PARTIAL"
      ? { amount: payment.amount!, error: null }
      : suggestedPaymentAmount(payment.kind, preview.options, statement?.closingDate ?? null);
  if (suggested.error !== null) return { kind: "error", message: suggested.error };
  const check = checkPayment(payment.kind, suggested.amount, preview.debt, statement?.state.minimumRemaining ?? null);
  if (check.error) return { kind: "error", message: check.error };

  const draft = await createDraft(userId, chatId, {
    action: "CARD_PAYMENT",
    cardId: card.id,
    kind: payment.kind,
    // Mínimo y totales se recalculan al confirmar (por si algo cambió); el abono lleva su monto.
    amount: payment.kind === "PARTIAL" ? suggested.amount : null,
    fromAccountId: source.account!.id,
    date: payment.date,
  });
  return {
    kind: "draft",
    draftId: draft.id,
    warning: check.warning,
    summary: {
      cardName: card.name,
      cardLabel: cardLabelFor(card),
      kindLabel: CARD_PAYMENT_KIND_LABELS[payment.kind],
      amount: suggested.amount,
      fromAccountName: source.account!.name,
      date: payment.date,
      statement: statement
        ? { closingDate: statement.closingDate, dueDate: statement.dueDate, estimated: statement.estimated }
        : null,
    },
  };
}

/** "Visa •••• 4321" (franquicia y últimos 4 dígitos). */
function cardLabelFor(card: { network: keyof typeof CARD_NETWORK_LABELS; last4: string | null }): string {
  const network = CARD_NETWORK_LABELS[card.network];
  return card.last4 ? `${network} •••• ${card.last4}` : network;
}

const paymentSelect = {
  id: true,
  amount: true,
  date: true,
  account: { select: { name: true } },
  card: { select: { name: true, network: true, last4: true } },
  cardPayment: { select: { kind: true, statement: { select: { closingDate: true, dueDate: true } } } },
} satisfies Prisma.TransactionSelect;

function toPaymentSummary(t: Prisma.TransactionGetPayload<{ select: typeof paymentSelect }>): CardPaymentSummary {
  const statement = t.cardPayment?.statement;
  return {
    cardName: t.card?.name ?? "Tarjeta",
    cardLabel: t.card ? cardLabelFor(t.card) : "",
    kindLabel: CARD_PAYMENT_KIND_LABELS[t.cardPayment?.kind ?? "PARTIAL"],
    amount: toNumber(t.amount),
    fromAccountName: t.account.name,
    date: fromDbDate(t.date),
    statement: statement
      ? { closingDate: fromDbDate(statement.closingDate), dueDate: fromDbDate(statement.dueDate), estimated: false }
      : null,
  };
}

const telegramPaymentWhere = (userId: string, id: string) =>
  ({ id, userId, source: "TELEGRAM", cardPayment: { isNot: null } }) satisfies Prisma.TransactionWhereInput;

export async function getTelegramPaymentSummary(userId: string, id: string): Promise<CardPaymentSummary | null> {
  const t = await db.transaction.findFirst({ where: telegramPaymentWhere(userId, id), select: paymentSelect });
  return t ? toPaymentSummary(t) : null;
}

/** Deshace un pago de tarjeta hecho por el chat. Devuelve su resumen o null si ya no existe. */
export async function undoTelegramCardPayment(userId: string, id: string): Promise<CardPaymentSummary | null> {
  const t = await db.transaction.findFirst({ where: telegramPaymentWhere(userId, id), select: paymentSelect });
  if (!t) return null;
  const deleted = await db.transaction.deleteMany({ where: telegramPaymentWhere(userId, id) });
  return deleted.count ? toPaymentSummary(t) : null;
}

/** /tarjetas: cada tarjeta con deuda, cupo, corte y el extracto que se paga hoy (el mismo que en la app). */
export async function getChatCards(userId: string, today: IsoDate = todayIso()): Promise<CardLine[]> {
  const cards = await listCards(userId);
  return cards.map((c) => {
    const preview = c.credit ? paymentPreview(c.credit, today) : null;
    const s = preview?.statement ?? null;
    return {
      name: c.name,
      label: cardLabelFor(c),
      kind: c.kind,
      accountName: c.account.name,
      debt: c.credit?.debt ?? 0,
      creditInFavor: c.credit?.creditInFavor ?? 0,
      deferred: c.credit?.deferred ?? 0,
      available: c.credit?.available ?? null,
      creditLimit: c.credit?.creditLimit ?? null,
      nextClosing: c.credit?.currentPeriod?.closingDate ?? null,
      statement: s
        ? {
            closingDate: s.closingDate,
            dueDate: s.dueDate,
            balance: s.statementBalance,
            minimumPayment: s.minimumPayment,
            minimumRemaining: s.state.minimumRemaining,
            remaining: s.state.remaining,
            status: s.state.status,
            estimated: s.estimated,
          }
        : null,
      spentThisMonth: c.debit?.spentThisMonth ?? null,
    };
  });
}

// ───────────── Movimientos creados por el bot ─────────────

const telegramTxWhere = (userId: string, id: string) =>
  ({ id, userId, source: "TELEGRAM", type: { in: ["INCOME", "EXPENSE"] } }) satisfies Prisma.TransactionWhereInput;

const summarySelect = {
  id: true,
  type: true,
  amount: true,
  date: true,
  note: true,
  account: { select: { name: true, currency: true } },
  category: { select: { name: true } },
  card: { select: { name: true, last4: true } },
} satisfies Prisma.TransactionSelect;

function toSummary(t: Prisma.TransactionGetPayload<{ select: typeof summarySelect }>): EntrySummary {
  return {
    type: t.type === "INCOME" ? "INCOME" : "EXPENSE",
    amount: toNumber(t.amount),
    currency: t.account.currency,
    date: fromDbDate(t.date),
    categoryName: t.category?.name ?? null,
    accountName: t.account.name,
    cardLabel: t.type === "EXPENSE" && t.card ? cardLabel(t.card) : null,
    note: t.note,
  };
}

export async function getTelegramTransactionSummary(userId: string, id: string): Promise<EntrySummary | null> {
  const t = await db.transaction.findFirst({ where: telegramTxWhere(userId, id), select: summarySelect });
  return t ? toSummary(t) : null;
}

/** Borra un movimiento creado por Telegram. Devuelve su resumen o null si ya no existe. */
export async function undoTelegramTransaction(userId: string, id: string): Promise<EntrySummary | null> {
  const t = await db.transaction.findFirst({ where: telegramTxWhere(userId, id), select: summarySelect });
  if (!t) return null;
  // Si se difirió a cuotas desde la web, sus intereses causados se van con la compra.
  const deleted = await db.$transaction(async (tx) => {
    await deleteInstallmentFeesOf(tx, id);
    return tx.transaction.deleteMany({ where: telegramTxWhere(userId, id) });
  });
  return deleted.count ? toSummary(t) : null;
}

export type UndoneAction =
  | { kind: "entry"; summary: EntrySummary }
  | { kind: "payment"; summary: CardPaymentSummary }
  | { kind: "loan"; summary: LoanChatSummary };

/** /deshacer: el último movimiento, pago de tarjeta o movimiento de préstamo registrado por el chat. */
export async function undoLastTelegramTransaction(userId: string): Promise<UndoneAction | null> {
  const last = await db.transaction.findFirst({
    where: { userId, source: "TELEGRAM" },
    orderBy: { createdAt: "desc" },
    select: { id: true, cardPayment: { select: { id: true } } },
  });
  if (!last) return null;
  if (last.cardPayment) {
    const summary = await undoTelegramCardPayment(userId, last.id);
    return summary ? { kind: "payment", summary } : null;
  }
  const loan = await undoTelegramLoanMovement(userId, last.id);
  if (loan) return { kind: "loan", summary: loan };
  const summary = await undoTelegramTransaction(userId, last.id);
  return summary ? { kind: "entry", summary } : null;
}

/** Categorías que se pueden elegir para un movimiento del bot (mismo tipo). */
export async function categoryChoicesFor(userId: string, transactionId: string) {
  const t = await db.transaction.findFirst({
    where: telegramTxWhere(userId, transactionId),
    select: { type: true, categoryId: true },
  });
  if (!t) return null;
  const categories = await db.category.findMany({
    where: { userId, archived: false, kind: t.type === "INCOME" ? "INCOME" : "EXPENSE" },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  return { currentCategoryId: t.categoryId, categories };
}

export async function changeTelegramTransactionCategory(
  userId: string,
  transactionId: string,
  categoryId: string,
): Promise<EntrySummary | null> {
  const t = await db.transaction.findFirst({ where: telegramTxWhere(userId, transactionId), select: { type: true } });
  if (!t) return null;
  const category = await db.category.findFirst({
    where: { id: categoryId, userId, kind: t.type === "INCOME" ? "INCOME" : "EXPENSE" },
  });
  if (!category) throw new UserError("Esa categoría ya no existe");
  await db.transaction.updateMany({ where: telegramTxWhere(userId, transactionId), data: { categoryId } });
  return getTelegramTransactionSummary(userId, transactionId);
}

// ───────────── Consultas para comandos ─────────────

export async function getBalances(userId: string): Promise<BalanceLine[]> {
  const accounts = await listAccounts(userId);
  return accounts.map((a) => ({
    name: a.name,
    currency: a.currency,
    balance: a.balance,
    institutionName: a.institution?.name ?? null,
  }));
}

export async function getMonthSummary(userId: string, today: IsoDate = todayIso()): Promise<MonthSummary> {
  const month = monthKey(today);
  const { from, to } = monthRange(month);
  const where = {
    userId,
    date: { gte: toDbDate(from), lte: toDbDate(to) },
    account: { currency: "COP" },
  } satisfies Prisma.TransactionWhereInput;

  const [totals, top] = await Promise.all([
    db.transaction.groupBy({
      by: ["type"],
      where: { ...where, type: { in: ["INCOME", "EXPENSE"] } },
      _sum: { amount: true },
    }),
    db.transaction.groupBy({
      by: ["categoryId"],
      where: { ...where, type: "EXPENSE" },
      _sum: { amount: true },
      orderBy: { _sum: { amount: "desc" } },
      take: 3,
    }),
  ]);
  const ids = top.map((t) => t.categoryId).filter((id): id is string => Boolean(id));
  const names = new Map(
    (await db.category.findMany({ where: { id: { in: ids }, userId }, select: { id: true, name: true } })).map((c) => [
      c.id,
      c.name,
    ]),
  );
  const sum = (type: "INCOME" | "EXPENSE") => toNumber(totals.find((t) => t.type === type)?._sum.amount);
  return {
    month,
    income: sum("INCOME"),
    expense: sum("EXPENSE"),
    topCategories: top.map((t) => ({
      name: (t.categoryId && names.get(t.categoryId)) || "Sin categoría",
      amount: toNumber(t._sum.amount),
    })),
  };
}

export async function getLastMovements(userId: string, take = 5): Promise<MovementLine[]> {
  const rows = await listRecentTransactions(userId, take);
  return rows.map((r) => ({
    date: r.date,
    type: r.type,
    typeLabel: TRANSACTION_TYPE_LABELS[r.type],
    amount: r.amount,
    currency: r.account.currency,
    accountName: r.account.name,
    counterpartName: r.counterpartAccount?.name ?? null,
    categoryName: r.category?.name ?? null,
    note: r.note,
  }));
}

export async function getChatAccounts(userId: string) {
  const ctx = await loadContext(userId);
  return { accounts: ctx.accounts, defaultAccountId: ctx.defaultAccountId };
}

export async function getChatCategories(userId: string) {
  return (await loadContext(userId)).categories;
}

// ───────────── Préstamos entre personas (D-34) ─────────────

export type LoanChatOutcome =
  | { kind: "draft"; draftId: string; summary: LoanChatSummary; notes: string[] }
  | { kind: "help" }
  | { kind: "invalid_date" }
  | { kind: "choose_loan"; loans: string[] }
  | { kind: "error"; message: string };

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Si el texto es de un préstamo ("juan me pagó 200k", "le presté 500k a juan"), prepara el borrador (nunca registra
 * sin confirmar). Devuelve null si no lo es o si es un abono a alguien sin préstamo (se registra como movimiento:
 * "le pagué a la señora 20k" sigue siendo un gasto).
 */
export async function draftLoanFromText(
  userId: string,
  chatId: string,
  text: string,
  today: IsoDate = todayIso(),
): Promise<LoanChatOutcome | null> {
  const parsed = parseLoanMessage(text, today);
  if (!parsed.ok) {
    if (parsed.reason === "not_loan") return null;
    return parsed.reason === "invalid_date" ? { kind: "invalid_date" } : { kind: "help" };
  }
  const msg = parsed.loan;
  const direction = msg.kind === "PAYMENT_IN" || msg.kind === "LEND" ? "RECEIVABLE" : "PAYABLE";
  const payment = msg.kind === "PAYMENT_IN" || msg.kind === "PAYMENT_OUT";

  const [ctx, loans] = await Promise.all([loadContext(userId), listLoans(userId)]);
  const candidates = loans.filter((l) => l.direction === direction && l.writtenOffAt === null);
  const { loan, ambiguous } = matchLoan(candidates, msg.personHint);
  if (ambiguous.length) return { kind: "choose_loan", loans: ambiguous.map((l) => l.name) };
  // "le pagué a la señora 20k" sin préstamo es un gasto normal; pero "juan me pagó 200k" es dinero que llega: sin un
  // préstamo con esa persona no se adivina (no es un gasto), se pregunta.
  if (msg.kind === "PAYMENT_IN" && !loan) {
    return {
      kind: "error",
      message: `No encontré un préstamo de “${msg.personHint}” que te deba. Revisa el nombre en /prestamos o, si es un ingreso, empieza con "i" (i ${text.trim()}).`,
    };
  }
  if (payment && !loan) return null;
  if (msg.date > today) return { kind: "error", message: "La fecha no puede ser futura." };

  const sources = ctx.accounts.filter((a) => PLAIN_ACCOUNT_TYPES.has(a.type) && a.currency === "COP");
  if (!sources.length) return { kind: "error", message: "No tienes una cuenta en pesos para mover el dinero 🏦." };
  const source = matchAccount(sources, msg.accountHint, ctx.defaultAccountId);
  if (source.hintUnmatched) return { kind: "error", message: `No encontré la cuenta “@${msg.accountHint}”.` };
  const account = source.account!;
  const base = { kind: msg.kind, amount: msg.amount, accountName: account.name, date: msg.date };

  if (loan && msg.date < loan.terms.startDate) {
    return {
      kind: "error",
      message: `El préstamo con ${loan.counterparty} empezó el ${formatDate(loan.terms.startDate)}.`,
    };
  }

  if (payment && loan) {
    const check = checkLoanPayment(msg.amount, loan.owed);
    if (check.error) return { kind: "error", message: check.error };
    const split = splitPayment(loan, msg.amount);
    const draft = await createDraft(userId, chatId, {
      action: "LOAN",
      op: "PAYMENT",
      loanId: loan.id,
      amount: msg.amount,
      accountId: account.id,
      date: msg.date,
    });
    return {
      kind: "draft",
      draftId: draft.id,
      notes: [],
      summary: {
        ...base,
        isNew: false,
        counterparty: loan.counterparty,
        split: { toInterest: split.toInterest, toPrincipal: split.toPrincipal },
        owedAfter: round2(loan.owed - msg.amount),
        terms: null,
      },
    };
  }

  if (loan) {
    const draft = await createDraft(userId, chatId, {
      action: "LOAN",
      op: "MORE",
      loanId: loan.id,
      amount: msg.amount,
      accountId: account.id,
      date: msg.date,
    });
    const notes = msg.monthlyRatePct !== null ? ["La tasa no cambia: el préstamo ya existe (cámbiala en la app)."] : [];
    return {
      kind: "draft",
      draftId: draft.id,
      notes,
      summary: {
        ...base,
        isNew: false,
        counterparty: loan.counterparty,
        split: null,
        owedAfter: round2(loan.owed + msg.amount),
        terms: null,
      },
    };
  }

  const monthlyRatePct = msg.monthlyRatePct ?? 0;
  if (monthlyRatePct > MAX_MONTHLY_RATE_PCT) {
    return { kind: "error", message: `Revisa la tasa: es mensual en porcentaje (máximo ${MAX_MONTHLY_RATE_PCT} %).` };
  }
  // El alias del chat lleva "_" en lugar de espacios ("juan_pablo" → "Juan pablo").
  const counterparty = capitalize(msg.personHint.replace(/_/g, " ")).slice(0, 60);
  const draft = await createDraft(userId, chatId, {
    action: "LOAN",
    op: "NEW",
    direction,
    counterparty,
    amount: msg.amount,
    accountId: account.id,
    date: msg.date,
    monthlyRatePct,
  });
  return {
    kind: "draft",
    draftId: draft.id,
    notes: [],
    summary: {
      ...base,
      isNew: true,
      counterparty,
      split: null,
      owedAfter: msg.amount,
      terms: describeLoanRate({ monthlyRatePct, interestBase: "OUTSTANDING" }),
    },
  };
}

/** Registra un borrador de préstamo confirmado (`source = TELEGRAM`). Devuelve la transferencia creada. */
async function recordLoanDraft(userId: string, draft: LoanDraft): Promise<string> {
  const meta = { source: "TELEGRAM" as const };
  if (draft.op === "NEW") {
    const created = await createLoan(
      userId,
      createLoanInput.parse({
        direction: draft.direction,
        counterparty: draft.counterparty,
        amount: draft.amount,
        date: draft.date,
        accountId: draft.accountId,
        monthlyRatePct: draft.monthlyRatePct,
      }),
      meta,
    );
    return created.transactionId!;
  }
  const input = { id: draft.loanId, amount: draft.amount, date: draft.date, accountId: draft.accountId, note: null };
  const done =
    draft.op === "PAYMENT" ? await recordLoanPayment(userId, input, meta) : await lendMore(userId, input, meta);
  return done.id;
}

const isLoanType = (type: string) => (LOAN_ACCOUNT_TYPES as readonly string[]).includes(type);

/**
 * Un movimiento de préstamo hecho por el chat (una `TRANSFER` con `source = TELEGRAM` hacia o desde la cuenta de un
 * préstamo), con su resumen. Null si no existe o no es de un préstamo.
 */
async function loanMovementOf(userId: string, transactionId: string) {
  const t = await db.transaction.findFirst({
    where: { id: transactionId, userId, source: "TELEGRAM", type: "TRANSFER" },
    select: {
      id: true,
      date: true,
      amount: true,
      accountId: true,
      counterpartAccountId: true,
      account: { select: { name: true, type: true } },
      counterpartAccount: { select: { name: true, type: true } },
    },
  });
  if (!t?.counterpartAccount || !t.counterpartAccountId) return null;
  const intoLoan = isLoanType(t.counterpartAccount.type);
  if (!intoLoan && !isLoanType(t.account.type)) return null;
  const loanId = intoLoan ? t.counterpartAccountId : t.accountId;
  const [loan] = await loadLoans(db, { id: loanId, userId });
  if (!loan) return null;
  const { state } = projectLoan(loan.terms, loan.events, loan.recorded, todayIso());
  const receivable = loan.direction === "RECEIVABLE";
  // Me deben: la plata que entra al préstamo es prestar y la que sale, un abono. Debo: al revés.
  const kind: LoanChatKind = receivable ? (intoLoan ? "LEND" : "PAYMENT_IN") : intoLoan ? "PAYMENT_OUT" : "BORROW";
  const isNew = loan.events.length === 1 && loan.events[0].id === t.id;
  const split = state.splits.find((s) => s.id === t.id);
  const summary: LoanChatSummary = {
    kind,
    isNew,
    counterparty: loan.counterparty,
    amount: toNumber(t.amount),
    accountName: intoLoan ? t.account.name : t.counterpartAccount.name,
    date: fromDbDate(t.date),
    split: split ? { toInterest: split.toInterest, toPrincipal: split.toPrincipal } : null,
    owedAfter: state.owed,
    terms: isNew ? describeLoanRate(loan.terms) : null,
  };
  return { loanId, isNew, summary };
}

/**
 * Deshace un movimiento de préstamo hecho por el chat: el abono o "prestar más" se borra (y se recalculan los
 * intereses); un préstamo nuevo se borra completo (si aún no tiene abonos). Null si no es un movimiento de préstamo.
 */
export async function undoTelegramLoanMovement(userId: string, transactionId: string): Promise<LoanChatSummary | null> {
  const movement = await loanMovementOf(userId, transactionId);
  if (!movement) return null;
  if (movement.isNew) await deleteLoan(userId, movement.loanId);
  else await deleteTransaction(userId, transactionId);
  return { ...movement.summary, owedAfter: null };
}

/** /prestamos: los préstamos con saldo (me deben y debo). */
export async function getChatLoans(userId: string): Promise<LoanLine[]> {
  return (await listLoans(userId))
    .filter((l) => l.owed > 0)
    .map((l) => ({
      name: l.name,
      counterparty: l.counterparty,
      direction: l.direction,
      owed: l.owed,
      pendingInterest: l.pendingInterest,
      rate: describeLoanRate(l.terms),
      nextDue: l.nextDue,
      overdue: l.status === "OVERDUE",
    }));
}
