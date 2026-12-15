import "server-only";
import type { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { fromDbDate, todayIso, toDbDate } from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import { assertOwnedAccount } from "@/modules/accounts/service";
import { accountDelta, counterpartDelta } from "@/modules/transactions/domain/ledger";
import { defaultCdtName, maturityDate } from "./domain/cdt";
import type { createCdtInput, liquidateCdtInput, renewCdtInput, updateCdtInput } from "./schemas";

type CdtFields = z.output<typeof createCdtInput>;

async function assertOwnedCdt(client: Tx | typeof db, userId: string, cdtId: string) {
  const account = await client.account.findFirst({ where: { id: cdtId, userId, type: "CDT" }, include: { cdt: true } });
  if (!account?.cdt) throw new UserError("El CDT no existe");
  return { ...account, cdt: account.cdt };
}

async function institutionName(client: Tx, userId: string, institutionId: string) {
  const institution = await client.institution.findFirst({ where: { id: institutionId, userId } });
  if (!institution) throw new UserError("La entidad no existe");
  return institution.name;
}

/** Cuenta propia, activa y en pesos desde/hacia la que se mueve dinero del CDT. */
async function assertMoneyAccount(client: Tx, userId: string, accountId: string, label: string) {
  const account = await assertOwnedAccount(client, userId, accountId);
  if (account.archived) throw new UserError(`La cuenta ${label} está archivada`);
  if (account.currency !== "COP") throw new UserError(`La cuenta ${label} debe estar en pesos (COP)`);
  return account;
}

function detailsData(input: Omit<CdtFields, "fundingAccountId">) {
  return {
    principal: input.principal,
    startDate: toDbDate(input.startDate),
    termDays: input.termDays,
    maturityDate: toDbDate(maturityDate(input.startDate, input.termDays)),
    rateEa: input.rateEa,
    interestPayment: input.interestPayment,
    withholdingPct: input.withholdingPct,
    certificateNumber: input.certificateNumber,
    autoRenew: input.autoRenew,
  };
}

/** Crea Account(CDT) + CdtDetails y, si hay cuenta de origen, la TRANSFER de apertura. */
async function createCdtInTx(tx: Tx, userId: string, input: CdtFields) {
  const entity = await institutionName(tx, userId, input.institutionId);
  if (input.fundingAccountId) await assertMoneyAccount(tx, userId, input.fundingAccountId, "de origen");
  const name = input.name ?? defaultCdtName(entity, input.termDays);

  const account = await tx.account.create({
    data: {
      userId,
      type: "CDT",
      name,
      institutionId: input.institutionId,
      openingBalance: input.fundingAccountId ? 0 : input.principal,
      openingDate: toDbDate(input.startDate),
      notes: input.notes,
      cdt: { create: detailsData(input) },
    },
  });

  if (input.fundingAccountId) {
    await tx.transaction.create({
      data: {
        userId,
        type: "TRANSFER",
        date: toDbDate(input.startDate),
        amount: input.principal,
        accountId: input.fundingAccountId,
        counterpartAccountId: account.id,
        note: `Apertura de ${name}`,
        source: "SYSTEM",
      },
    });
  }
  return { id: account.id };
}

export async function createCdt(userId: string, input: CdtFields) {
  return db.$transaction((tx) => createCdtInTx(tx, userId, input));
}

/** Edita un CDT activo; recalcula el vencimiento y ajusta el fondeo al nuevo principal. */
export async function updateCdt(userId: string, input: z.output<typeof updateCdtInput>) {
  await db.$transaction(async (tx) => {
    const current = await assertOwnedCdt(tx, userId, input.id);
    if (current.cdt.status !== "ACTIVE")
      throw new UserError("Solo se pueden editar CDTs activos. Revierte la liquidación primero.");
    const entity = await institutionName(tx, userId, input.institutionId);

    const funding = await tx.transaction.findFirst({
      where: { userId, type: "TRANSFER", counterpartAccountId: input.id },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    });
    const fundedByOpening = toNumber(current.openingBalance) > 0 || !funding;

    await tx.account.update({
      where: { id: input.id },
      data: {
        name: input.name ?? defaultCdtName(entity, input.termDays),
        institutionId: input.institutionId,
        notes: input.notes,
        openingDate: toDbDate(input.startDate),
        ...(fundedByOpening ? { openingBalance: input.principal } : {}),
      },
    });
    if (!fundedByOpening && funding) {
      await tx.transaction.update({
        where: { id: funding.id },
        data: { amount: input.principal, date: toDbDate(input.startDate) },
      });
    }
    await tx.cdtDetails.update({ where: { accountId: input.id }, data: detailsData(input) });
  });
}

/**
 * Liquidación manual del CDT (una sola transacción de BD):
 *  1. YIELD +intereses brutos y TAX por la retención, sobre el CDT.
 *  2. TRANSFER de todo el saldo resultante del CDT a la cuenta destino.
 *  3. CDT en estado LIQUIDATED y cuenta archivada.
 */
export async function liquidateCdt(userId: string, input: z.output<typeof liquidateCdtInput>) {
  return db.$transaction(async (tx) => {
    const cdt = await assertOwnedCdt(tx, userId, input.cdtId);
    if (cdt.cdt.status !== "ACTIVE") throw new UserError("Este CDT ya fue liquidado");
    if (input.destinationAccountId === cdt.id) throw new UserError("Elige una cuenta destino distinta al CDT");
    await assertMoneyAccount(tx, userId, input.destinationAccountId, "destino");
    if (input.date < fromDbDate(cdt.cdt.startDate)) {
      throw new UserError("La fecha de liquidación no puede ser anterior a la apertura del CDT");
    }
    if (input.date > todayIso()) throw new UserError("La fecha de liquidación no puede ser futura");
    const date = toDbDate(input.date);
    const base = { userId, accountId: cdt.id, date, source: "SYSTEM" as const };

    if (input.grossInterest > 0) {
      await tx.transaction.create({
        data: { ...base, type: "YIELD", amount: input.grossInterest, note: `Intereses de ${cdt.name}` },
      });
    }
    if (input.withholding > 0) {
      await tx.transaction.create({
        data: { ...base, type: "TAX", amount: input.withholding, note: `Retención en la fuente de ${cdt.name}` },
      });
    }

    // Saldo del CDT a la fecha de liquidación (ya con intereses y retención).
    const movements = await tx.transaction.findMany({
      where: { userId, date: { lte: date }, OR: [{ accountId: cdt.id }, { counterpartAccountId: cdt.id }] },
      select: { type: true, amount: true, accountId: true, counterpartAmount: true },
    });
    const opening = cdt.openingDate <= date ? toNumber(cdt.openingBalance) : 0;
    const balance = round2(
      movements.reduce(
        (sum, t) =>
          sum +
          (t.accountId === cdt.id
            ? accountDelta(t.type, toNumber(t.amount))
            : counterpartDelta(
                toNumber(t.amount),
                t.counterpartAmount === null ? null : toNumber(t.counterpartAmount),
              )),
        opening,
      ),
    );
    if (balance <= 0) throw new UserError("El CDT no tiene saldo para liquidar a esa fecha");

    await tx.transaction.create({
      data: {
        ...base,
        type: "TRANSFER",
        amount: balance,
        counterpartAccountId: input.destinationAccountId,
        note: `Liquidación de ${cdt.name}`,
      },
    });
    await tx.cdtDetails.update({ where: { accountId: cdt.id }, data: { status: "LIQUIDATED", liquidatedAt: date } });
    await tx.account.update({ where: { id: cdt.id }, data: { archived: true } });

    return { amount: balance, destinationAccountId: input.destinationAccountId, date: input.date };
  });
}

/** Deshace la liquidación: borra los movimientos SYSTEM de esa fecha y reactiva el CDT. */
export async function revertCdtLiquidation(userId: string, cdtId: string) {
  await db.$transaction(async (tx) => {
    const cdt = await assertOwnedCdt(tx, userId, cdtId);
    if (cdt.cdt.status !== "LIQUIDATED" || !cdt.cdt.liquidatedAt) throw new UserError("Este CDT no está liquidado");
    if (cdt.cdt.renewedToId) {
      const renewed = await tx.account.findFirst({
        where: { id: cdt.cdt.renewedToId, userId },
        select: { name: true },
      });
      if (renewed) {
        throw new UserError(
          `Este CDT se renovó en "${renewed.name}". Elimina primero ese CDT para revertir la liquidación.`,
        );
      }
    }
    await tx.transaction.deleteMany({
      where: {
        userId,
        accountId: cdt.id,
        source: "SYSTEM",
        date: cdt.cdt.liquidatedAt,
        type: { in: ["YIELD", "TAX", "TRANSFER"] },
      },
    });
    await tx.cdtDetails.update({
      where: { accountId: cdt.id },
      data: { status: "ACTIVE", liquidatedAt: null, renewedToId: null },
    });
    await tx.account.update({ where: { id: cdt.id }, data: { archived: false } });
  });
}

/** Renueva un CDT liquidado: crea uno nuevo fondeado desde la cuenta destino y los enlaza. */
export async function renewCdt(userId: string, input: z.output<typeof renewCdtInput>) {
  return db.$transaction(async (tx) => {
    const previous = await assertOwnedCdt(tx, userId, input.previousCdtId);
    if (previous.cdt.status !== "LIQUIDATED") throw new UserError("Primero liquida el CDT para renovarlo");
    if (previous.cdt.renewedToId) {
      const exists = await tx.account.count({ where: { id: previous.cdt.renewedToId, userId } });
      if (exists) throw new UserError("Este CDT ya fue renovado");
    }
    const { previousCdtId, ...fields } = input;
    const created = await createCdtInTx(tx, userId, fields);
    await tx.cdtDetails.update({ where: { accountId: previousCdtId }, data: { renewedToId: created.id } });
    return created;
  });
}

/** Elimina un CDT activo (y en cascada sus movimientos, incluida la transferencia de apertura). */
export async function deleteCdt(userId: string, cdtId: string) {
  await db.$transaction(async (tx) => {
    const cdt = await assertOwnedCdt(tx, userId, cdtId);
    if (cdt.cdt.status !== "ACTIVE") throw new UserError("Revierte la liquidación antes de eliminar el CDT");
    await tx.cdtDetails.updateMany({ where: { renewedToId: cdtId, account: { userId } }, data: { renewedToId: null } });
    await tx.account.delete({ where: { id: cdtId } });
  });
}
