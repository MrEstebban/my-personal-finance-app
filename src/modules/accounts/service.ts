import "server-only";
import type { z } from "zod";
import type { AccountType } from "@/generated/prisma/enums";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { toDbDate } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { BASIC_ACCOUNT_TYPES } from "@/modules/transactions/domain/ledger";
import { ledgerDeltas } from "./queries";
import type { accountInput, adjustBalanceInput, updateAccountInput } from "./schemas";

/** Verifica que la cuenta exista y sea del usuario. Úsalo antes de escribir movimientos. */
export async function assertOwnedAccount(
  client: Tx | typeof db,
  userId: string,
  accountId: string,
  allowedTypes?: AccountType[],
) {
  const account = await client.account.findFirst({ where: { id: accountId, userId } });
  if (!account) throw new UserError("La cuenta no existe");
  if (allowedTypes && !allowedTypes.includes(account.type)) {
    throw new UserError("Tipo de cuenta no válido para esta operación");
  }
  return account;
}

export async function assertOwnedInstitution(userId: string, institutionId: string | null) {
  if (!institutionId) return;
  const found = await db.institution.count({ where: { id: institutionId, userId } });
  if (!found) throw new UserError("La entidad no existe");
}

export async function createAccount(userId: string, input: z.output<typeof accountInput>) {
  await assertOwnedInstitution(userId, input.institutionId);
  const account = await db.account.create({
    data: { ...input, userId, openingDate: toDbDate(input.openingDate) },
  });
  // La primera cuenta (o la primera tras perder la predeterminada) queda como predeterminada.
  await repairDefaultAccount(userId);
  return { id: account.id };
}

/**
 * Garantiza que `User.defaultAccountId` apunte a una cuenta propia activa de tipo
 * banco, billetera o efectivo (no hay llave foránea: si se borra o archiva esa
 * cuenta, el valor quedaría colgando). Si no es válida, elige la más antigua o null.
 */
export async function repairDefaultAccount(userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { defaultAccountId: true } });
  const where = { userId, archived: false, type: { in: [...BASIC_ACCOUNT_TYPES] } };
  if (user.defaultAccountId) {
    const valid = await db.account.count({ where: { ...where, id: user.defaultAccountId } });
    if (valid) return;
  }
  const fallback = await db.account.findFirst({ where, orderBy: { createdAt: "asc" }, select: { id: true } });
  await db.user.update({ where: { id: userId }, data: { defaultAccountId: fallback?.id ?? null } });
}

export async function updateAccount(userId: string, input: z.output<typeof updateAccountInput>) {
  await assertOwnedAccount(db, userId, input.id);
  await assertOwnedInstitution(userId, input.institutionId);
  const { id, ...data } = input;
  await db.account.update({ where: { id }, data: { ...data, openingDate: toDbDate(data.openingDate) } });
}

export async function setAccountArchived(userId: string, accountId: string, archived: boolean) {
  await assertOwnedAccount(db, userId, accountId);
  await db.account.update({ where: { id: accountId }, data: { archived } });
  await repairDefaultAccount(userId);
}

/** Solo se puede borrar una cuenta sin movimientos; si tiene historia, se archiva. */
export async function deleteAccount(userId: string, accountId: string) {
  await assertOwnedAccount(db, userId, accountId);
  const used = await db.transaction.count({
    where: { OR: [{ accountId }, { counterpartAccountId: accountId }] },
  });
  if (used) throw new UserError("La cuenta tiene movimientos. Archívala en lugar de borrarla.");
  await db.account.delete({ where: { id: accountId } });
  await repairDefaultAccount(userId);
}

/**
 * Cuadra el saldo con el banco: crea un ADJUSTMENT por la diferencia entre el
 * saldo real que reporta el banco y el saldo contable a esa fecha.
 */
export async function adjustBalance(userId: string, input: z.output<typeof adjustBalanceInput>) {
  const account = await assertOwnedAccount(db, userId, input.accountId);
  const deltas = await ledgerDeltas(userId, input.date);
  const opening = account.openingDate <= toDbDate(input.date) ? Number(account.openingBalance) : 0;
  const current = round2(opening + (deltas.get(account.id) ?? 0));
  const diff = round2(input.realBalance - current);
  if (diff === 0) throw new UserError("El saldo ya coincide, no hay nada que ajustar");
  await db.transaction.create({
    data: {
      userId,
      accountId: account.id,
      type: "ADJUSTMENT",
      amount: diff,
      date: toDbDate(input.date),
      note: input.note ?? "Ajuste de saldo",
    },
  });
  return { diff };
}

export async function setDefaultAccount(userId: string, accountId: string) {
  const account = await assertOwnedAccount(db, userId, accountId, [...BASIC_ACCOUNT_TYPES]);
  if (account.archived) throw new UserError("No puedes usar una cuenta archivada por defecto");
  await db.user.update({ where: { id: userId }, data: { defaultAccountId: accountId } });
}
