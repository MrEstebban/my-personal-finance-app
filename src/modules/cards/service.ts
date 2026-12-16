import "server-only";
import type { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { formatDate, fromDbDate, todayIso, toDbDate } from "@/lib/dates";
import { adjustBalance, assertOwnedAccount, assertOwnedInstitution } from "@/modules/accounts/service";
import { normalizeText } from "@/lib/text";
import {
  CARD_CHARGE_LABELS,
  cycleColumns,
  type adjustCardDebtInput,
  type cardChargeInput,
  type cardCycleInput,
  type createCardInput,
  type updateCardInput,
} from "./schemas";

/**
 * Casos de uso de tarjetas (D-27, D-28, D-30). Crédito: una cuenta `CREDIT_CARD` (la deuda, saldo negativo) con su
 * ficha `Card` y su ciclo; débito: una ficha ligada a una cuenta de banco o billetera. Los extractos y pagos están en
 * `statements.ts` (paso 18.4).
 */

/** Cuentas que puede debitar una tarjeta de débito. */
const DEBIT_ACCOUNT_TYPES = ["BANK", "WALLET"] as const;

export async function assertOwnedCard(client: Tx | typeof db, userId: string, cardId: string) {
  const card = await client.card.findFirst({ where: { id: cardId, userId }, include: { account: true } });
  if (!card) throw new UserError("La tarjeta no existe");
  return card;
}

export async function assertCreditCard(client: Tx | typeof db, userId: string, cardId: string) {
  const card = await assertOwnedCard(client, userId, cardId);
  if (card.kind !== "CREDIT") throw new UserError("Esta operación es solo para tarjetas de crédito");
  return card;
}

/** Nombre único entre las tarjetas activas (así `@nombre` en Telegram no es ambiguo). */
async function assertUniqueName(client: Tx | typeof db, userId: string, name: string, exceptId?: string) {
  const cards = await client.card.findMany({
    where: { userId, archived: false, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { name: true },
  });
  if (cards.some((c) => normalizeText(c.name) === normalizeText(name))) {
    throw new UserError("Ya tienes una tarjeta con ese nombre", "name");
  }
}

async function assertDebitAccount(client: Tx | typeof db, userId: string, accountId: string) {
  const account = await assertOwnedAccount(client, userId, accountId);
  if (!(DEBIT_ACCOUNT_TYPES as readonly string[]).includes(account.type)) {
    throw new UserError("Una tarjeta de débito debe estar ligada a una cuenta de banco o billetera", "accountId");
  }
  if (account.archived) throw new UserError("La cuenta está archivada", "accountId");
  return account;
}

export async function createCard(userId: string, input: z.output<typeof createCardInput>) {
  await assertOwnedInstitution(userId, input.institutionId);
  return db.$transaction(async (tx) => {
    await assertUniqueName(tx, userId, input.name);
    const common = {
      userId,
      name: input.name,
      network: input.network,
      last4: input.last4,
      institutionId: input.institutionId,
    };
    if (input.kind === "DEBIT") {
      await assertDebitAccount(tx, userId, input.accountId);
      const card = await tx.card.create({ data: { ...common, kind: "DEBIT", accountId: input.accountId } });
      return { id: card.id };
    }
    // Crédito: la deuda inicial es el saldo inicial (negativo) de su cuenta.
    const account = await tx.account.create({
      data: {
        userId,
        type: "CREDIT_CARD",
        name: input.name,
        institutionId: input.institutionId,
        currency: "COP",
        openingBalance: -input.currentDebt,
        openingDate: toDbDate(input.startDate),
      },
    });
    const card = await tx.card.create({
      data: {
        ...common,
        kind: "CREDIT",
        accountId: account.id,
        creditLimit: input.creditLimit,
        cycles: { create: { effectiveFrom: toDbDate(input.startDate), ...cycleColumns(input) } },
      },
    });
    return { id: card.id };
  });
}

export async function updateCard(userId: string, input: z.output<typeof updateCardInput>) {
  await assertOwnedInstitution(userId, input.institutionId);
  await db.$transaction(async (tx) => {
    const card = await assertOwnedCard(tx, userId, input.id);
    await assertUniqueName(tx, userId, input.name, card.id);
    const common = { name: input.name, network: input.network, last4: input.last4, institutionId: input.institutionId };
    if (card.kind === "CREDIT") {
      await tx.card.update({ where: { id: card.id }, data: { ...common, creditLimit: input.creditLimit } });
      // La cuenta de la tarjeta lleva el mismo nombre y entidad.
      await tx.account.update({
        where: { id: card.accountId },
        data: { name: input.name, institutionId: input.institutionId },
      });
      return;
    }
    if (input.accountId && input.accountId !== card.accountId) await assertDebitAccount(tx, userId, input.accountId);
    await tx.card.update({
      where: { id: card.id },
      data: { ...common, ...(input.accountId ? { accountId: input.accountId } : {}) },
    });
  });
}

/** Archivar una tarjeta de crédito archiva también su cuenta (deja de aparecer en los selectores). */
export async function setCardArchived(userId: string, cardId: string, archived: boolean) {
  await db.$transaction(async (tx) => {
    const card = await assertOwnedCard(tx, userId, cardId);
    if (!archived) await assertUniqueName(tx, userId, card.name, card.id);
    await tx.card.update({ where: { id: card.id }, data: { archived } });
    if (card.kind === "CREDIT") await tx.account.update({ where: { id: card.accountId }, data: { archived } });
  });
}

/**
 * Solo se borra una tarjeta sin movimientos (si tiene historia, se archiva). La de crédito se borra con su cuenta;
 * la de débito deja intacta la cuenta del banco.
 */
export async function deleteCard(userId: string, cardId: string) {
  await db.$transaction(async (tx) => {
    const card = await assertOwnedCard(tx, userId, cardId);
    const used =
      card.kind === "CREDIT"
        ? await tx.transaction.count({
            where: { OR: [{ accountId: card.accountId }, { counterpartAccountId: card.accountId }] },
          })
        : await tx.transaction.count({ where: { cardId: card.id } });
    if (used) throw new UserError("La tarjeta tiene movimientos. Archívala en lugar de borrarla.");
    if (card.kind === "CREDIT") await tx.account.delete({ where: { id: card.accountId } });
    else await tx.card.delete({ where: { id: card.id } });
  });
}

// ───────────── Ciclo de facturación (D-28) ─────────────

/**
 * Agrega una regla al historial del ciclo ("aplica desde"); con la misma fecha reemplaza la existente. No puede
 * aplicar en o antes de un extracto ya cerrado ni antes del inicio de la tarjeta: los extractos cerrados no cambian.
 */
export async function setCardCycle(userId: string, input: z.output<typeof cardCycleInput>) {
  await db.$transaction(async (tx) => {
    const card = await assertCreditCard(tx, userId, input.cardId);
    const first = await tx.cardCycle.findFirst({ where: { cardId: card.id }, orderBy: { effectiveFrom: "asc" } });
    if (first && input.effectiveFrom < fromDbDate(first.effectiveFrom)) {
      throw new UserError(
        `La tarjeta se registra desde el ${formatDate(fromDbDate(first.effectiveFrom))}: la nueva fecha debe aplicar desde ese día o después`,
        "effectiveFrom",
      );
    }
    const lastStatement = await tx.cardStatement.findFirst({
      where: { cardId: card.id },
      orderBy: { closingDate: "desc" },
    });
    if (lastStatement && input.effectiveFrom <= fromDbDate(lastStatement.closingDate)) {
      throw new UserError(
        `Ya hay un extracto cerrado el ${formatDate(fromDbDate(lastStatement.closingDate))}: la nueva fecha debe aplicar después`,
        "effectiveFrom",
      );
    }
    const effectiveFrom = toDbDate(input.effectiveFrom);
    const columns = cycleColumns(input);
    await tx.cardCycle.upsert({
      where: { cardId_effectiveFrom: { cardId: card.id, effectiveFrom } },
      create: { cardId: card.id, effectiveFrom, ...columns },
      update: columns,
    });
  });
}

/** Borra una regla del historial (p. ej. un cambio registrado por error). Nunca la única ni una que ya cerró extractos. */
export async function deleteCardCycle(userId: string, cardId: string, cycleId: string) {
  await db.$transaction(async (tx) => {
    const card = await assertCreditCard(tx, userId, cardId);
    const cycles = await tx.cardCycle.findMany({ where: { cardId: card.id }, orderBy: { effectiveFrom: "asc" } });
    const cycle = cycles.find((c) => c.id === cycleId);
    if (!cycle) throw new UserError("Esa fecha de corte no existe");
    if (cycles.length === 1) throw new UserError("La tarjeta necesita al menos una fecha de corte");
    if (cycle.id === cycles[0].id)
      throw new UserError("No puedes borrar la primera fecha de corte; cámbiala con una nueva");
    const closed = await tx.cardStatement.count({
      where: { cardId: card.id, closingDate: { gte: cycle.effectiveFrom } },
    });
    if (closed) throw new UserError("Ya hay extractos cerrados con esa fecha de corte: no se puede borrar");
    await tx.cardCycle.delete({ where: { id: cycle.id } });
  });
}

// ───────────── Cargos del banco y devoluciones (D-30) ─────────────

/** Intereses, cuota de manejo y otros cargos (`FEE`, gasto financiero) o una devolución (`INCOME` en "Reembolsos"). */
export async function recordCardCharge(userId: string, input: z.output<typeof cardChargeInput>) {
  if (input.date > todayIso()) throw new UserError("La fecha no puede ser futura", "date");
  return db.$transaction(async (tx) => {
    const card = await assertCreditCard(tx, userId, input.cardId);
    if (card.archived) throw new UserError("La tarjeta está archivada");
    const refund = input.kind === "REFUND";
    let categoryId: string | null = null;
    if (refund) {
      const categories = await tx.category.findMany({ where: { userId, kind: "INCOME", archived: false } });
      categoryId = categories.find((c) => normalizeText(c.name) === "reembolsos")?.id ?? null;
    }
    const created = await tx.transaction.create({
      data: {
        userId,
        type: refund ? "INCOME" : "FEE",
        date: toDbDate(input.date),
        amount: input.amount,
        accountId: card.accountId,
        cardId: card.id,
        categoryId,
        note: input.note ?? `${CARD_CHARGE_LABELS[input.kind]} · ${card.name}`,
      },
    });
    return { id: created.id };
  });
}

/**
 * Cuadra la deuda con la que reporta el banco: un `ADJUSTMENT` en la cuenta de la tarjeta por la diferencia (la
 * deuda es el saldo negativo). Para intereses o cuotas conocidos es mejor "Cargo del banco": quedan como gasto.
 */
export async function adjustCardDebt(userId: string, input: z.output<typeof adjustCardDebtInput>) {
  const card = await assertCreditCard(db, userId, input.cardId);
  const { diff } = await adjustBalance(userId, {
    accountId: card.accountId,
    realBalance: -input.debt,
    date: input.date,
    note: input.note ?? `Ajuste de deuda · ${card.name}`,
  });
  // diff > 0: la deuda bajó; diff < 0: subió.
  return { debtChange: -diff };
}

/** Preferencia de recordatorios de pago (null = no enviar ningún recordatorio de tarjetas). */
export async function setCardReminderDays(userId: string, days: number | null) {
  await db.user.update({ where: { id: userId }, data: { cardReminderDays: days } });
}
