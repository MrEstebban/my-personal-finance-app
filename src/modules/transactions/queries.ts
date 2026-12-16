import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { TransactionType } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { fromDbDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { listRates } from "@/modules/fx/queries";
import { TOTAL_TYPES, totalsInCop, type TotalsRow } from "./domain/totals";
import type { TransactionFilters } from "./schemas";

export const PAGE_SIZE = 50;

export type TransactionRow = {
  id: string;
  date: IsoDate;
  type: TransactionType;
  amount: number;
  counterpartAmount: number | null;
  note: string | null;
  source: "WEB" | "TELEGRAM" | "SYSTEM";
  account: { id: string; name: string; currency: "COP" | "USD"; institution: string | null };
  counterpartAccount: { id: string; name: string; currency: "COP" | "USD" } | null;
  category: { id: string; name: string; color: string | null } | null;
  /** Tarjeta con la que se hizo (compras, pagos y cargos de tarjetas). */
  card: { id: string; name: string; kind: "CREDIT" | "DEBIT"; last4: string | null } | null;
  isTrade: boolean;
};

export function buildTransactionWhere(userId: string, f: Partial<TransactionFilters>): Prisma.TransactionWhereInput {
  const and: Prisma.TransactionWhereInput[] = [{ userId }];
  if (f.from || f.to) {
    and.push({ date: { ...(f.from ? { gte: toDbDate(f.from) } : {}), ...(f.to ? { lte: toDbDate(f.to) } : {}) } });
  }
  if (f.types?.length) and.push({ type: { in: f.types } });
  if (f.accounts?.length) {
    and.push({ OR: [{ accountId: { in: f.accounts } }, { counterpartAccountId: { in: f.accounts } }] });
  }
  if (f.categories?.length) and.push({ categoryId: { in: f.categories } });
  if (f.cards?.length) and.push({ cardId: { in: f.cards } });
  if (f.institution) {
    and.push({
      OR: [{ account: { institutionId: f.institution } }, { counterpartAccount: { institutionId: f.institution } }],
    });
  }
  if (f.source) and.push({ source: f.source });
  if (f.min !== undefined) and.push({ amount: { gte: f.min } });
  if (f.max !== undefined) and.push({ amount: { lte: f.max } });
  if (f.q) {
    and.push({
      OR: [
        { note: { contains: f.q, mode: "insensitive" } },
        { category: { name: { contains: f.q, mode: "insensitive" } } },
        { account: { name: { contains: f.q, mode: "insensitive" } } },
      ],
    });
  }
  return { AND: and };
}

const rowSelect = {
  id: true,
  date: true,
  type: true,
  amount: true,
  counterpartAmount: true,
  note: true,
  source: true,
  account: { select: { id: true, name: true, currency: true, institution: { select: { name: true } } } },
  counterpartAccount: { select: { id: true, name: true, currency: true } },
  category: { select: { id: true, name: true, color: true } },
  card: { select: { id: true, name: true, kind: true, last4: true } },
  trade: { select: { id: true } },
} satisfies Prisma.TransactionSelect;

type RawRow = Prisma.TransactionGetPayload<{ select: typeof rowSelect }>;

function toRow(t: RawRow): TransactionRow {
  return {
    id: t.id,
    date: fromDbDate(t.date),
    type: t.type,
    amount: toNumber(t.amount),
    counterpartAmount: t.counterpartAmount === null ? null : toNumber(t.counterpartAmount),
    note: t.note,
    source: t.source,
    account: {
      id: t.account.id,
      name: t.account.name,
      currency: t.account.currency,
      institution: t.account.institution?.name ?? null,
    },
    counterpartAccount: t.counterpartAccount,
    category: t.category,
    card: t.card,
    isTrade: Boolean(t.trade),
  };
}

export async function listTransactions(userId: string, filters: TransactionFilters) {
  const where = buildTransactionWhere(userId, filters);
  const [rows, total, sums, accounts] = await Promise.all([
    db.transaction.findMany({
      where,
      select: rowSelect,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.transaction.count({ where }),
    // Por cuenta y fecha para poder convertir a COP lo que esté en otra moneda.
    db.transaction.groupBy({
      by: ["type", "accountId", "date"],
      where: { AND: [where, { type: { in: [...TOTAL_TYPES] } }] },
      _sum: { amount: true },
    }),
    db.account.findMany({ where: { userId }, select: { id: true, currency: true } }),
  ]);
  const currencyOf = new Map(accounts.map((a) => [a.id, a.currency]));
  const totalsRows: TotalsRow[] = sums.map((s) => ({
    type: s.type,
    currency: currencyOf.get(s.accountId) ?? "COP",
    date: fromDbDate(s.date),
    amount: toNumber(s._sum.amount),
  }));
  const rates = totalsRows.some((r) => r.currency !== "COP") ? await listRates(userId, "USD") : [];
  return {
    rows: rows.map(toRow),
    total,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    totals: totalsInCop(totalsRows, rates, todayIso()),
  };
}

/** Todas las filas del filtro (para exportar a CSV). Límite de seguridad: 20.000. */
export async function exportTransactions(userId: string, filters: TransactionFilters) {
  const rows = await db.transaction.findMany({
    where: buildTransactionWhere(userId, filters),
    select: rowSelect,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 20_000,
  });
  return rows.map(toRow);
}

export async function listRecentTransactions(userId: string, take = 8) {
  const rows = await db.transaction.findMany({
    where: { userId },
    select: rowSelect,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take,
  });
  return rows.map(toRow);
}

export async function listAccountTransactions(userId: string, accountId: string, take = 100) {
  const rows = await db.transaction.findMany({
    where: { userId, OR: [{ accountId }, { counterpartAccountId: accountId }] },
    select: rowSelect,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take,
  });
  return rows.map(toRow);
}

/** Movimientos hechos con una tarjeta (`Transaction.cardId`), del más reciente al más antiguo. */
export async function listCardTransactions(userId: string, cardId: string, take = 100) {
  const rows = await db.transaction.findMany({
    where: { userId, cardId },
    select: rowSelect,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take,
  });
  return rows.map(toRow);
}

export async function getTransaction(userId: string, id: string) {
  const t = await db.transaction.findFirst({ where: { id, userId } });
  if (!t) return null;
  return {
    id: t.id,
    type: t.type,
    date: fromDbDate(t.date),
    amount: toNumber(t.amount),
    accountId: t.accountId,
    counterpartAccountId: t.counterpartAccountId,
    counterpartAmount: t.counterpartAmount === null ? null : toNumber(t.counterpartAmount),
    categoryId: t.categoryId,
    cardId: t.cardId,
    note: t.note,
  };
}
