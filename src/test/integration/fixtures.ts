import { randomUUID } from "node:crypto";
import { afterAll, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { todayIso, toDbDate } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { getAccount, ledgerDeltas } from "@/modules/accounts/queries";

/**
 * Usuario temporal para un archivo de pruebas: se crea en `beforeAll` y se
 * borra (con todos sus datos, en cascada) en `afterAll`.
 */
export function setupTestUser() {
  const ctx = { userId: "", institutionId: "" };
  beforeAll(async () => {
    const tag = randomUUID().slice(0, 8);
    const user = await db.user.create({
      data: { username: `itest-${tag}`, displayName: "Prueba de integración", passwordHash: "x" },
    });
    const institution = await db.institution.create({ data: { userId: user.id, name: "Banco de prueba" } });
    ctx.userId = user.id;
    ctx.institutionId = institution.id;
  });
  afterAll(async () => {
    if (ctx.userId) await db.user.delete({ where: { id: ctx.userId } });
    await db.$disconnect();
  });
  return ctx;
}

/** Cuenta de ahorros con saldo inicial (fixture directo, sin pasar por la UI). */
export async function createBankAccount(
  userId: string,
  { name = "Ahorros", openingBalance = 0, currency = "COP" as "COP" | "USD", openingDate = "2026-01-01" } = {},
) {
  const account = await db.account.create({
    data: { userId, type: "BANK", name, currency, openingBalance, openingDate: toDbDate(openingDate) },
  });
  return account.id;
}

/** Saldo contable de una cuenta hoy (misma consulta que usa la app). */
export async function balanceOf(userId: string, accountId: string): Promise<number> {
  const account = await getAccount(userId, accountId);
  if (!account) throw new Error(`La cuenta ${accountId} no existe`);
  return round2(account.balance);
}

/** Movimiento neto del libro por cuenta (sin saldo inicial), para cuadres. */
export async function deltaOf(userId: string, accountId: string): Promise<number> {
  return round2((await ledgerDeltas(userId, todayIso())).get(accountId) ?? 0);
}
