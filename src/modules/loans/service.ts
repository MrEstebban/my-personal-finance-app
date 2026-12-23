import "server-only";
import type { z } from "zod";
import type { CategoryKind, TransactionSource } from "@/generated/prisma/enums";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { formatDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { assertOwnedAccount } from "@/modules/accounts/service";
import { LOAN_ACCOUNT_TYPES } from "@/modules/transactions/domain/ledger";
import { projectLoan } from "./domain/interest";
import { checkLoanPayment, validateLoanTerms, type LoanTerms } from "./domain/loan";
import { loadLoan, recalculateLoanInterest, syncLoanInterest, type LoadedLoan } from "./ledger";
import {
  termsFrom,
  type createLoanInput,
  type loanMovementInput,
  type updateLoanInput,
  type writeOffLoanInput,
} from "./schemas";

/**
 * Casos de uso de préstamos entre personas (D-31 a D-33). Cada préstamo es una cuenta `LOAN_RECEIVABLE` (me deben) o
 * `LOAN_PAYABLE` (debo) con su ficha `LoanDetails`; prestar y abonar son `TRANSFER`. Todo va en una transacción de
 * BD que termina causando (o recalculando) los intereses.
 */

/** Cuentas desde las que sale o a las que llega el dinero de un préstamo. */
const MONEY_ACCOUNT_TYPES = ["BANK", "WALLET", "CASH", "POCKET"] as const;

async function assertMoneyAccount(tx: Tx, userId: string, accountId: string) {
  const account = await assertOwnedAccount(tx, userId, accountId);
  if (!(MONEY_ACCOUNT_TYPES as readonly string[]).includes(account.type)) {
    throw new UserError("Usa una cuenta de banco, billetera, efectivo o cajita", "accountId");
  }
  if (account.archived) throw new UserError("La cuenta está archivada", "accountId");
  if (account.currency !== "COP") throw new UserError("La cuenta debe estar en pesos (COP)", "accountId");
  return account;
}

async function assertLoan(tx: Tx, userId: string, loanId: string): Promise<LoadedLoan> {
  const loan = await loadLoan(tx, userId, loanId);
  if (!loan) throw new UserError("El préstamo no existe");
  return loan;
}

function assertTerms(terms: LoanTerms) {
  const error = validateLoanTerms(terms);
  if (error) throw new UserError(error.message, error.field);
}

/** La fecha de un movimiento: no futura ni antes del préstamo. */
function assertMovementDate(loan: Pick<LoadedLoan, "terms">, date: IsoDate, today: IsoDate) {
  if (date > today) throw new UserError("La fecha no puede ser futura", "date");
  if (date < loan.terms.startDate) {
    throw new UserError(
      `El préstamo empezó el ${formatDate(loan.terms.startDate)}: usa esa fecha o una posterior`,
      "date",
    );
  }
}

/** Lo que se debe en una fecha, con los intereses causados hasta ese día. */
function owedOn(loan: LoadedLoan, date: IsoDate) {
  return projectLoan(loan.terms, loan.events, loan.recorded, date).state;
}

/** Transferencia que sube lo que se debe: presté (sale de mi cuenta) o me prestaron (llega a mi cuenta). */
function disbursementData(loan: { id: string; direction: LoadedLoan["direction"] }, moneyAccountId: string) {
  return loan.direction === "RECEIVABLE"
    ? { accountId: moneyAccountId, counterpartAccountId: loan.id }
    : { accountId: loan.id, counterpartAccountId: moneyAccountId };
}

/** Transferencia que baja lo que se debe: me pagan (llega a mi cuenta) o pago (sale de mi cuenta). */
function paymentData(loan: { id: string; direction: LoadedLoan["direction"] }, moneyAccountId: string) {
  return loan.direction === "RECEIVABLE"
    ? { accountId: loan.id, counterpartAccountId: moneyAccountId }
    : { accountId: moneyAccountId, counterpartAccountId: loan.id };
}

const detailsColumns = (t: LoanTerms) => ({
  monthlyRate: t.monthlyRatePct,
  interestBase: t.interestBase,
  interestDay: t.interestDay,
  repayment: t.repayment,
  installments: t.installments,
  firstDueDate: t.firstDueDate ? toDbDate(t.firstDueDate) : null,
  expectedPayoffDate: t.expectedPayoffDate ? toDbDate(t.expectedPayoffDate) : null,
});

/**
 * Nuevo préstamo. Con cuenta, el dinero sale de ella (presté) o llega a ella (me prestaron) con una `TRANSFER`; sin
 * cuenta, es un préstamo que ya existía y el monto queda como saldo inicial. Causa de una vez los intereses de los
 * periodos ya cerrados (si la fecha es pasada).
 */
/** Origen de los movimientos (`TELEGRAM` desde el bot, para que se puedan deshacer desde el chat). */
type Meta = { source?: TransactionSource };

export async function createLoan(userId: string, input: z.output<typeof createLoanInput>, meta: Meta = {}) {
  const today = todayIso();
  if (input.date > today) throw new UserError("La fecha no puede ser futura", "date");
  const terms = termsFrom(input, input.date);
  assertTerms(terms);
  return db.$transaction(async (tx) => {
    if (input.accountId) await assertMoneyAccount(tx, userId, input.accountId);
    const receivable = input.direction === "RECEIVABLE";
    const name = input.name ?? (receivable ? `Préstamo a ${input.counterparty}` : `Deuda con ${input.counterparty}`);
    const sign = receivable ? 1 : -1;
    const account = await tx.account.create({
      data: {
        userId,
        type: receivable ? "LOAN_RECEIVABLE" : "LOAN_PAYABLE",
        name,
        currency: "COP",
        openingBalance: input.accountId ? 0 : sign * input.amount,
        openingDate: toDbDate(input.date),
        notes: input.notes,
        loan: {
          create: { counterparty: input.counterparty, startDate: toDbDate(input.date), ...detailsColumns(terms) },
        },
      },
    });
    let transactionId: string | null = null;
    if (input.accountId) {
      ({ id: transactionId } = await tx.transaction.create({
        data: {
          userId,
          type: "TRANSFER",
          source: meta.source ?? "WEB",
          date: toDbDate(input.date),
          amount: input.amount,
          ...disbursementData({ id: account.id, direction: receivable ? "RECEIVABLE" : "PAYABLE" }, input.accountId),
          note: receivable ? `Préstamo a ${input.counterparty}` : `Préstamo de ${input.counterparty}`,
        },
      }));
    }
    await syncLoanInterest(tx, await assertLoan(tx, userId, account.id), today);
    return { id: account.id, transactionId };
  });
}

/**
 * Cambia la persona, el nombre, las notas o las condiciones. Si cambian las condiciones, los intereses ya causados
 * se recalculan desde el inicio (la tasa no tiene historial: D-32).
 */
export async function updateLoan(userId: string, input: z.output<typeof updateLoanInput>) {
  const today = todayIso();
  await db.$transaction(async (tx) => {
    const loan = await assertLoan(tx, userId, input.id);
    const terms = termsFrom(input, loan.terms.startDate);
    assertTerms(terms);
    await tx.account.update({ where: { id: loan.id }, data: { name: input.name, notes: input.notes } });
    await tx.loanDetails.update({
      where: { accountId: loan.id },
      data: { counterparty: input.counterparty, ...detailsColumns(terms) },
    });
    if (!sameTerms(terms, loan.terms)) {
      await recalculateLoanInterest(tx, userId, loan.id, loan.terms.startDate, today);
    }
  });
}

function sameTerms(a: LoanTerms, b: LoanTerms): boolean {
  return (Object.keys(a) as (keyof LoanTerms)[]).every((key) => a[key] === b[key]);
}

/** Prestar más (me deben) o recibir más (debo). */
export async function lendMore(userId: string, input: z.output<typeof loanMovementInput>, meta: Meta = {}) {
  const today = todayIso();
  return db.$transaction(async (tx) => {
    const loan = await assertLoan(tx, userId, input.id);
    if (loan.writtenOffAt) throw new UserError("El préstamo está cerrado: deshaz el cierre antes de prestar más");
    assertMovementDate(loan, input.date, today);
    await assertMoneyAccount(tx, userId, input.accountId);
    const created = await tx.transaction.create({
      data: {
        userId,
        type: "TRANSFER",
        source: meta.source ?? "WEB",
        date: toDbDate(input.date),
        amount: input.amount,
        ...disbursementData(loan, input.accountId),
        note:
          input.note ??
          (loan.direction === "RECEIVABLE"
            ? `Préstamo adicional a ${loan.counterparty}`
            : `Préstamo adicional de ${loan.counterparty}`),
      },
    });
    await recalculateLoanInterest(tx, userId, loan.id, input.date, today);
    return { id: created.id };
  });
}

/**
 * Registra un abono (me pagan o pago): una `TRANSFER` que paga primero los intereses pendientes y luego el capital.
 * No puede pasar de lo que se debía en esa fecha. Devuelve el reparto.
 */
export async function recordLoanPayment(userId: string, input: z.output<typeof loanMovementInput>, meta: Meta = {}) {
  const today = todayIso();
  return db.$transaction(async (tx) => {
    const loan = await assertLoan(tx, userId, input.id);
    assertMovementDate(loan, input.date, today);
    await assertMoneyAccount(tx, userId, input.accountId);
    const check = checkLoanPayment(input.amount, owedOn(loan, input.date).owed);
    if (check.error) throw new UserError(check.error, "amount");
    const created = await tx.transaction.create({
      data: {
        userId,
        type: "TRANSFER",
        source: meta.source ?? "WEB",
        date: toDbDate(input.date),
        amount: input.amount,
        ...paymentData(loan, input.accountId),
        note:
          input.note ??
          (loan.direction === "RECEIVABLE" ? `Abono de ${loan.counterparty}` : `Abono a ${loan.counterparty}`),
      },
    });
    await recalculateLoanInterest(tx, userId, loan.id, input.date, today);
    const after = await assertLoan(tx, userId, loan.id);
    const split = owedOn(after, today).splits.find((s) => s.id === created.id);
    return { id: created.id, toInterest: split?.toInterest ?? 0, toPrincipal: split?.toPrincipal ?? 0 };
  });
}

const WRITE_OFF_CATEGORY: Record<
  LoadedLoan["direction"],
  { kind: CategoryKind; name: string; icon: string; color: string }
> = {
  RECEIVABLE: { kind: "EXPENSE", name: "Préstamos incobrables", icon: "credit-card", color: "#a29aa8" },
  PAYABLE: { kind: "INCOME", name: "Deudas perdonadas", icon: "gift", color: "#e87ba4" },
};

/**
 * "Dar por perdido" (me deben → gasto en "Préstamos incobrables") o "Me la perdonaron" (debo → ingreso en "Deudas
 * perdonadas"): un movimiento en la cuenta del préstamo por lo que se debía en esa fecha (D-33). Desde esa fecha no se
 * causan más intereses. La categoría se crea si no existe.
 */
export async function writeOffLoan(userId: string, input: z.output<typeof writeOffLoanInput>) {
  const today = todayIso();
  return db.$transaction(async (tx) => {
    const loan = await assertLoan(tx, userId, input.id);
    if (loan.writtenOffAt) throw new UserError("El préstamo ya está cerrado");
    assertMovementDate(loan, input.date, today);
    // Lo que se debía ese día, con los intereses causados hasta entonces (registrados o no).
    const owed = round2(owedOn(loan, input.date).owed);
    if (owed <= 0) throw new UserError("El préstamo no tiene saldo pendiente en esa fecha", "date");
    const category = WRITE_OFF_CATEGORY[loan.direction];
    const { id: categoryId } = await tx.category.upsert({
      where: { userId_kind_name: { userId, kind: category.kind, name: category.name } },
      create: { userId, ...category },
      update: {},
    });
    const receivable = loan.direction === "RECEIVABLE";
    const created = await tx.transaction.create({
      data: {
        userId,
        type: category.kind,
        date: toDbDate(input.date),
        amount: owed,
        accountId: loan.id,
        categoryId,
        note:
          input.note ??
          (receivable ? `Préstamo dado por perdido · ${loan.counterparty}` : `Deuda perdonada · ${loan.counterparty}`),
      },
    });
    await tx.loanDetails.update({
      where: { accountId: loan.id },
      data: { writtenOffAt: toDbDate(input.date), writeOffTransactionId: created.id },
    });
    await recalculateLoanInterest(tx, userId, loan.id, input.date, today);
    return { id: created.id, amount: owed };
  });
}

/** Deshace el cierre: borra su movimiento y vuelve a causar los intereses desde esa fecha. */
export async function undoLoanWriteOff(userId: string, loanId: string) {
  const today = todayIso();
  await db.$transaction(async (tx) => {
    const loan = await assertLoan(tx, userId, loanId);
    if (!loan.writtenOffAt) throw new UserError("El préstamo no está cerrado");
    if (loan.writeOffTransactionId) await tx.transaction.delete({ where: { id: loan.writeOffTransactionId } });
    await tx.loanDetails.update({ where: { accountId: loan.id }, data: { writtenOffAt: null } });
    await recalculateLoanInterest(tx, userId, loan.id, loan.writtenOffAt, today);
  });
}

/** Archivar solo un préstamo sin saldo (saldado o cerrado); restaurar, siempre. */
export async function setLoanArchived(userId: string, loanId: string, archived: boolean) {
  const today = todayIso();
  await db.$transaction(async (tx) => {
    const loan = await assertLoan(tx, userId, loanId);
    if (archived && owedOn(loan, today).owed > 0) {
      throw new UserError("El préstamo aún tiene saldo: sáldalo o dalo por cerrado antes de archivarlo");
    }
    await tx.account.update({ where: { id: loan.id }, data: { archived } });
  });
}

/**
 * Borra un préstamo registrado por error: solo si no tiene abonos, desembolsos adicionales ni cierre. Se van con él
 * la transferencia inicial y sus intereses causados (en cascada con la cuenta).
 */
export async function deleteLoan(userId: string, loanId: string) {
  await db.$transaction(async (tx) => {
    const loan = await assertLoan(tx, userId, loanId);
    const disbursements = loan.events.filter((e) => e.kind === "DISBURSEMENT").length;
    if (disbursements > 1 || loan.events.some((e) => e.kind !== "DISBURSEMENT")) {
      throw new UserError("El préstamo ya tiene abonos o más movimientos: archívalo cuando esté saldado");
    }
    await tx.account.delete({ where: { id: loan.id } });
  });
}

/**
 * Paso del cron diario (19.8): causa los intereses de los periodos ya cerrados de todos los préstamos activos (o los
 * de un usuario). Idempotente (`syncLoanInterest`) y recupera los días en que el cron no corrió; cada préstamo va en
 * su propia transacción, así uno con error no frena a los demás (`errors`).
 */
export async function accrueDueLoanInterest({ today = todayIso(), userId }: { today?: IsoDate; userId?: string } = {}) {
  const loans = await db.account.findMany({
    where: { type: { in: [...LOAN_ACCOUNT_TYPES] }, archived: false, ...(userId ? { userId } : {}) },
    select: { id: true, userId: true },
  });
  const result = { loans: loans.length, created: 0, errors: [] as { loanId: string; message: string }[] };
  for (const { id, userId: owner } of loans) {
    try {
      result.created += await db.$transaction(async (tx) => {
        const loan = await loadLoan(tx, owner, id);
        return loan ? syncLoanInterest(tx, loan, today) : 0;
      });
    } catch (error) {
      result.errors.push({ loanId: id, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}

/** Preferencia de recordatorios de cobro y pago (null = no enviar ningún recordatorio de préstamos). */
export async function setLoanReminderDays(userId: string, days: number | null) {
  await db.user.update({ where: { id: userId }, data: { loanReminderDays: days } });
}
