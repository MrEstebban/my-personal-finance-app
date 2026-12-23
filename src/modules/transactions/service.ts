import "server-only";
import type { TransactionSource } from "@/generated/prisma/enums";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { fromDbDate, todayIso, toDbDate } from "@/lib/dates";
import { assertOwnedAccount } from "@/modules/accounts/service";
import { deleteInstallmentFeesOf, syncInstallmentPurchase } from "@/modules/cards/installments";
import { syncCardPayment } from "@/modules/cards/statements";
import { syncLoansAfterMovement } from "@/modules/loans/ledger";
import { LOAN_ACCOUNT_TYPES } from "./domain/ledger";
import type { TransactionData } from "./schemas";

/**
 * Casos de uso de movimientos manuales. Lo usan la web, el bot de Telegram y
 * los recurrentes, para que las reglas sean las mismas en todos los canales.
 */

type Validated = { counterpartAmount: number | null; cardId: string | null };

/**
 * Tarjeta del movimiento: la elegida (debe ser propia, activa y de esa cuenta) o, si la cuenta es la de una tarjeta
 * de crédito, esa tarjeta. Así una compra registrada directo sobre la cuenta de la tarjeta (bot, recurrentes) también
 * queda marcada.
 */
async function resolveCard(
  tx: Tx,
  userId: string,
  account: { id: string; type: string },
  cardId: string | null,
): Promise<string | null> {
  if (cardId) {
    const card = await tx.card.findFirst({ where: { id: cardId, userId } });
    if (!card) throw new UserError("La tarjeta no existe", "cardId");
    if (card.archived) throw new UserError("La tarjeta está archivada", "cardId");
    if (card.accountId !== account.id) throw new UserError("La tarjeta no corresponde a esa cuenta", "cardId");
    return card.id;
  }
  if (account.type !== "CREDIT_CARD") return null;
  const card = await tx.card.findFirst({ where: { userId, accountId: account.id, kind: "CREDIT" } });
  return card?.id ?? null;
}

/**
 * Valida y devuelve el monto que llega al destino (solo transferencias entre monedas distintas) y la tarjeta usada.
 * En una transferencia, la tarjeta es la de origen (avance); el pago a una tarjeta lo marca `syncCardPayment`.
 */
async function validate(tx: Tx, userId: string, input: TransactionData): Promise<Validated> {
  const account = await assertOwnedAccount(tx, userId, input.accountId);
  if (input.type === "TRANSFER") {
    const cardId = await resolveCard(tx, userId, account, null);
    if (input.counterpartAccountId === input.accountId) {
      throw new UserError("La cuenta origen y destino deben ser distintas");
    }
    const destination = await assertOwnedAccount(tx, userId, input.counterpartAccountId);
    // Sin este monto, el destino recibiría el mismo número en otra moneda (400.000 COP → US$ 400.000).
    if (destination.currency === account.currency) return { counterpartAmount: null, cardId };
    if (!input.counterpartAmount) {
      throw new UserError(`Escribe cuánto llega a la cuenta destino en ${destination.currency}`, "counterpartAmount");
    }
    return { counterpartAmount: input.counterpartAmount, cardId };
  }
  // En un préstamo, prestar y abonar son transferencias; sus intereses y su cierre los registra Préstamos (D-31).
  if ((LOAN_ACCOUNT_TYPES as readonly string[]).includes(account.type)) {
    throw new UserError(
      "Un préstamo no lleva ingresos ni gastos: usa una transferencia para prestar o abonar, o hazlo desde Préstamos",
      "accountId",
    );
  }
  const cardId = await resolveCard(tx, userId, account, input.cardId);
  if (input.categoryId) {
    const category = await tx.category.findFirst({
      where: { id: input.categoryId, userId },
    });
    if (!category) throw new UserError("La categoría no existe");
    if (category.kind !== input.type) {
      throw new UserError(input.type === "INCOME" ? "Elige una categoría de ingreso" : "Elige una categoría de gasto");
    }
  }
  return { counterpartAmount: null, cardId };
}

function toData(input: TransactionData, { counterpartAmount, cardId }: Validated) {
  return {
    cardId,
    type: input.type,
    date: toDbDate(input.date),
    amount: input.amount,
    accountId: input.accountId,
    note: input.note,
    categoryId: input.type === "TRANSFER" ? null : input.categoryId,
    counterpartAccountId: input.type === "TRANSFER" ? input.counterpartAccountId : null,
    counterpartAmount,
  };
}

export async function createTransaction(
  userId: string,
  input: TransactionData,
  meta: { source?: TransactionSource; recurringRuleId?: string } = {},
) {
  return db.$transaction(async (tx) => {
    const validated = await validate(tx, userId, input);
    const created = await tx.transaction.create({
      data: {
        ...toData(input, validated),
        userId,
        source: meta.source ?? "WEB",
        recurringRuleId: meta.recurringRuleId,
      },
    });
    // Una transferencia hacia una tarjeta de crédito es un abono a su extracto.
    await syncCardPayment(tx, userId, created.id);
    // Un movimiento en un préstamo cambia su capital: se recalculan sus intereses desde esa fecha.
    await syncLoansAfterMovement(tx, userId, [created.accountId, created.counterpartAccountId], input.date, todayIso());
    return { id: created.id };
  });
}

export async function updateTransaction(userId: string, id: string, input: TransactionData) {
  await db.$transaction(async (tx) => {
    const existing = await tx.transaction.findFirst({ where: { id, userId } });
    if (!existing) throw new UserError("El movimiento no existe");
    if (!["INCOME", "EXPENSE", "TRANSFER"].includes(existing.type)) {
      throw new UserError("Este movimiento se edita desde su sección (cajitas, CDTs, fondos o inversiones)");
    }
    const validated = await validate(tx, userId, input);
    const updated = await tx.transaction.update({
      where: { id },
      data: toData(input, validated),
    });
    await syncCardPayment(tx, userId, id);
    // Una compra diferida a cuotas sigue a la compra (monto, fecha o tarjeta).
    await syncInstallmentPurchase(tx, id, existing);
    const before = fromDbDate(existing.date);
    await syncLoansAfterMovement(
      tx,
      userId,
      [existing.accountId, existing.counterpartAccountId, updated.accountId, updated.counterpartAccountId],
      before < input.date ? before : input.date,
      todayIso(),
    );
  });
}

export async function deleteTransaction(userId: string, id: string) {
  const existing = await db.transaction.findFirst({
    where: { id, userId },
    select: {
      date: true,
      accountId: true,
      counterpartAccountId: true,
      trade: { select: { id: true } },
      installmentPlan: { select: { id: true } },
    },
  });
  if (!existing) throw new UserError("El movimiento no existe");
  // Una operación de inversión se borra desde Inversiones: allí se valida que ninguna venta
  // posterior quede vendiendo unidades que ya no se tienen.
  if (existing.trade)
    throw new UserError("Este movimiento es una operación de inversión. Elimínala desde Inversiones.");
  await db.$transaction(async (tx) => {
    if (existing.installmentPlan) await deleteInstallmentFeesOf(tx, id);
    await tx.transaction.delete({ where: { id } });
    // Borrar un abono, un desembolso o un interés de un préstamo recalcula sus intereses. Un interés borrado queda en 0
    // y no vuelve, salvo que un movimiento con fecha anterior lo recalcule (§12 del plan).
    await syncLoansAfterMovement(
      tx,
      userId,
      [existing.accountId, existing.counterpartAccountId],
      fromDbDate(existing.date),
      todayIso(),
    );
  });
}
