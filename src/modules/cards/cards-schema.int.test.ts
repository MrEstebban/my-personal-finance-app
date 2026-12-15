import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { toDbDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";

/**
 * Modelo de datos de tarjetas (paso 18.1) contra la BD: restricciones únicas,
 * qué pasa al borrar y que la deuda de una tarjeta de crédito sale del mismo
 * libro contable (saldo negativo). Los servicios llegan en 18.3–18.4; aquí se
 * escribe directo con Prisma para probar el esquema.
 */
const ctx = setupTestUser();

async function creditCard(name = "Visa Oro", debt = 500_000) {
  const account = await db.account.create({
    data: {
      userId: ctx.userId,
      type: "CREDIT_CARD",
      name,
      openingBalance: -debt,
      openingDate: toDbDate("2026-11-01"),
    },
  });
  const card = await db.card.create({
    data: {
      userId: ctx.userId,
      kind: "CREDIT",
      name,
      network: "VISA",
      last4: "4321",
      institutionId: ctx.institutionId,
      accountId: account.id,
      creditLimit: 5_000_000,
      cycles: { create: { effectiveFrom: toDbDate("2026-11-01"), closingDay: 15, dueDaysAfterClosing: 15 } },
    },
  });
  return { account, card };
}

describe("Tarjetas: esquema de datos", () => {
  it("la tarjeta de crédito es una cuenta de deuda: compras la suben y los pagos la bajan", async () => {
    const bankId = await createBankAccount(ctx.userId, { openingBalance: 3_000_000 });
    const { account, card } = await creditCard();
    expect(await balanceOf(ctx.userId, account.id)).toBe(-500_000);

    await db.transaction.create({
      data: {
        userId: ctx.userId,
        type: "EXPENSE",
        date: toDbDate("2026-11-20"),
        amount: 120_000,
        accountId: account.id,
        cardId: card.id,
        note: "Mercado",
      },
    });
    const statement = await db.cardStatement.create({
      data: {
        cardId: card.id,
        periodStart: toDbDate("2026-11-16"),
        closingDate: toDbDate("2026-12-15"),
        dueDate: toDbDate("2026-12-30"),
        statementBalance: 620_000,
        minimumPayment: 62_000,
      },
    });
    const payment = await db.transaction.create({
      data: {
        userId: ctx.userId,
        type: "TRANSFER",
        date: toDbDate("2026-12-10"),
        amount: 200_000,
        accountId: bankId,
        counterpartAccountId: account.id,
        cardPayment: { create: { statementId: statement.id, kind: "PARTIAL" } },
      },
      include: { cardPayment: true },
    });

    expect(payment.cardPayment).toMatchObject({ kind: "PARTIAL", statementId: statement.id });
    expect(await balanceOf(ctx.userId, account.id)).toBe(-500_000 - 120_000 + 200_000);
    expect(await balanceOf(ctx.userId, bankId)).toBe(3_000_000 - 200_000);
    expect(statement.source).toBe("SYSTEM");
  });

  it("restricciones únicas: un ciclo por fecha, un extracto por corte y un pago por movimiento", async () => {
    const { card } = await creditCard("Mastercard", 0);
    await expect(
      db.cardCycle.create({
        data: { cardId: card.id, effectiveFrom: toDbDate("2026-11-01"), closingDay: 20, dueDay: 5 },
      }),
    ).rejects.toThrow();

    const statement = {
      cardId: card.id,
      periodStart: toDbDate("2026-11-16"),
      closingDate: toDbDate("2026-12-15"),
      dueDate: toDbDate("2026-12-30"),
      statementBalance: 0,
    };
    await db.cardStatement.create({ data: statement });
    await expect(db.cardStatement.create({ data: statement })).rejects.toThrow();

    const tx = await db.transaction.create({
      data: {
        userId: ctx.userId,
        type: "TRANSFER",
        date: toDbDate("2026-12-20"),
        amount: 1,
        accountId: await createBankAccount(ctx.userId),
        counterpartAccountId: card.accountId,
        cardPayment: { create: { kind: "MINIMUM" } },
      },
    });
    await expect(db.cardPayment.create({ data: { transactionId: tx.id, kind: "MINIMUM" } })).rejects.toThrow();
  });

  it("borrar la ficha de una tarjeta conserva sus movimientos (sin tarjeta) y borra ciclos y extractos", async () => {
    const { account, card } = await creditCard("Amex", 0);
    const expense = await db.transaction.create({
      data: {
        userId: ctx.userId,
        type: "EXPENSE",
        date: toDbDate("2026-12-01"),
        amount: 50_000,
        accountId: account.id,
        cardId: card.id,
      },
    });
    await db.cardStatement.create({
      data: {
        cardId: card.id,
        periodStart: toDbDate("2026-11-16"),
        closingDate: toDbDate("2026-12-15"),
        dueDate: toDbDate("2026-12-30"),
        statementBalance: 50_000,
      },
    });
    await db.card.delete({ where: { id: card.id } });

    const kept = await db.transaction.findUniqueOrThrow({ where: { id: expense.id } });
    expect(kept.cardId).toBeNull();
    expect(toNumber(kept.amount)).toBe(50_000);
    expect(await db.cardCycle.count({ where: { cardId: card.id } })).toBe(0);
    expect(await db.cardStatement.count({ where: { cardId: card.id } })).toBe(0);
  });

  it("la tarjeta de débito cuelga de la cuenta del banco: borrar la cuenta borra la ficha", async () => {
    const bankId = await createBankAccount(ctx.userId, { name: "Ahorros débito" });
    const debit = await db.card.create({
      data: { userId: ctx.userId, kind: "DEBIT", name: "Débito Bancolombia", network: "MASTERCARD", accountId: bankId },
    });
    const purchase = await db.transaction.create({
      data: {
        userId: ctx.userId,
        type: "EXPENSE",
        date: toDbDate("2026-12-02"),
        amount: 30_000,
        accountId: bankId,
        cardId: debit.id,
      },
      include: { card: true },
    });
    expect(purchase.card?.kind).toBe("DEBIT");
    expect(await balanceOf(ctx.userId, bankId)).toBe(-30_000);

    await db.account.delete({ where: { id: bankId } });
    expect(await db.card.count({ where: { id: debit.id } })).toBe(0);
  });
});
