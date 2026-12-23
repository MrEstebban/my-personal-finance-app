import "server-only";
import { db } from "@/lib/db";
import { todayIso, type IsoDate, type MonthKey } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { listAccountTransactions, type TransactionRow } from "@/modules/transactions/queries";
import {
  installmentStates,
  loanInstallmentSchedule,
  nextInstallment,
  type LoanInstallmentState,
} from "./domain/installments";
import { owedByMonth, projectLoan, type InterestPeriod } from "./domain/interest";
import type { LoanDirection } from "./domain/ledger-events";
import { loanStatus, type LoanStatus, type LoanTerms, type PaymentSplit } from "./domain/loan";
import { loanDueDates, type LoanDueDates } from "./domain/reminders";
import { loadLoans, type LoadedLoan } from "./ledger";

/**
 * Lecturas de préstamos (D-31 a D-33). El estado se proyecta a hoy: incluye los intereses de los periodos ya cerrados
 * aunque la app aún no los haya registrado (`unrecordedInterest`; los registra la siguiente operación o el cron).
 */

export type LoanNextDue = {
  date: IsoDate;
  amount: number;
  /** Número de la cuota (cuotas fijas) o null (fecha esperada de pago). */
  installment: number | null;
};

export type LoanSummary = {
  id: string;
  name: string;
  archived: boolean;
  notes: string | null;
  direction: LoanDirection;
  counterparty: string;
  terms: LoanTerms;
  /** Lo que se debe hoy: capital + intereses pendientes. */
  owed: number;
  principal: number;
  pendingInterest: number;
  disbursed: number;
  paid: number;
  interestAccrued: number;
  writtenOff: number;
  writtenOffAt: IsoDate | null;
  unrecordedInterest: number;
  status: LoanStatus;
  nextDue: LoanNextDue | null;
  overdueInstallments: number;
};

type Computed = {
  summary: LoanSummary;
  periods: InterestPeriod[];
  installments: LoanInstallmentState[];
  splits: PaymentSplit[];
};

function compute(loan: LoadedLoan, today: IsoDate): Computed {
  const { state, periods, unrecordedInterest } = projectLoan(loan.terms, loan.events, loan.recorded, today);
  const installments =
    loan.terms.repayment === "INSTALLMENTS"
      ? installmentStates(loanInstallmentSchedule(loan.terms, state.disbursed), state.paid, today)
      : [];
  const overdueInstallments = installments.filter((i) => i.status === "OVERDUE").length;
  let nextDue: LoanNextDue | null = null;
  if (state.owed > 0) {
    const next = nextInstallment(installments);
    if (next) nextDue = { date: next.dueDate, amount: next.remaining, installment: next.number };
    else if (loan.terms.repayment === "FLEXIBLE" && loan.terms.expectedPayoffDate) {
      nextDue = { date: loan.terms.expectedPayoffDate, amount: state.owed, installment: null };
    }
  }
  return {
    summary: {
      id: loan.id,
      name: loan.name,
      archived: loan.archived,
      notes: loan.notes,
      direction: loan.direction,
      counterparty: loan.counterparty,
      terms: loan.terms,
      owed: state.owed,
      principal: state.principal,
      pendingInterest: state.pendingInterest,
      disbursed: state.disbursed,
      paid: state.paid,
      interestAccrued: state.interestAccrued,
      writtenOff: state.writtenOff,
      writtenOffAt: loan.writtenOffAt,
      unrecordedInterest,
      status: loanStatus({ state, terms: loan.terms, overdueInstallments, today }),
      nextDue,
      overdueInstallments,
    },
    periods,
    installments,
    splits: state.splits,
  };
}

/** Préstamos del usuario (activos primero), con lo que se debe hoy, su estado y el próximo cobro o pago. */
export async function listLoans(userId: string, options: { includeArchived?: boolean } = {}): Promise<LoanSummary[]> {
  const today = todayIso();
  const loans = await loadLoans(db, { userId, ...(options.includeArchived ? {} : { archived: false }) });
  return loans.map((loan) => compute(loan, today).summary);
}

export type LoanDetail = LoanSummary & {
  /** Intereses de cada periodo cerrado (registrados o por registrar). */
  interestPeriods: InterestPeriod[];
  /** Cuotas con su estado (solo cuotas fijas). */
  installments: LoanInstallmentState[];
  /** Reparto de cada abono y del cierre entre intereses y capital. */
  payments: PaymentSplit[];
  /** Lo que se debía al cierre de cada mes (el actual, a hoy). */
  owedSeries: { month: MonthKey; owed: number }[];
  transactions: TransactionRow[];
};

export async function getLoanDetail(userId: string, loanId: string): Promise<LoanDetail | null> {
  const today = todayIso();
  const [loan] = await loadLoans(db, { id: loanId, userId });
  if (!loan) return null;
  const { summary, periods, installments, splits } = compute(loan, today);
  return {
    ...summary,
    interestPeriods: periods,
    installments,
    payments: splits,
    owedSeries: owedByMonth(loan.events, periods, loan.terms.startDate, today),
    transactions: await listAccountTransactions(userId, loanId, 200),
  };
}

export type LoansOverview = {
  receivable: { total: number; count: number };
  payable: { total: number; count: number };
  /** El próximo cobro (me deben) y el próximo pago (debo), con el nombre del préstamo. */
  nextCollection: (LoanNextDue & { loanId: string; name: string }) | null;
  nextPayment: (LoanNextDue & { loanId: string; name: string }) | null;
  overdueCount: number;
};

/** Contrato para Resumen (paso 19.6): me deben, debo, próximos cobro y pago y préstamos atrasados (activos con saldo). */
export async function getLoansOverview(userId: string): Promise<LoansOverview> {
  return summarizeLoans(await listLoans(userId));
}

/** El resumen de `getLoansOverview` a partir de préstamos ya cargados (los archivados no cuentan). */
export function summarizeLoans(all: readonly LoanSummary[]): LoansOverview {
  const loans = all.filter((l) => !l.archived && l.owed > 0);
  const side = (direction: LoanDirection) => loans.filter((l) => l.direction === direction);
  const next = (direction: LoanDirection) =>
    side(direction)
      .filter((l) => l.nextDue)
      .map((l) => ({ ...l.nextDue!, loanId: l.id, name: l.name }))
      .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  const total = (direction: LoanDirection) => round2(side(direction).reduce((sum, l) => sum + l.owed, 0));
  return {
    receivable: { total: total("RECEIVABLE"), count: side("RECEIVABLE").length },
    payable: { total: total("PAYABLE"), count: side("PAYABLE").length },
    nextCollection: next("RECEIVABLE"),
    nextPayment: next("PAYABLE"),
    overdueCount: loans.filter((l) => l.status === "OVERDUE").length,
  };
}

export type LoanReminderCandidate = {
  id: string;
  name: string;
  counterparty: string;
  direction: LoanDirection;
  lastReminderOn: IsoDate | null;
  due: LoanDueDates;
};

/** Préstamos activos con saldo y sus fechas de cobro o pago a `today` (para los recordatorios del cron, 19.8). */
export async function listLoanReminderCandidates(userId: string, today: IsoDate): Promise<LoanReminderCandidate[]> {
  const loans = await loadLoans(db, { userId, archived: false });
  return loans.flatMap((loan) => {
    const { summary, installments } = compute(loan, today);
    const due = loanDueDates(loan.terms, installments, summary.owed, today);
    if (!due.upcoming && !due.overdue) return [];
    return [
      {
        id: loan.id,
        name: loan.name,
        counterparty: loan.counterparty,
        direction: loan.direction,
        lastReminderOn: loan.lastReminderOn,
        due,
      },
    ];
  });
}

/** Días antes de una fecha de cobro o pago para avisar (null = no enviar recordatorios de préstamos). */
export async function getLoanReminderDays(userId: string): Promise<number | null> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { loanReminderDays: true } });
  return user.loanReminderDays;
}
