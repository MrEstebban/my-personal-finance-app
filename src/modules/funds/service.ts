import "server-only";
import type { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { fromDbDate, todayIso, toDbDate } from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import { assertOwnedAccount, assertOwnedInstitution } from "@/modules/accounts/service";
import { computeSnapshotYields, ledgerBalanceAt } from "./domain/fund-math";
import { loadFundMovements } from "./queries";
import type { fundInput, fundSnapshotInput, updateFundInput } from "./schemas";

export const SNAPSHOT_YIELD_NOTE = "Rendimiento según extracto";

async function assertOwnedFund(client: Tx | typeof db, userId: string, fundId: string) {
  const account = await assertOwnedAccount(client, userId, fundId, ["FUND"]);
  const details = await client.fundDetails.findUnique({ where: { accountId: fundId } });
  if (!details) throw new UserError("El fondo no existe");
  return account;
}

export async function createFund(userId: string, input: z.output<typeof fundInput>) {
  await assertOwnedInstitution(userId, input.institutionId);
  return db.$transaction(async (tx) => {
    const byTransfer = input.openingMode === "transfer";
    if (byTransfer) {
      const funding = await assertOwnedAccount(tx, userId, input.fundingAccountId!);
      if (funding.archived) throw new UserError("La cuenta de origen está archivada");
      if (funding.currency !== "COP") throw new UserError("La cuenta de origen debe estar en pesos (COP)");
    }
    const account = await tx.account.create({
      data: {
        userId,
        type: "FUND",
        name: input.name,
        institutionId: input.institutionId,
        currency: "COP",
        notes: input.notes,
        openingBalance: byTransfer ? 0 : input.openingBalance,
        openingDate: toDbDate(input.openingDate),
        fund: {
          create: { fundName: input.fundName, riskProfile: input.riskProfile, annualFeePct: input.annualFeePct },
        },
      },
    });
    if (byTransfer) {
      await tx.transaction.create({
        data: {
          userId,
          type: "TRANSFER",
          date: toDbDate(input.openingDate),
          amount: input.fundingAmount!,
          accountId: input.fundingAccountId!,
          counterpartAccountId: account.id,
          note: `Apertura de ${input.name}`,
          source: "SYSTEM",
        },
      });
    }
    return { id: account.id };
  });
}

export async function updateFund(userId: string, input: z.output<typeof updateFundInput>) {
  await assertOwnedFund(db, userId, input.id);
  await assertOwnedInstitution(userId, input.institutionId);
  await db.$transaction(async (tx) => {
    await tx.account.update({
      where: { id: input.id },
      data: { name: input.name, institutionId: input.institutionId, notes: input.notes },
    });
    await tx.fundDetails.update({
      where: { accountId: input.id },
      data: { fundName: input.fundName, riskProfile: input.riskProfile, annualFeePct: input.annualFeePct },
    });
  });
}

/**
 * Recalcula el YIELD de todos los snapshots del fondo (en orden de fecha) para
 * que el saldo contable coincida con cada extracto. Se llama después de
 * crear, editar o borrar un snapshot; también corrige desfases si el usuario
 * registró un aporte con fecha anterior a un extracto ya guardado.
 */
async function syncSnapshotYields(tx: Tx, userId: string, fundId: string) {
  const account = await tx.account.findUniqueOrThrow({ where: { id: fundId } });
  const snapshots = await tx.fundSnapshot.findMany({ where: { fundId }, orderBy: { date: "asc" } });
  const movements = await loadFundMovements(tx, userId, fundId);
  const yieldIds = new Set(snapshots.flatMap((s) => (s.yieldTransactionId ? [s.yieldTransactionId] : [])));
  const opening = { balance: toNumber(account.openingBalance), date: fromDbDate(account.openingDate) };
  const byId = new Map(movements.map((m) => [m.id, m]));

  const computed = computeSnapshotYields(
    snapshots.map((s) => {
      const date = fromDbDate(s.date);
      return {
        id: s.id,
        date,
        balance: toNumber(s.balance),
        baseBalance: ledgerBalanceAt(opening, movements, date, yieldIds),
        yieldTransactionId: s.yieldTransactionId,
      };
    }),
  );

  for (const s of computed) {
    const existing = s.yieldTransactionId ? byId.get(s.yieldTransactionId) : undefined;
    if (s.yieldAmount === 0) {
      // Sin diferencia no hay rendimiento: se borra el YIELD previo (el enlace queda en null).
      if (existing) await tx.transaction.delete({ where: { id: existing.id } });
      continue;
    }
    if (existing) {
      if (existing.amount !== s.yieldAmount || existing.date !== s.date) {
        await tx.transaction.update({
          where: { id: existing.id },
          data: { amount: s.yieldAmount, date: toDbDate(s.date) },
        });
      }
      continue;
    }
    const created = await tx.transaction.create({
      data: {
        userId,
        type: "YIELD",
        date: toDbDate(s.date),
        amount: s.yieldAmount,
        accountId: fundId,
        note: SNAPSHOT_YIELD_NOTE,
        source: "SYSTEM",
      },
    });
    await tx.fundSnapshot.update({ where: { id: s.id }, data: { yieldTransactionId: created.id } });
  }
}

/** Guarda (crea o actualiza) el extracto de una fecha y cuadra el libro. */
export async function saveFundSnapshot(userId: string, input: z.output<typeof fundSnapshotInput>) {
  return db.$transaction(async (tx) => {
    const account = await assertOwnedFund(tx, userId, input.fundId);
    if (input.date < fromDbDate(account.openingDate)) {
      throw new UserError("La fecha del extracto no puede ser anterior a la apertura del fondo");
    }
    if (input.date > todayIso()) throw new UserError("La fecha del extracto no puede ser futura");
    const lookupDate = input.originalDate ?? input.date;
    const existing = await tx.fundSnapshot.findUnique({
      where: { fundId_date: { fundId: input.fundId, date: toDbDate(lookupDate) } },
    });
    if (input.originalDate && input.originalDate !== input.date) {
      const clash = await tx.fundSnapshot.count({
        where: { fundId: input.fundId, date: toDbDate(input.date) },
      });
      if (clash) throw new UserError("Ya hay un extracto registrado en esa fecha");
    }
    const data = {
      date: toDbDate(input.date),
      balance: input.balance,
      rateEa: input.rateEa,
      accumulatedReturns: input.accumulatedReturns,
      totalContributions: input.totalContributions,
      totalWithdrawals: input.totalWithdrawals,
    };
    const snapshot = existing
      ? await tx.fundSnapshot.update({ where: { id: existing.id }, data })
      : await tx.fundSnapshot.create({ data: { ...data, fundId: input.fundId } });

    await syncSnapshotYields(tx, userId, input.fundId);
    const saved = await tx.fundSnapshot.findUniqueOrThrow({
      where: { id: snapshot.id },
      include: { yieldTransaction: { select: { amount: true } } },
    });
    return { id: saved.id, yieldAmount: round2(toNumber(saved.yieldTransaction?.amount)) };
  });
}

export async function deleteFundSnapshot(userId: string, snapshotId: string) {
  await db.$transaction(async (tx) => {
    const snapshot = await tx.fundSnapshot.findFirst({
      where: { id: snapshotId, fund: { account: { userId } } },
    });
    if (!snapshot) throw new UserError("El extracto no existe");
    if (snapshot.yieldTransactionId) await tx.transaction.delete({ where: { id: snapshot.yieldTransactionId } });
    await tx.fundSnapshot.delete({ where: { id: snapshot.id } });
    await syncSnapshotYields(tx, userId, snapshot.fundId);
  });
}

/**
 * Vuelve a cuadrar el libro con todos los extractos. Se ofrece en la UI cuando se
 * detecta un descuadre (p. ej. un aporte registrado después con fecha anterior).
 */
export async function resyncFund(userId: string, fundId: string) {
  await db.$transaction(async (tx) => {
    await assertOwnedFund(tx, userId, fundId);
    await syncSnapshotYields(tx, userId, fundId);
  });
}

export async function setFundArchived(userId: string, fundId: string, archived: boolean) {
  await assertOwnedFund(db, userId, fundId);
  await db.account.update({ where: { id: fundId }, data: { archived } });
}

/**
 * Solo se borra un fondo sin aportes ni retiros; si tiene historia, se archiva.
 * Los extractos y sus rendimientos se borran con él.
 */
export async function deleteFund(userId: string, fundId: string) {
  await db.$transaction(async (tx) => {
    await assertOwnedFund(tx, userId, fundId);
    const snapshotYieldIds = (
      await tx.fundSnapshot.findMany({ where: { fundId }, select: { yieldTransactionId: true } })
    ).flatMap((s) => (s.yieldTransactionId ? [s.yieldTransactionId] : []));
    const otherMovements = await tx.transaction.count({
      where: {
        OR: [{ accountId: fundId }, { counterpartAccountId: fundId }],
        id: { notIn: snapshotYieldIds },
      },
    });
    if (otherMovements) throw new UserError("El fondo tiene aportes o retiros. Archívalo en lugar de borrarlo.");
    // La cuenta arrastra en cascada detalle, extractos y sus rendimientos.
    await tx.account.delete({ where: { id: fundId } });
  });
}
