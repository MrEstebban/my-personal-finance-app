import "server-only";
import type { CardKind, CardNetwork, Currency, TransactionSource } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { fromDbDate, monthKey, monthRange, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import { listAccounts } from "@/modules/accounts/queries";
import { listAccountTransactions, listCardTransactions, type TransactionRow } from "@/modules/transactions/queries";
import { cycleOn, statementPeriodFor, type CycleRule, type StatementPeriod } from "./domain/cycle";
import {
  availableCredit,
  creditInFavor,
  creditUsedPct,
  debtFromBalance,
  statementState,
  type StatementState,
} from "./domain/statement";

export type CardStatementRow = {
  id: string;
  periodStart: IsoDate;
  closingDate: IsoDate;
  dueDate: IsoDate;
  statementBalance: number;
  minimumPayment: number | null;
  source: TransactionSource;
  state: StatementState;
};

export type CardSummary = {
  id: string;
  kind: CardKind;
  name: string;
  network: CardNetwork;
  last4: string | null;
  archived: boolean;
  institution: { id: string; name: string; color: string | null } | null;
  /** Crédito: su cuenta de deuda. Débito: la cuenta que debita. */
  account: { id: string; name: string; currency: Currency; archived: boolean };
  /** Solo tarjetas de crédito. */
  credit: {
    /** Saldo contable de la cuenta de la tarjeta (negativo = deuda). */
    balance: number;
    debt: number;
    creditInFavor: number;
    creditLimit: number | null;
    available: number | null;
    usedPct: number | null;
    /** Regla vigente hoy del ciclo de facturación. */
    cycle: CycleRule | null;
    /** Periodo abierto hoy (corte y fecha límite del próximo extracto). */
    currentPeriod: StatementPeriod | null;
    /** Último extracto cerrado, con su estado. */
    lastStatement: CardStatementRow | null;
  } | null;
  /** Solo tarjetas de débito. */
  debit: { spentThisMonth: number } | null;
};

type CycleRow = { effectiveFrom: Date; closingDay: number; dueDay: number | null; dueDaysAfterClosing: number | null };

function toCycleRule(c: CycleRow): CycleRule {
  return {
    effectiveFrom: fromDbDate(c.effectiveFrom),
    closingDay: c.closingDay,
    dueDay: c.dueDay,
    dueDaysAfterClosing: c.dueDaysAfterClosing,
  };
}

type StatementWithPayments = {
  id: string;
  periodStart: Date;
  closingDate: Date;
  dueDate: Date;
  statementBalance: { toString(): string };
  minimumPayment: { toString(): string } | null;
  source: TransactionSource;
  payments: { transaction: { amount: { toString(): string } } }[];
};

function toStatementRow(s: StatementWithPayments, today: IsoDate): CardStatementRow {
  const statementBalance = toNumber(s.statementBalance);
  const minimumPayment = s.minimumPayment === null ? null : toNumber(s.minimumPayment);
  const dueDate = fromDbDate(s.dueDate);
  return {
    id: s.id,
    periodStart: fromDbDate(s.periodStart),
    closingDate: fromDbDate(s.closingDate),
    dueDate,
    statementBalance,
    minimumPayment,
    source: s.source,
    state: statementState(
      { statementBalance, minimumPayment, dueDate, payments: s.payments.map((p) => toNumber(p.transaction.amount)) },
      today,
    ),
  };
}

const statementInclude = { payments: { select: { transaction: { select: { amount: true } } } } } as const;

/** Tarjetas del usuario (activas primero; crédito antes que débito), con deuda, cupo, ciclo y último extracto. */
export async function listCards(userId: string, options: { includeArchived?: boolean } = {}): Promise<CardSummary[]> {
  const today = todayIso();
  const month = monthRange(monthKey(today));
  const [cards, creditAccounts, debitSpent] = await Promise.all([
    db.card.findMany({
      where: { userId, ...(options.includeArchived ? {} : { archived: false }) },
      include: {
        institution: { select: { id: true, name: true, color: true } },
        account: { select: { id: true, name: true, currency: true, archived: true } },
        cycles: true,
        statements: { orderBy: { closingDate: "desc" }, take: 1, include: statementInclude },
      },
      orderBy: [{ archived: "asc" }, { kind: "asc" }, { name: "asc" }],
    }),
    listAccounts(userId, { types: ["CREDIT_CARD"], includeArchived: true }),
    db.transaction.groupBy({
      by: ["cardId"],
      where: {
        userId,
        type: "EXPENSE",
        cardId: { not: null },
        date: { gte: toDbDate(month.from), lte: toDbDate(month.to) },
      },
      _sum: { amount: true },
    }),
  ]);
  const balances = new Map(creditAccounts.map((a) => [a.id, a.balance]));
  const spent = new Map(debitSpent.map((s) => [s.cardId, toNumber(s._sum.amount)]));

  return cards.map((card): CardSummary => {
    const common = {
      id: card.id,
      kind: card.kind,
      name: card.name,
      network: card.network,
      last4: card.last4,
      archived: card.archived,
      institution: card.institution,
      account: card.account,
    };
    if (card.kind === "DEBIT") {
      return { ...common, credit: null, debit: { spentThisMonth: round2(spent.get(card.id) ?? 0) } };
    }
    const balance = round2(balances.get(card.accountId) ?? 0);
    const creditLimit = card.creditLimit === null ? null : toNumber(card.creditLimit);
    const cycles = card.cycles.map(toCycleRule);
    return {
      ...common,
      credit: {
        balance,
        debt: debtFromBalance(balance),
        creditInFavor: creditInFavor(balance),
        creditLimit,
        available: availableCredit(creditLimit, balance),
        usedPct: creditUsedPct(creditLimit, balance),
        cycle: cycleOn(cycles, today),
        currentPeriod: statementPeriodFor(cycles, today),
        lastStatement: card.statements[0] ? toStatementRow(card.statements[0], today) : null,
      },
      debit: null,
    };
  });
}

export type CardDetail = CardSummary & {
  /** Historial del ciclo, de la regla más reciente a la más antigua. */
  cycles: (CycleRule & { id: string })[];
  statements: CardStatementRow[];
  transactions: TransactionRow[];
};

/** Detalle de una tarjeta: resumen, historial de fechas de corte, extractos y movimientos recientes. */
export async function getCardDetail(userId: string, cardId: string): Promise<CardDetail | null> {
  const today = todayIso();
  const summary = (await listCards(userId, { includeArchived: true })).find((c) => c.id === cardId);
  if (!summary) return null;
  const [cycles, statements, transactions] = await Promise.all([
    db.cardCycle.findMany({ where: { cardId }, orderBy: { effectiveFrom: "desc" } }),
    db.cardStatement.findMany({ where: { cardId }, orderBy: { closingDate: "desc" }, include: statementInclude }),
    summary.kind === "CREDIT"
      ? listAccountTransactions(userId, summary.account.id, 50)
      : listCardTransactions(userId, cardId, 50),
  ]);
  return {
    ...summary,
    cycles: cycles.map((c) => ({ id: c.id, ...toCycleRule(c) })),
    statements: statements.map((s) => toStatementRow(s, today)),
    transactions,
  };
}
