import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { AccountType, Currency } from "@/generated/prisma/enums";
import { db, type Tx } from "@/lib/db";
import { fromDbDate, todayIso, toDbDate, type IsoDate, type MonthKey } from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import { LOAN_ACCOUNT_TYPES, SQL_ACCOUNT_DELTA } from "@/modules/transactions/domain/ledger";

export type AccountSummary = {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  color: string | null;
  notes: string | null;
  archived: boolean;
  parentAccountId: string | null;
  openingBalance: number;
  openingDate: IsoDate;
  institution: { id: string; name: string; color: string | null } | null;
  /** Saldo contable (moneda de la cuenta). */
  balance: number;
};

/**
 * Movimiento neto de cada cuenta hasta `asOf` (incluido), calculado en SQL
 * con la misma regla que `accountDelta` del dominio.
 */
export async function ledgerDeltas(userId: string, asOf: IsoDate = todayIso()): Promise<Map<string, number>> {
  const rows = await db.$queryRaw<{ accountId: string; delta: number }[]>`
    SELECT account_id AS "accountId", SUM(delta)::float8 AS delta FROM (
      SELECT t."accountId" AS account_id, ${Prisma.raw(SQL_ACCOUNT_DELTA)} AS delta
      FROM "Transaction" t
      WHERE t."userId" = ${userId} AND t.date <= ${toDbDate(asOf)}::date
      UNION ALL
      SELECT t."counterpartAccountId", COALESCE(t."counterpartAmount", t.amount)
      FROM "Transaction" t
      WHERE t."userId" = ${userId} AND t."counterpartAccountId" IS NOT NULL AND t.date <= ${toDbDate(asOf)}::date
    ) m
    GROUP BY account_id`;
  return new Map(rows.map((r) => [r.accountId, r.delta]));
}

/**
 * Saldo de una cuenta hasta `asOf` (incluido), con la misma regla que `ledgerDeltas`. Recibe el cliente de una
 * transacción de BD para ver lo que ya se escribió en ella.
 */
export async function accountBalanceAsOf(client: Tx | typeof db, accountId: string, asOf: IsoDate): Promise<number> {
  const account = await client.account.findUniqueOrThrow({
    where: { id: accountId },
    select: { openingBalance: true, openingDate: true },
  });
  const [{ delta }] = await client.$queryRaw<{ delta: number | null }[]>`
    SELECT SUM(delta)::float8 AS delta FROM (
      SELECT ${Prisma.raw(SQL_ACCOUNT_DELTA)} AS delta
      FROM "Transaction" t
      WHERE t."accountId" = ${accountId} AND t.date <= ${toDbDate(asOf)}::date
      UNION ALL
      SELECT COALESCE(t."counterpartAmount", t.amount)
      FROM "Transaction" t
      WHERE t."counterpartAccountId" = ${accountId} AND t.date <= ${toDbDate(asOf)}::date
    ) m`;
  const opening = fromDbDate(account.openingDate) <= asOf ? toNumber(account.openingBalance) : 0;
  return round2(opening + (delta ?? 0));
}

/** Movimiento neto por cuenta y por mes (para reconstruir saldos históricos). */
export async function monthlyLedgerDeltas(
  userId: string,
): Promise<{ accountId: string; month: MonthKey; delta: number }[]> {
  return db.$queryRaw<{ accountId: string; month: MonthKey; delta: number }[]>`
    SELECT account_id AS "accountId", month, SUM(delta)::float8 AS delta FROM (
      SELECT t."accountId" AS account_id, to_char(t.date, 'YYYY-MM') AS month, ${Prisma.raw(SQL_ACCOUNT_DELTA)} AS delta
      FROM "Transaction" t WHERE t."userId" = ${userId}
      UNION ALL
      SELECT t."counterpartAccountId", to_char(t.date, 'YYYY-MM'), COALESCE(t."counterpartAmount", t.amount)
      FROM "Transaction" t WHERE t."userId" = ${userId} AND t."counterpartAccountId" IS NOT NULL
    ) m
    GROUP BY account_id, month
    ORDER BY month`;
}

const accountInclude = { institution: { select: { id: true, name: true, color: true } } } as const;
type AccountRow = Prisma.AccountGetPayload<{ include: typeof accountInclude }>;

function toSummary(a: AccountRow, deltas: Map<string, number>, asOf: IsoDate): AccountSummary {
  const openingDate = fromDbDate(a.openingDate);
  const opening = openingDate <= asOf ? toNumber(a.openingBalance) : 0;
  return {
    id: a.id,
    name: a.name,
    type: a.type,
    currency: a.currency,
    color: a.color,
    notes: a.notes,
    archived: a.archived,
    parentAccountId: a.parentAccountId,
    openingBalance: toNumber(a.openingBalance),
    openingDate,
    institution: a.institution,
    balance: round2(opening + (deltas.get(a.id) ?? 0)),
  };
}

export async function listAccounts(
  userId: string,
  options: { types?: AccountType[]; includeArchived?: boolean; asOf?: IsoDate } = {},
): Promise<AccountSummary[]> {
  const asOf = options.asOf ?? todayIso();
  const [accounts, deltas] = await Promise.all([
    db.account.findMany({
      where: {
        userId,
        ...(options.types ? { type: { in: options.types } } : {}),
        ...(options.includeArchived ? {} : { archived: false }),
      },
      include: accountInclude,
      orderBy: [{ archived: "asc" }, { type: "asc" }, { name: "asc" }],
    }),
    ledgerDeltas(userId, asOf),
  ]);
  return accounts.map((a) => toSummary(a, deltas, asOf));
}

export async function getAccount(userId: string, accountId: string): Promise<AccountSummary | null> {
  const account = await db.account.findFirst({ where: { id: accountId, userId }, include: accountInclude });
  if (!account) return null;
  const asOf = todayIso();
  return toSummary(account, await ledgerDeltas(userId, asOf), asOf);
}

/**
 * Opciones livianas para selects de formularios (cuentas donde entra/sale dinero). Los préstamos entre personas se
 * manejan desde Préstamos (D-31): solo salen con `includeLoans` (Movimientos y Registrar, para prestar o abonar con
 * una transferencia).
 */
export async function listAccountOptions(userId: string, options: { includeLoans?: boolean } = {}) {
  const accounts = await db.account.findMany({
    where: {
      userId,
      archived: false,
      ...(options.includeLoans ? {} : { type: { notIn: [...LOAN_ACCOUNT_TYPES] } }),
    },
    select: { id: true, name: true, type: true, currency: true, institution: { select: { name: true } } },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });
  return accounts.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    currency: a.currency,
    institutionName: a.institution?.name ?? null,
  }));
}

export type AccountOption = Awaited<ReturnType<typeof listAccountOptions>>[number];
