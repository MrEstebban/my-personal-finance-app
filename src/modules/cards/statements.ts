import "server-only";
import type { z } from "zod";
import type { CardPaymentKind, TransactionSource } from "@/generated/prisma/enums";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { addDays, formatDate, fromDbDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import { accountBalanceAsOf } from "@/modules/accounts/queries";
import { assertOwnedAccount } from "@/modules/accounts/service";
import {
  closedPeriodsBetween,
  closingDatesBetween,
  periodEndingOn,
  previousClosingBefore,
  type CycleRule,
} from "./domain/cycle";
import { billedBalance } from "./domain/installments";
import { CARD_PAYMENT_KIND_LABELS } from "./domain/labels";
import {
  checkPayment,
  debtFromBalance,
  suggestedPaymentAmount,
  paymentOptions,
  statementState,
  type PaymentOptions,
  type StatementState,
} from "./domain/statement";
import { syncInstallmentCharges, unbilledPrincipalOf } from "./installment-ledger";
import type { payCardInput, recordStatementInput } from "./schemas";
import { assertCreditCard } from "./service";

/**
 * Extractos y pagos de tarjetas de crédito (D-29).
 *
 * - El extracto de un corte guarda el saldo facturado: la deuda al corte (incluido el día de corte) menos el capital
 *   de las compras a cuotas que aún no se factura. Lo crea el sistema (`SYSTEM`, se recalcula al volver a cerrarlo)
 *   o se copia del banco (`WEB`, ya no se recalcula). Al cerrar se causan los intereses de las cuotas (paso 18.13).
 * - Un pago es una `TRANSFER` de la cuenta de origen a la cuenta de la tarjeta con su `CardPayment`, enlazado al
 *   último extracto cerrado antes de la fecha del pago mientras le falte algo por pagar. El estado del extracto se
 *   deriva de esos pagos.
 */

type CreditCard = Awaited<ReturnType<typeof assertCreditCard>>;
type CardRef = Pick<CreditCard, "id" | "accountId" | "userId">;

/** Cuentas desde las que se puede pagar una tarjeta. */
const PAYMENT_SOURCE_TYPES = ["BANK", "WALLET", "CASH", "POCKET"] as const;

async function cyclesOf(tx: Tx, cardId: string): Promise<CycleRule[]> {
  const rows = await tx.cardCycle.findMany({ where: { cardId } });
  return rows.map((c) => ({
    effectiveFrom: fromDbDate(c.effectiveFrom),
    closingDay: c.closingDay,
    dueDay: c.dueDay,
    dueDaysAfterClosing: c.dueDaysAfterClosing,
  }));
}

/** Monto que recibe la tarjeta en un pago (en una transferencia entre monedas, el del destino). */
function paymentAmount(t: { amount: { toString(): string }; counterpartAmount: { toString(): string } | null }) {
  return toNumber(t.counterpartAmount ?? t.amount);
}

/**
 * Crea o recalcula el extracto de un corte con lo facturado a esa fecha. Idempotente; si ya se copiaron los datos del
 * banco (`WEB`), no lo toca (los intereses de las cuotas sí se causan: suben la deuda).
 */
async function closeStatementTx(tx: Tx, card: CardRef, closingDate: IsoDate) {
  // El día de corte el periodo sigue abierto (aún se registran compras de ese día): se cierra desde el día siguiente.
  if (closingDate >= todayIso()) {
    throw new UserError("El extracto se cierra a partir del día siguiente al corte", "closingDate");
  }
  const cycles = await cyclesOf(tx, card.id);
  const period = closingDatesBetween(cycles, closingDate, closingDate).length
    ? periodEndingOn(cycles, closingDate)
    : null;
  if (!period) {
    throw new UserError(`El ${formatDate(closingDate)} no es una fecha de corte de la tarjeta`, "closingDate");
  }
  const plans = await syncInstallmentCharges(tx, card, cycles, todayIso());
  const existing = await tx.cardStatement.findUnique({
    where: { cardId_closingDate: { cardId: card.id, closingDate: toDbDate(closingDate) } },
  });
  if (existing?.source === "WEB") return { id: existing.id, created: false };
  const data = {
    periodStart: toDbDate(period.periodStart),
    dueDate: toDbDate(period.dueDate),
    statementBalance: billedBalance(
      debtFromBalance(await accountBalanceAsOf(tx, card.accountId, closingDate)),
      unbilledPrincipalOf(plans, cycles, closingDate),
    ),
  };
  if (existing) {
    await tx.cardStatement.update({ where: { id: existing.id }, data });
    return { id: existing.id, created: false };
  }
  const created = await tx.cardStatement.create({
    data: { cardId: card.id, closingDate: toDbDate(closingDate), source: "SYSTEM", ...data },
  });
  return { id: created.id, created: true };
}

/**
 * Causa los intereses pendientes de las cuotas y recalcula los extractos automáticos (`SYSTEM`) con corte desde
 * `from`, p. ej. al diferir a cuotas una compra que ya estaba en extractos cerrados.
 */
export async function recalculateStatementsFrom(tx: Tx, card: CardRef, from: IsoDate) {
  await syncInstallmentCharges(tx, card, await cyclesOf(tx, card.id), todayIso());
  const statements = await tx.cardStatement.findMany({
    where: { cardId: card.id, source: "SYSTEM", closingDate: { gte: toDbDate(from) } },
    select: { closingDate: true },
  });
  for (const s of statements) await closeStatementTx(tx, card, fromDbDate(s.closingDate));
}

/** Cierra el extracto de un corte que ya llegó (lo usa el cron diario; idempotente). */
export async function closeStatement(userId: string, cardId: string, closingDate: IsoDate) {
  return db.$transaction(async (tx) => {
    const card = await assertCreditCard(tx, userId, cardId);
    return closeStatementTx(tx, card, closingDate);
  });
}

/**
 * Hasta dónde mira atrás el cierre automático: recupera los cortes que el cron no alcanzó a cerrar (unos 3 meses),
 * sin llenar de extractos viejos una tarjeta registrada con historia (y sin bloquear el cambio de fechas de corte).
 */
export const AUTO_CLOSE_LOOKBACK_DAYS = 93;

export type CloseDueResult = {
  cards: number;
  created: number;
  recalculated: number;
  errors: { cardId: string; message: string }[];
};

/**
 * Cron diario (paso 18.9): cierra los extractos cuyo corte ya pasó (desde el día siguiente al corte). Idempotente:
 * repetir no duplica; los automáticos (`SYSTEM`) se recalculan por si se registraron compras tarde y los copiados del
 * banco (`WEB`) no se tocan. Una tarjeta con problemas no frena a las demás.
 */
export async function closeDueStatements({
  userId,
  today = todayIso(),
}: { userId?: string; today?: IsoDate } = {}): Promise<CloseDueResult> {
  const cards = await db.card.findMany({
    where: { kind: "CREDIT", archived: false, ...(userId ? { userId } : {}) },
    select: { id: true, accountId: true, userId: true, cycles: true },
  });
  const result: CloseDueResult = { cards: cards.length, created: 0, recalculated: 0, errors: [] };
  const from = addDays(today, -AUTO_CLOSE_LOOKBACK_DAYS);
  for (const card of cards) {
    const cycles = card.cycles.map((c) => ({
      effectiveFrom: fromDbDate(c.effectiveFrom),
      closingDay: c.closingDay,
      dueDay: c.dueDay,
      dueDaysAfterClosing: c.dueDaysAfterClosing,
    }));
    const periods = closedPeriodsBetween(cycles, from, today);
    if (!periods.length) continue;
    try {
      await db.$transaction(async (tx) => {
        // También si todos los extractos se copiaron del banco: los intereses de las cuotas suben la deuda.
        await syncInstallmentCharges(tx, card, cycles, today);
        for (const period of periods) {
          const before = await tx.cardStatement.findUnique({
            where: { cardId_closingDate: { cardId: card.id, closingDate: toDbDate(period.closingDate) } },
            select: { source: true },
          });
          if (before?.source === "WEB") continue;
          const { created } = await closeStatementTx(tx, card, period.closingDate);
          if (created) result.created++;
          else result.recalculated++;
        }
      });
    } catch (error) {
      result.errors.push({ cardId: card.id, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}

/**
 * Copia los datos del extracto del banco: saldo facturado (opcional: sin él queda el calculado) y pago mínimo. Crea
 * el extracto si aún no existe; si el mínimo no cuadra, no queda nada guardado.
 */
export async function recordStatement(userId: string, input: z.output<typeof recordStatementInput>) {
  return db.$transaction(async (tx) => {
    const card = await assertCreditCard(tx, userId, input.cardId);
    const { id } = await closeStatementTx(tx, card, input.closingDate);
    const current = await tx.cardStatement.findUniqueOrThrow({ where: { id } });
    const statementBalance = input.statementBalance ?? toNumber(current.statementBalance);
    if (input.minimumPayment !== null && input.minimumPayment > statementBalance) {
      throw new UserError("El pago mínimo no puede ser mayor que el saldo del extracto", "minimumPayment");
    }
    await tx.cardStatement.update({
      where: { id },
      data: { statementBalance, minimumPayment: input.minimumPayment, source: "WEB" },
    });
    return { id };
  });
}

type StatementToPay = { id: string; closingDate: IsoDate; state: StatementState };

/**
 * El extracto que paga un pago de esa fecha: el último corte antes de la fecha (si aún no se cerró, se cierra
 * aquí). `exceptTransactionId` deja fuera el propio pago al editarlo. Null si la tarjeta aún no tiene cortes.
 */
async function statementToPay(
  tx: Tx,
  card: CardRef,
  date: IsoDate,
  exceptTransactionId?: string,
): Promise<StatementToPay | null> {
  const closing = previousClosingBefore(await cyclesOf(tx, card.id), date);
  if (!closing || closing >= todayIso()) return null;
  const { id } = await closeStatementTx(tx, card, closing);
  const statement = await tx.cardStatement.findUniqueOrThrow({
    where: { id },
    include: {
      payments: {
        where: exceptTransactionId ? { transactionId: { not: exceptTransactionId } } : {},
        select: { transaction: { select: { amount: true, counterpartAmount: true } } },
      },
    },
  });
  return {
    id,
    closingDate: closing,
    state: statementState(
      {
        statementBalance: toNumber(statement.statementBalance),
        minimumPayment: statement.minimumPayment === null ? null : toNumber(statement.minimumPayment),
        dueDate: fromDbDate(statement.dueDate),
        payments: statement.payments.map((p) => paymentAmount(p.transaction)),
      },
      date,
    ),
  };
}

/** Monto de *Pago mínimo* / *Pago total* cuando no se escribe uno. */
function suggestedAmount(kind: CardPaymentKind, options: PaymentOptions, statement: StatementToPay | null): number {
  const suggested = suggestedPaymentAmount(kind, options, statement?.closingDate ?? null);
  if (suggested.error !== null) throw new UserError(suggested.error, kind === "PARTIAL" ? "amount" : "kind");
  return suggested.amount;
}

/**
 * Paga una tarjeta de crédito: `TRANSFER` desde la cuenta de origen + `CardPayment` enlazado al extracto, todo en una
 * transacción de BD. Devuelve un aviso si un abono queda por debajo del mínimo pendiente.
 */
export async function payCard(
  userId: string,
  input: z.output<typeof payCardInput>,
  meta: { source?: TransactionSource } = {},
) {
  const today = todayIso();
  if (input.date > today) throw new UserError("La fecha no puede ser futura", "date");
  return db.$transaction(async (tx) => {
    const card = await assertCreditCard(tx, userId, input.cardId);
    if (card.archived) throw new UserError("La tarjeta está archivada");
    const from = await assertOwnedAccount(tx, userId, input.fromAccountId);
    if (!(PAYMENT_SOURCE_TYPES as readonly string[]).includes(from.type)) {
      throw new UserError("Paga desde una cuenta de banco, billetera, efectivo o cajita", "fromAccountId");
    }
    if (from.archived) throw new UserError("La cuenta de origen está archivada", "fromAccountId");
    if (from.currency !== card.account.currency) {
      throw new UserError("La cuenta de origen debe estar en la moneda de la tarjeta (pesos)", "fromAccountId");
    }

    const statement = await statementToPay(tx, card, input.date);
    // La deuda a la fecha del pago: un pago con fecha pasada no paga compras posteriores.
    const debt = debtFromBalance(await accountBalanceAsOf(tx, card.accountId, input.date));
    const options = paymentOptions(statement?.state ?? null, debt);
    const amount = round2(input.amount ?? suggestedAmount(input.kind, options, statement));
    const check = checkPayment(input.kind, amount, debt, statement?.state.minimumRemaining ?? null);
    if (check.error) throw new UserError(check.error, "amount");

    const statementId = statement && statement.state.remaining > 0 ? statement.id : null;
    const created = await tx.transaction.create({
      data: {
        userId,
        type: "TRANSFER",
        date: toDbDate(input.date),
        amount,
        accountId: from.id,
        counterpartAccountId: card.accountId,
        cardId: card.id,
        note: input.note ?? `${CARD_PAYMENT_KIND_LABELS[input.kind]} · ${card.name}`,
        source: meta.source ?? "WEB",
        cardPayment: { create: { statementId, kind: input.kind } },
      },
    });
    return { id: created.id, amount, statementId, warning: check.warning };
  });
}

/** Deshace un pago: borra la transferencia (y con ella su `CardPayment`). */
export async function undoCardPayment(userId: string, transactionId: string) {
  const payment = await db.cardPayment.findFirst({ where: { transactionId, transaction: { userId } } });
  if (!payment) throw new UserError("El pago no existe");
  await db.transaction.delete({ where: { id: transactionId } });
}

/**
 * Mantiene el `CardPayment` de un movimiento creado o editado con `createTransaction`/`updateTransaction` (en la
 * práctica, transferencias desde Movimientos: el bot y los recurrentes solo crean ingresos y gastos): una
 * transferencia hacia una tarjeta de crédito cuenta como *Abono* al extracto que paga; si deja de serlo, pierde el
 * enlace. Se llama dentro de la misma transacción de BD que guarda el movimiento.
 */
export async function syncCardPayment(tx: Tx, userId: string, transactionId: string) {
  const t = await tx.transaction.findUniqueOrThrow({ where: { id: transactionId }, include: { cardPayment: true } });
  const card =
    t.type === "TRANSFER" && t.counterpartAccountId
      ? await tx.card.findFirst({ where: { userId, kind: "CREDIT", accountId: t.counterpartAccountId } })
      : null;
  if (!card) {
    if (t.cardPayment) {
      await tx.cardPayment.delete({ where: { id: t.cardPayment.id } });
      await tx.transaction.update({ where: { id: t.id }, data: { cardId: null } });
    }
    return;
  }
  const statement = await statementToPay(tx, card, fromDbDate(t.date), t.id);
  const statementId = statement && statement.state.remaining > 0 ? statement.id : null;
  await tx.transaction.update({
    where: { id: t.id },
    data: {
      cardId: card.id,
      cardPayment: { upsert: { create: { statementId, kind: "PARTIAL" }, update: { statementId } } },
    },
  });
}
