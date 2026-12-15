import "server-only";
import type { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { toDbDate } from "@/lib/dates";
import { assertOwnedAccount, assertOwnedInstitution } from "@/modules/accounts/service";
import type { addPocketRateInput, createPocketInput, registerPocketYieldInput, updatePocketInput } from "./schemas";

/** Verifica que la cajita exista, sea del usuario y sea de tipo POCKET. */
async function assertOwnedPocket(client: Tx | typeof db, userId: string, pocketId: string) {
  const pocket = await client.account.findFirst({ where: { id: pocketId, userId, type: "POCKET" } });
  if (!pocket) throw new UserError("La cajita no existe");
  return pocket;
}

async function assertParentAccount(client: Tx | typeof db, userId: string, parentId: string | null, selfId?: string) {
  if (!parentId) return;
  if (parentId === selfId) throw new UserError("La cajita no puede vivir dentro de sí misma");
  await assertOwnedAccount(client, userId, parentId, ["BANK", "WALLET"]);
}

export async function createPocket(userId: string, input: z.output<typeof createPocketInput>) {
  await assertOwnedInstitution(userId, input.institutionId);
  return db.$transaction(async (tx) => {
    await assertParentAccount(tx, userId, input.parentAccountId);
    const viaTransfer = input.openingMode === "transfer";
    if (viaTransfer) {
      const funding = await assertOwnedAccount(tx, userId, input.fundingAccountId!);
      if (funding.archived) throw new UserError("La cuenta de origen está archivada");
      if (funding.currency !== "COP") throw new UserError("La cuenta de origen debe estar en pesos (COP)");
    }

    const account = await tx.account.create({
      data: {
        userId,
        type: "POCKET",
        name: input.name,
        institutionId: input.institutionId,
        parentAccountId: input.parentAccountId,
        openingBalance: viaTransfer ? 0 : input.openingBalance,
        openingDate: toDbDate(input.openingDate),
        notes: input.notes,
        pocket: {
          create: {
            goalAmount: input.goalAmount,
            goalDate: input.goalDate ? toDbDate(input.goalDate) : null,
            rates: { create: { effectiveFrom: toDbDate(input.rateFrom), rateEa: input.rateEa } },
          },
        },
      },
    });

    if (viaTransfer) {
      await tx.transaction.create({
        data: {
          userId,
          type: "TRANSFER",
          date: toDbDate(input.openingDate),
          amount: input.fundingAmount!,
          accountId: input.fundingAccountId!,
          counterpartAccountId: account.id,
          note: `Apertura de la cajita ${input.name}`,
          source: "SYSTEM",
        },
      });
    }
    return { id: account.id };
  });
}

export async function updatePocket(userId: string, input: z.output<typeof updatePocketInput>) {
  await assertOwnedInstitution(userId, input.institutionId);
  await db.$transaction(async (tx) => {
    await assertOwnedPocket(tx, userId, input.id);
    await assertParentAccount(tx, userId, input.parentAccountId, input.id);
    await tx.account.update({
      where: { id: input.id },
      data: {
        name: input.name,
        institutionId: input.institutionId,
        parentAccountId: input.parentAccountId,
        openingBalance: input.openingBalance,
        openingDate: toDbDate(input.openingDate),
        notes: input.notes,
      },
    });
    await tx.pocketDetails.upsert({
      where: { accountId: input.id },
      create: {
        accountId: input.id,
        goalAmount: input.goalAmount,
        goalDate: input.goalDate ? toDbDate(input.goalDate) : null,
      },
      update: { goalAmount: input.goalAmount, goalDate: input.goalDate ? toDbDate(input.goalDate) : null },
    });
  });
}

/** Agrega una tasa al historial. Si ya hay una tasa ese mismo día, la reemplaza. */
export async function addPocketRate(userId: string, input: z.output<typeof addPocketRateInput>) {
  await db.$transaction(async (tx) => {
    await assertOwnedPocket(tx, userId, input.pocketId);
    await tx.pocketDetails.upsert({
      where: { accountId: input.pocketId },
      create: { accountId: input.pocketId },
      update: {},
    });
    const effectiveFrom = toDbDate(input.effectiveFrom);
    await tx.pocketRate.upsert({
      where: { pocketId_effectiveFrom: { pocketId: input.pocketId, effectiveFrom } },
      create: { pocketId: input.pocketId, effectiveFrom, rateEa: input.rateEa },
      update: { rateEa: input.rateEa },
    });
  });
}

export async function deletePocketRate(userId: string, rateId: string) {
  await db.$transaction(async (tx) => {
    const rate = await tx.pocketRate.findFirst({ where: { id: rateId, pocket: { account: { userId } } } });
    if (!rate) throw new UserError("La tasa no existe");
    const count = await tx.pocketRate.count({ where: { pocketId: rate.pocketId } });
    if (count <= 1) throw new UserError("La cajita debe tener al menos una tasa");
    await tx.pocketRate.delete({ where: { id: rateId } });
  });
}

/**
 * Registra el rendimiento real que pagó la entidad (YIELD con signo).
 * Desde esta fecha arranca la siguiente estimación. Origen WEB: lo escribe el
 * usuario (SYSTEM queda para lo que la app crea sola).
 */
export async function registerPocketYield(userId: string, input: z.output<typeof registerPocketYieldInput>) {
  const pocket = await assertOwnedPocket(db, userId, input.pocketId);
  const created = await db.transaction.create({
    data: {
      userId,
      type: "YIELD",
      date: toDbDate(input.date),
      amount: input.amount,
      accountId: pocket.id,
      note: input.note ?? "Rendimientos de la cajita",
      source: "WEB",
    },
  });
  return { id: created.id };
}

export async function setPocketArchived(userId: string, pocketId: string, archived: boolean) {
  await assertOwnedPocket(db, userId, pocketId);
  await db.account.update({ where: { id: pocketId }, data: { archived } });
}

/** Solo se borra una cajita sin movimientos; si tiene historia, se archiva. */
export async function deletePocket(userId: string, pocketId: string) {
  await assertOwnedPocket(db, userId, pocketId);
  const used = await db.transaction.count({
    where: { OR: [{ accountId: pocketId }, { counterpartAccountId: pocketId }] },
  });
  if (used) throw new UserError("La cajita tiene movimientos. Archívala en lugar de borrarla.");
  await db.account.delete({ where: { id: pocketId } });
}
