import "server-only";
import type { CardKind, CardNetwork, Currency, TransactionSource } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import {
  addDays,
  fromDbDate,
  monthKey,
  monthRange,
  todayIso,
  toDbDate,
  type IsoDate,
  type MonthKey,
} from "@/lib/dates";
import { monthlyRateFromEa } from "@/lib/finance";
import { round2, toNumber } from "@/lib/money";
import { accountBalanceAsOf, listAccounts, monthlyLedgerDeltas } from "@/modules/accounts/queries";
import { monthlyBalanceSeries } from "@/modules/pockets/domain/series";
import { listAccountTransactions, listCardTransactions, type TransactionRow } from "@/modules/transactions/queries";
import { nextCardPayment, paymentPreview, type NextCardPayment, type PreviewStatement } from "./preview";
import {
  closingDatesBetween,
  cycleOn,
  periodEndingOn,
  previousClosingBefore,
  statementPeriodFor,
  type CycleRule,
  type StatementPeriod,
} from "./domain/cycle";
import {
  billedBalance,
  installmentBilledOn,
  installmentSchedule,
  installmentStatusAt,
  type InstallmentMethod,
  type InstallmentStatus,
  type ScheduledInstallment,
} from "./domain/installments";
import { loadPlans, unbilledPrincipalOf, type LoadedPlan } from "./installment-ledger";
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
    /**
     * Último corte ya pasado que aún no tiene extracto (lo cierra el pago, el registro del extracto o el cron), con
     * el saldo estimado a esa fecha. Null si está al día.
     */
    unclosed: (StatementPeriod & { estimatedBalance: number }) | null;
    /** Cortes ya pasados (antes de hoy; del más reciente al más antiguo) para registrar su extracto. */
    recentClosings: IsoDate[];
    /** Capital de compras a cuotas que aún no se factura (está en la deuda, no en el extracto). */
    deferred: number;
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
  payments: { transaction: { amount: { toString(): string }; counterpartAmount: { toString(): string } | null } }[];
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
      {
        statementBalance,
        minimumPayment,
        dueDate,
        payments: s.payments.map((p) => toNumber(p.transaction.counterpartAmount ?? p.transaction.amount)),
      },
      today,
    ),
  };
}

// En un pago entre monedas cuenta lo que llega a la tarjeta.
const statementInclude = {
  payments: { select: { transaction: { select: { amount: true, counterpartAmount: true } } } },
} as const;

/** Tarjetas del usuario (activas primero; crédito antes que débito), con deuda, cupo, ciclo y último extracto. */
export async function listCards(userId: string, options: { includeArchived?: boolean } = {}): Promise<CardSummary[]> {
  const today = todayIso();
  const month = monthRange(monthKey(today));
  const [cards, creditAccounts, debitSpent, plans] = await Promise.all([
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
    loadPlans(db, { card: { userId } }),
  ]);
  const balances = new Map(creditAccounts.map((a) => [a.id, a.balance]));
  const spent = new Map(debitSpent.map((s) => [s.cardId, toNumber(s._sum.amount)]));

  return Promise.all(
    cards.map(async (card): Promise<CardSummary> => {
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
      const cardPlans = plans.filter((p) => p.cardId === card.id);
      const lastStatement = card.statements[0] ? toStatementRow(card.statements[0], today) : null;
      const lastClosing = previousClosingBefore(cycles, today);
      const pending =
        lastClosing && lastClosing !== lastStatement?.closingDate ? periodEndingOn(cycles, lastClosing) : null;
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
          lastStatement,
          unclosed: pending
            ? {
                ...pending,
                estimatedBalance: billedBalance(
                  debtFromBalance(await accountBalanceAsOf(db, card.accountId, pending.closingDate)),
                  unbilledPrincipalOf(cardPlans, cycles, pending.closingDate),
                ),
              }
            : null,
          recentClosings: closingDatesBetween(cycles, addDays(today, -200), addDays(today, -1)).reverse().slice(0, 6),
          deferred: unbilledPrincipalOf(cardPlans, cycles, today),
        },
        debit: null,
      };
    }),
  );
}

export type InstallmentPlanView = {
  id: string;
  transactionId: string;
  description: string;
  purchaseDate: IsoDate;
  amount: number;
  installments: number;
  rateEa: number;
  /** Tasa mensual vencida equivalente, en porcentaje. */
  monthlyRatePct: number;
  method: InstallmentMethod;
  settledOn: IsoDate | null;
  schedule: ScheduledInstallment[];
  status: InstallmentStatus;
  /** Intereses de toda la tabla (sin las cuotas canceladas por un pago anticipado). */
  totalInterest: number;
};

function toPlanView(plan: LoadedPlan, cycles: readonly CycleRule[], today: IsoDate): InstallmentPlanView {
  const schedule = installmentSchedule(plan, cycles);
  return {
    id: plan.id,
    transactionId: plan.transactionId,
    description: plan.description,
    purchaseDate: plan.purchaseDate,
    amount: plan.amount,
    installments: plan.installments,
    rateEa: plan.rateEa,
    monthlyRatePct: monthlyRateFromEa(plan.rateEa) * 100,
    method: plan.method,
    settledOn: plan.settledOn,
    schedule,
    status: installmentStatusAt(schedule, plan, today),
    totalInterest: round2(schedule.filter((r) => !r.cancelled).reduce((sum, r) => sum + r.interest, 0)),
  };
}

export type CardDetail = CardSummary & {
  /** Historial del ciclo, de la regla más reciente a la más antigua. */
  cycles: (CycleRule & { id: string })[];
  /** Con las cuotas (capital + intereses) que factura cada corte. */
  statements: (CardStatementRow & { installmentsBilled: number })[];
  /** Compras diferidas a cuotas (solo crédito). */
  installmentPlans: InstallmentPlanView[];
  transactions: TransactionRow[];
  /** Deuda al cierre de cada mes (solo crédito). */
  debtSeries: { month: MonthKey; debt: number }[];
};

/** Detalle de una tarjeta: resumen, historial de fechas de corte, extractos y movimientos recientes. */
export async function getCardDetail(userId: string, cardId: string): Promise<CardDetail | null> {
  const today = todayIso();
  const summary = (await listCards(userId, { includeArchived: true })).find((c) => c.id === cardId);
  if (!summary) return null;
  const [cycles, statements, transactions, debtSeries, plans] = await Promise.all([
    db.cardCycle.findMany({ where: { cardId }, orderBy: { effectiveFrom: "desc" } }),
    db.cardStatement.findMany({ where: { cardId }, orderBy: { closingDate: "desc" }, include: statementInclude }),
    summary.kind === "CREDIT"
      ? listAccountTransactions(userId, summary.account.id, 50)
      : listCardTransactions(userId, cardId, 50),
    summary.kind === "CREDIT" ? monthlyDebt(userId, summary.account.id, today) : [],
    summary.kind === "CREDIT" ? loadPlans(db, { cardId }) : [],
  ]);
  const rules = cycles.map(toCycleRule);
  const installmentPlans = plans.map((p) => toPlanView(p, rules, today));
  return {
    ...summary,
    cycles: cycles.map((c) => ({ id: c.id, ...toCycleRule(c) })),
    statements: statements.map((s) => {
      const row = toStatementRow(s, today);
      const billed = installmentPlans.reduce(
        (sum, p) => sum + (installmentBilledOn(p.schedule, row.closingDate)?.payment ?? 0),
        0,
      );
      return { ...row, installmentsBilled: round2(billed) };
    }),
    installmentPlans,
    transactions,
    debtSeries,
  };
}

/** Deuda de la tarjeta al cierre de cada mes, desde su apertura hasta el mes actual. */
async function monthlyDebt(userId: string, accountId: string, today: IsoDate) {
  const [account, monthly] = await Promise.all([
    db.account.findUniqueOrThrow({ where: { id: accountId }, select: { openingBalance: true, openingDate: true } }),
    monthlyLedgerDeltas(userId),
  ]);
  const openingDate = fromDbDate(account.openingDate);
  return monthlyBalanceSeries({
    openingDate,
    openingBalance: openingDate <= today ? toNumber(account.openingBalance) : 0,
    monthlyDeltas: monthly.filter((m) => m.accountId === accountId && m.month <= monthKey(today)),
    endMonth: monthKey(today),
  }).map((p) => ({ month: p.month, debt: debtFromBalance(p.balance) }));
}

export type CardsOverview = {
  /** Tarjetas de crédito activas. */
  cards: {
    id: string;
    name: string;
    last4: string | null;
    network: CardNetwork;
    institution: CardSummary["institution"];
    debt: number;
    creditLimit: number | null;
    available: number | null;
    usedPct: number | null;
    /** Corte y fecha límite del periodo abierto. */
    currentPeriod: StatementPeriod | null;
    /** El extracto que se paga hoy (cerrado o estimado) si le falta algo por pagar. */
    pendingStatement: PreviewStatement | null;
  }[];
  totalDebt: number;
  /** Suma de los cupos registrados (null si ninguna tarjeta tiene cupo). */
  totalLimit: number | null;
  /** El pago más cercano con el mínimo sin cubrir (o el total, si no se conoce el mínimo). */
  nextPayment: NextCardPayment | null;
  overdueCount: number;
};

/**
 * Contrato para Resumen (paso 18.7): deuda total, cupos, próximo pago y extractos vencidos. Usa el mismo extracto que
 * la pantalla Tarjetas y `payCard` (`paymentPreview`): el del último corte, estimado si aún no se cierra.
 */
export async function getCardsOverview(userId: string): Promise<CardsOverview> {
  const today = todayIso();
  const credit = (await listCards(userId)).filter((c) => c.credit !== null);
  const cards = credit.map((c) => {
    const info = c.credit!;
    const { statement } = paymentPreview(info, today);
    return {
      id: c.id,
      name: c.name,
      last4: c.last4,
      network: c.network,
      institution: c.institution,
      debt: info.debt,
      creditLimit: info.creditLimit,
      available: info.available,
      usedPct: info.usedPct,
      currentPeriod: info.currentPeriod,
      pendingStatement: statement && statement.state.remaining > 0 ? statement : null,
    };
  });
  const limits = cards.map((c) => c.creditLimit).filter((l): l is number => l !== null);
  return {
    cards,
    totalDebt: round2(cards.reduce((sum, c) => sum + c.debt, 0)),
    totalLimit: limits.length ? round2(limits.reduce((sum, l) => sum + l, 0)) : null,
    nextPayment: nextCardPayment(credit, today),
    overdueCount: cards.filter((c) => c.pendingStatement?.state.status === "OVERDUE").length,
  };
}

export type CardOption = {
  id: string;
  name: string;
  kind: CardKind;
  network: CardNetwork;
  last4: string | null;
  /** Crédito: su cuenta `CREDIT_CARD`. Débito: la cuenta que debita. */
  accountId: string;
  archived: boolean;
};

/** Tarjetas para selectores ("Pagar con", filtro de Movimientos). Las archivadas solo si se piden. */
export async function listCardOptions(
  userId: string,
  options: { includeArchived?: boolean } = {},
): Promise<CardOption[]> {
  return db.card.findMany({
    where: { userId, ...(options.includeArchived ? {} : { archived: false }) },
    select: { id: true, name: true, kind: true, network: true, last4: true, accountId: true, archived: true },
    orderBy: [{ archived: "asc" }, { kind: "asc" }, { name: "asc" }],
  });
}

/** Días antes de la fecha límite para el recordatorio (null = sin recordatorios). */
export async function getCardReminderDays(userId: string): Promise<number | null> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { cardReminderDays: true } });
  return user.cardReminderDays;
}

export type DeferrablePurchase = { id: string; date: IsoDate; amount: number; description: string };

/** Compras con la tarjeta de crédito del último año que aún no están diferidas (para "Diferir a cuotas"). */
export async function listDeferrablePurchases(userId: string, cardId: string): Promise<DeferrablePurchase[]> {
  const rows = await db.transaction.findMany({
    where: {
      userId,
      cardId,
      type: "EXPENSE",
      card: { kind: "CREDIT" },
      installmentPlan: null,
      date: { gte: toDbDate(addDays(todayIso(), -365)) },
    },
    select: { id: true, date: true, amount: true, note: true, category: { select: { name: true } } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 60,
  });
  return rows.map((t) => ({
    id: t.id,
    date: fromDbDate(t.date),
    amount: toNumber(t.amount),
    description: t.note ?? t.category?.name ?? "Compra",
  }));
}
