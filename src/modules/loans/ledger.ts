import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import { formatDate, fromDbDate, toDbDate, type IsoDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { LOAN_ACCOUNT_TYPES } from "@/modules/transactions/domain/ledger";
import { accrueInterest } from "./domain/interest";
import { loanDirection, loanEventsFromLedger, type LoanDirection } from "./domain/ledger-events";
import type { LoanEvent, LoanTerms } from "./domain/loan";

/**
 * Préstamos en el libro contable (D-31, D-32): carga cada préstamo con su línea de tiempo (de los movimientos de su
 * cuenta) y causa sus intereses como `YIELD` (me deben) o `FEE` (debo), una sola vez por periodo
 * (`LoanInterestCharge`). Lo usan los casos de uso (`service.ts`), las consultas y el servicio de movimientos.
 */

export type LoadedLoan = {
  id: string;
  userId: string;
  name: string;
  archived: boolean;
  notes: string | null;
  direction: LoanDirection;
  counterparty: string;
  terms: LoanTerms;
  writtenOffAt: IsoDate | null;
  writeOffTransactionId: string | null;
  lastReminderOn: IsoDate | null;
  /** Desembolsos, abonos y cierre (sin los intereses de la app). */
  events: LoanEvent[];
  /** Intereses ya causados por periodo (0 si se borró su movimiento). */
  recorded: Map<IsoDate, number>;
};

const loanInclude = {
  loan: { include: { interestCharges: { include: { transaction: { select: { amount: true } } } } } },
} as const;

type LoanAccountRow = Prisma.AccountGetPayload<{ include: typeof loanInclude }>;

const movementSelect = {
  id: true,
  type: true,
  date: true,
  amount: true,
  accountId: true,
  counterpartAccountId: true,
  counterpartAmount: true,
} as const;

function termsOf(details: NonNullable<LoanAccountRow["loan"]>): LoanTerms {
  return {
    startDate: fromDbDate(details.startDate),
    monthlyRatePct: toNumber(details.monthlyRate),
    interestBase: details.interestBase,
    interestDay: details.interestDay,
    repayment: details.repayment,
    installments: details.installments,
    firstDueDate: details.firstDueDate ? fromDbDate(details.firstDueDate) : null,
    expectedPayoffDate: details.expectedPayoffDate ? fromDbDate(details.expectedPayoffDate) : null,
  };
}

/** Préstamos (cuentas `LOAN_*` con su ficha) que cumplen `where`, con su línea de tiempo. */
export async function loadLoans(client: Tx | typeof db, where: Prisma.AccountWhereInput): Promise<LoadedLoan[]> {
  const accounts = (
    await client.account.findMany({
      where: { ...where, type: { in: [...LOAN_ACCOUNT_TYPES] } },
      include: loanInclude,
      orderBy: [{ archived: "asc" }, { name: "asc" }],
    })
  ).filter((a): a is LoanAccountRow & { loan: NonNullable<LoanAccountRow["loan"]> } => a.loan !== null);
  if (!accounts.length) return [];
  const ids = accounts.map((a) => a.id);
  const movements = await client.transaction.findMany({
    where: { OR: [{ accountId: { in: ids } }, { counterpartAccountId: { in: ids } }] },
    select: movementSelect,
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });

  return accounts.map((a) => {
    const details = a.loan;
    const direction = loanDirection(a.type as "LOAN_RECEIVABLE" | "LOAN_PAYABLE");
    const charges = details.interestCharges;
    const interestIds = new Set(charges.map((c) => c.transactionId).filter((id): id is string => id !== null));
    const mine = movements.filter((m) => m.accountId === a.id || m.counterpartAccountId === a.id);
    return {
      id: a.id,
      userId: a.userId,
      name: a.name,
      archived: a.archived,
      notes: a.notes,
      direction,
      counterparty: details.counterparty,
      terms: termsOf(details),
      writtenOffAt: details.writtenOffAt ? fromDbDate(details.writtenOffAt) : null,
      writeOffTransactionId: details.writeOffTransactionId,
      lastReminderOn: details.lastReminderOn ? fromDbDate(details.lastReminderOn) : null,
      events: loanEventsFromLedger({
        accountId: a.id,
        direction,
        openingBalance: toNumber(a.openingBalance),
        openingDate: fromDbDate(a.openingDate),
        movements: mine.map((m) => ({
          id: m.id,
          type: m.type,
          date: fromDbDate(m.date),
          amount: toNumber(m.amount),
          accountId: m.accountId,
          counterpartAccountId: m.counterpartAccountId,
          counterpartAmount: m.counterpartAmount === null ? null : toNumber(m.counterpartAmount),
        })),
        interestIds,
        writeOffId: details.writeOffTransactionId,
      }),
      recorded: new Map(
        charges.map((c) => [fromDbDate(c.periodEnd), c.transaction ? toNumber(c.transaction.amount) : 0]),
      ),
    };
  });
}

export async function loadLoan(client: Tx | typeof db, userId: string, loanId: string): Promise<LoadedLoan | null> {
  return (await loadLoans(client, { id: loanId, userId }))[0] ?? null;
}

/**
 * Causa los intereses de los periodos cerrados hasta `today` que aún no estén registrados: el movimiento (`YIELD` si
 * me deben, `FEE` si debo, `source = SYSTEM`) el día del periodo. Idempotente: la marca única (préstamo, periodo) va
 * antes del movimiento, así dos causaciones a la vez no duplican. Devuelve cuántos creó.
 */
export async function syncLoanInterest(tx: Tx, loan: LoadedLoan, today: IsoDate): Promise<number> {
  let created = 0;
  for (const period of accrueInterest(loan.terms, loan.events, today, loan.recorded)) {
    if (period.recorded || period.amount <= 0) continue;
    const periodEnd = toDbDate(period.periodEnd);
    const { count } = await tx.loanInterestCharge.createMany({
      data: [{ accountId: loan.id, periodEnd }],
      skipDuplicates: true,
    });
    if (!count) continue;
    const interest = await tx.transaction.create({
      data: {
        userId: loan.userId,
        type: loan.direction === "RECEIVABLE" ? "YIELD" : "FEE",
        date: periodEnd,
        amount: period.amount,
        accountId: loan.id,
        note: `Intereses al ${formatDate(period.periodEnd)} · ${loan.counterparty}`,
        source: "SYSTEM",
      },
    });
    await tx.loanInterestCharge.update({
      where: { accountId_periodEnd: { accountId: loan.id, periodEnd } },
      data: { transactionId: interest.id },
    });
    created++;
  }
  return created;
}

/**
 * Vuelve a causar los intereses de los periodos que terminan **después** de `from` (un abono, desembolso o cierre de
 * esa fecha cambia el capital desde el periodo que empieza ese día): borra sus marcas y movimientos y causa de nuevo.
 * Si se borró el movimiento de "dar por perdido", también quita la fecha del cierre.
 */
export async function recalculateLoanInterest(tx: Tx, userId: string, loanId: string, from: IsoDate, today: IsoDate) {
  const where = { accountId: loanId, periodEnd: { gt: toDbDate(from) } };
  const charges = await tx.loanInterestCharge.findMany({ where, select: { transactionId: true } });
  const ids = charges.map((c) => c.transactionId).filter((id): id is string => id !== null);
  await tx.loanInterestCharge.deleteMany({ where });
  if (ids.length) await tx.transaction.deleteMany({ where: { id: { in: ids } } });
  await tx.loanDetails.updateMany({
    where: { accountId: loanId, writeOffTransactionId: null, writtenOffAt: { not: null } },
    data: { writtenOffAt: null },
  });
  const loan = await loadLoan(tx, userId, loanId);
  if (loan) await syncLoanInterest(tx, loan, today);
}

/**
 * Mantiene los préstamos al crear, editar o borrar un movimiento desde Movimientos (misma transacción de BD): si toca
 * la cuenta de un préstamo, recalcula sus intereses desde la fecha del movimiento.
 */
export async function syncLoansAfterMovement(
  tx: Tx,
  userId: string,
  accountIds: readonly (string | null)[],
  from: IsoDate,
  today: IsoDate,
) {
  const ids = accountIds.filter((id): id is string => id !== null);
  if (!ids.length) return;
  const loans = await tx.account.findMany({
    where: { id: { in: ids }, userId, type: { in: [...LOAN_ACCOUNT_TYPES] } },
    select: { id: true },
  });
  for (const loan of loans) await recalculateLoanInterest(tx, userId, loan.id, from, today);
}
