import "server-only";
import type { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { formatDate, fromDbDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { clearInstallmentCharges } from "./installment-ledger";
import type { installmentPlanInput, settleInstallmentPlanInput, updateInstallmentPlanInput } from "./schemas";
import { recalculateStatementsFrom } from "./statements";

/**
 * Compras diferidas a cuotas (paso 18.13): diferir una compra con tarjeta de crédito, cambiar sus condiciones,
 * pagarla por anticipado o dejar de diferirla. Cada cambio causa los intereses pendientes y recalcula los extractos
 * automáticos desde la compra; los copiados del banco no cambian.
 */

async function assertOwnedPlan(tx: Tx, userId: string, planId: string) {
  const plan = await tx.cardInstallmentPlan.findFirst({
    where: { id: planId, card: { userId } },
    include: { card: true, transaction: { select: { date: true } } },
  });
  if (!plan) throw new UserError("La compra diferida no existe");
  return { ...plan, purchaseDate: fromDbDate(plan.transaction.date) };
}

export async function createInstallmentPlan(userId: string, input: z.output<typeof installmentPlanInput>) {
  return db.$transaction(async (tx) => {
    const purchase = await tx.transaction.findFirst({
      where: { id: input.transactionId, userId },
      include: { card: true, installmentPlan: { select: { id: true } } },
    });
    if (!purchase) throw new UserError("La compra no existe", "transactionId");
    const card = purchase.card;
    if (purchase.type !== "EXPENSE" || !card || card.kind !== "CREDIT" || card.accountId !== purchase.accountId) {
      throw new UserError("Solo se difieren compras hechas con una tarjeta de crédito", "transactionId");
    }
    if (card.archived) throw new UserError("La tarjeta está archivada");
    if (purchase.installmentPlan) throw new UserError("Esta compra ya está diferida a cuotas", "transactionId");
    const plan = await tx.cardInstallmentPlan.create({
      data: {
        cardId: card.id,
        transactionId: purchase.id,
        installments: input.installments,
        rateEa: input.rateEa,
        method: input.method,
      },
    });
    await recalculateStatementsFrom(tx, card, fromDbDate(purchase.date));
    return { id: plan.id };
  });
}

/** Nuevas cuotas, tasa o forma: los intereses ya causados se borran y se vuelven a causar con la tabla nueva. */
export async function updateInstallmentPlan(userId: string, input: z.output<typeof updateInstallmentPlanInput>) {
  await db.$transaction(async (tx) => {
    const plan = await assertOwnedPlan(tx, userId, input.id);
    await clearInstallmentCharges(tx, plan.id);
    await tx.cardInstallmentPlan.update({
      where: { id: plan.id },
      data: { installments: input.installments, rateEa: input.rateEa, method: input.method },
    });
    await recalculateStatementsFrom(tx, plan.card, plan.purchaseDate);
  });
}

/**
 * Pagué lo que faltaba (el pago se registra aparte, con *Pagar*): desde esa fecha no se facturan más cuotas ni se
 * causan intereses, y se borran los causados en cortes desde ese día. Con `date = null` vuelve a quedar vigente.
 */
export async function settleInstallmentPlan(userId: string, input: z.output<typeof settleInstallmentPlanInput>) {
  await db.$transaction(async (tx) => {
    const plan = await assertOwnedPlan(tx, userId, input.id);
    const date: IsoDate | null = input.date;
    if (date !== null) {
      if (date > todayIso()) throw new UserError("La fecha no puede ser futura", "date");
      if (date < plan.purchaseDate) {
        throw new UserError(`La compra es del ${formatDate(plan.purchaseDate)}: la fecha debe ser posterior`, "date");
      }
      await clearInstallmentCharges(tx, plan.id, date);
    }
    await tx.cardInstallmentPlan.update({
      where: { id: plan.id },
      data: { settledOn: date === null ? null : toDbDate(date) },
    });
    await recalculateStatementsFrom(tx, plan.card, plan.purchaseDate);
  });
}

/** Deja de diferir la compra: se borran sus intereses causados y vuelve a facturarse completa. */
export async function deleteInstallmentPlan(userId: string, planId: string) {
  await db.$transaction(async (tx) => {
    const plan = await assertOwnedPlan(tx, userId, planId);
    await clearInstallmentCharges(tx, plan.id);
    await tx.cardInstallmentPlan.delete({ where: { id: plan.id } });
    await recalculateStatementsFrom(tx, plan.card, plan.purchaseDate);
  });
}

/**
 * Mantiene la compra diferida al editar la compra en Movimientos (misma transacción de BD): si deja de ser una compra
 * con esa tarjeta, deja de estar diferida; si cambian el monto o la fecha, se recalculan los intereses y extractos.
 */
export async function syncInstallmentPurchase(
  tx: Tx,
  transactionId: string,
  before: { amount: { toString(): string }; date: Date },
) {
  const plan = await tx.cardInstallmentPlan.findUnique({
    where: { transactionId },
    include: { card: true, transaction: { select: { type: true, cardId: true, amount: true, date: true } } },
  });
  if (!plan) return;
  const t = plan.transaction;
  const beforeDate = fromDbDate(before.date);
  const afterDate = fromDbDate(t.date);
  const from = beforeDate < afterDate ? beforeDate : afterDate;
  if (t.type !== "EXPENSE" || t.cardId !== plan.cardId) {
    await clearInstallmentCharges(tx, plan.id);
    await tx.cardInstallmentPlan.delete({ where: { id: plan.id } });
    await recalculateStatementsFrom(tx, plan.card, from);
    return;
  }
  if (t.amount.toString() === before.amount.toString() && afterDate === beforeDate) return;
  await clearInstallmentCharges(tx, plan.id);
  await recalculateStatementsFrom(tx, plan.card, from);
}

/** Al borrar una compra diferida se borran también sus intereses causados (la compra diferida se borra en cascada). */
export async function deleteInstallmentFeesOf(tx: Tx, transactionId: string) {
  const plan = await tx.cardInstallmentPlan.findUnique({ where: { transactionId }, select: { id: true } });
  if (plan) await clearInstallmentCharges(tx, plan.id);
}
