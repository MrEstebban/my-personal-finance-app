import "server-only";
import { randomInt } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { fromDbDate, monthKey, monthRange, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { listAccounts } from "@/modules/accounts/queries";
import { createTransaction } from "@/modules/transactions/service";
import { listRecentTransactions } from "@/modules/transactions/queries";
import { TRANSACTION_TYPE_LABELS } from "@/modules/transactions/domain/ledger";
import { extractEntryWithAi, isAiConfigured } from "./ai";
import { matchAccount, matchCategory } from "./matching";
import type { BalanceLine, EntrySummary, MonthSummary, MovementLine } from "./messages";
import { parseEntry } from "./parser";
import {
  DRAFT_TTL_MINUTES,
  LINK_CODE_LENGTH,
  LINK_CODE_TTL_MINUTES,
  draftPayloadSchema,
  linkCodeSchema,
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

/** Tipos de cuenta donde tiene sentido registrar gastos/ingresos desde el chat. */
const CHAT_ACCOUNT_TYPES = ["BANK", "WALLET", "CASH", "POCKET"] as const;

type BotAccount = { id: string; name: string; currency: "COP" | "USD"; institutionName: string | null };
type BotCategory = { id: string; name: string; kind: "INCOME" | "EXPENSE"; keywords: string[] };

async function loadContext(userId: string) {
  const [user, accounts, categories] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { defaultAccountId: true } }),
    db.account.findMany({
      where: { userId, archived: false, type: { in: [...CHAT_ACCOUNT_TYPES] } },
      select: { id: true, name: true, currency: true, institution: { select: { name: true } } },
      orderBy: [{ type: "asc" }, { name: "asc" }],
    }),
    db.category.findMany({
      where: { userId, archived: false },
      select: { id: true, name: true, kind: true, keywords: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return {
    defaultAccountId: user?.defaultAccountId ?? null,
    accounts: accounts.map<BotAccount>((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency,
      institutionName: a.institution?.name ?? null,
    })),
    categories: categories as BotCategory[],
  };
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
    const accountMatch = matchAccount(ctx.accounts, entry.accountHint, ctx.defaultAccountId);
    const categoryMatch = matchCategory(ctx.categories, entry.type, entry.categoryHint, entry.note);
    const account = accountMatch.account!;
    const category = categoryMatch.category;

    const warnings: string[] = [];
    if (accountMatch.hintUnmatched)
      warnings.push(`No encontré la cuenta “@${entry.accountHint}”; usé ${account.name}.`);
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
        // La tarjeta se deduce de la cuenta (las de crédito); "@tarjeta" llega en el paso 18.8.
        cardId: null,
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
        note: entry.note,
      },
    };
  }

  if (parsed.reason !== "no_amount" || !isAiConfigured()) return { kind: "not_understood" };

  // El parser no entendió: se intenta con IA y se deja como borrador.
  const ai = await extractEntryWithAi(text, {
    today,
    expenseCategories: ctx.categories.filter((c) => c.kind === "EXPENSE").map((c) => c.name),
    incomeCategories: ctx.categories.filter((c) => c.kind === "INCOME").map((c) => c.name),
    accounts: ctx.accounts.map((a) => a.name),
  });
  if (!ai.ok) return { kind: ai.reason === "not_transaction" ? "not_transaction" : "not_understood" };

  const { entry } = ai;
  const account =
    ctx.accounts.find((a) => a.name === entry.account) ??
    matchAccount(ctx.accounts, null, ctx.defaultAccountId).account!;
  const category =
    ctx.categories.find((c) => c.kind === entry.type && c.name === entry.category) ??
    matchCategory(ctx.categories, entry.type, null, entry.note).category;

  const payload: DraftPayload = {
    type: entry.type,
    amount: entry.amount,
    date: entry.date,
    accountId: account.id,
    categoryId: category?.id ?? null,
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
      note: entry.note,
    },
  };
}

// ───────────── Borradores (IA) ─────────────

function draftCutoff(): Date {
  return new Date(Date.now() - DRAFT_TTL_MINUTES * 60_000);
}

async function createDraft(userId: string, chatId: string, payload: DraftPayload) {
  // Limpieza oportunista de borradores vencidos.
  await db.telegramDraft.deleteMany({ where: { createdAt: { lt: draftCutoff() } } });
  return db.telegramDraft.create({ data: { userId, chatId, payload } });
}

export type DraftOutcome = { kind: "recorded"; transactionId: string; summary: EntrySummary } | { kind: "expired" };

/** Guarda el borrador. Se borra primero para que un doble toque no duplique el movimiento. */
export async function confirmDraft(userId: string, chatId: string, draftId: string): Promise<DraftOutcome> {
  const draft = await db.telegramDraft.findFirst({ where: { id: draftId, userId, chatId } });
  if (!draft) return { kind: "expired" };
  const deleted = await db.telegramDraft.deleteMany({ where: { id: draft.id } });
  if (!deleted.count || draft.createdAt < draftCutoff()) return { kind: "expired" };

  const payload = draftPayloadSchema.safeParse(draft.payload);
  if (!payload.success) return { kind: "expired" };
  const created = await createTransaction(userId, { ...payload.data, cardId: null }, { source: "TELEGRAM" });
  const summary = await getTelegramTransactionSummary(userId, created.id);
  if (!summary) return { kind: "expired" };
  return { kind: "recorded", transactionId: created.id, summary };
}

export async function cancelDraft(userId: string, chatId: string, draftId: string) {
  await db.telegramDraft.deleteMany({ where: { id: draftId, userId, chatId } });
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
} satisfies Prisma.TransactionSelect;

function toSummary(t: Prisma.TransactionGetPayload<{ select: typeof summarySelect }>): EntrySummary {
  return {
    type: t.type === "INCOME" ? "INCOME" : "EXPENSE",
    amount: toNumber(t.amount),
    currency: t.account.currency,
    date: fromDbDate(t.date),
    categoryName: t.category?.name ?? null,
    accountName: t.account.name,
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
  const deleted = await db.transaction.deleteMany({ where: telegramTxWhere(userId, id) });
  return deleted.count ? toSummary(t) : null;
}

export async function undoLastTelegramTransaction(userId: string): Promise<EntrySummary | null> {
  const last = await db.transaction.findFirst({
    where: { userId, source: "TELEGRAM" },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  return last ? undoTelegramTransaction(userId, last.id) : null;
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
