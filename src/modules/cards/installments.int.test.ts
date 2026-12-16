import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addDays, todayIso } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { createTransaction, deleteTransaction, updateTransaction } from "@/modules/transactions/service";
import { transactionInput } from "@/modules/transactions/schemas";
import { closedPeriodsBetween } from "./domain/cycle";
import { amortizationSchedule, dueInterestCharges, installmentSchedule } from "./domain/installments";
import {
  createInstallmentPlan,
  deleteInstallmentPlan,
  settleInstallmentPlan,
  updateInstallmentPlan,
} from "./installments";
import { getCardDetail, listCards, listDeferrablePurchases } from "./queries";
import {
  createCardInput,
  installmentPlanInput,
  payCardInput,
  recordStatementInput,
  settleInstallmentPlanInput,
  updateInstallmentPlanInput,
} from "./schemas";
import { createCard } from "./service";
import { AUTO_CLOSE_LOOKBACK_DAYS, closeDueStatements, closeStatement, payCard, recordStatement } from "./statements";

/**
 * Compras diferidas a cuotas (paso 18.13) contra la BD: el extracto factura solo la cuota (capital + intereses), los
 * intereses se causan una vez por corte como `FEE`, y cambiar, pagar por anticipado, editar o borrar la compra
 * mantiene el libro cuadrado.
 */
const ctx = setupTestUser();

/** ≈ 2 % M.V. (con 4 decimales, como se guarda). */
const RATE = 26.8242;
const CYCLE = [{ effectiveFrom: "2026-06-01", closingDay: 15, dueDay: null, dueDaysAfterClosing: 15 }];

const creditCard = (name: string) =>
  createCard(
    ctx.userId,
    createCardInput.parse({
      kind: "CREDIT",
      name,
      network: "VISA",
      creditLimit: 5_000_000,
      startDate: "2026-06-01",
      closingDay: 15,
      dueMode: "DAYS_AFTER",
      dueValue: 15,
    }),
  );

const accountOf = async (cardId: string) => (await db.card.findUniqueOrThrow({ where: { id: cardId } })).accountId;

const expense = (accountId: string, amount: number, date: string, note?: string) =>
  createTransaction(ctx.userId, transactionInput.parse({ type: "EXPENSE", accountId, amount, date, note }));

const defer = (transactionId: string, installments: number, rateEa: number, method = "FIXED_PRINCIPAL") =>
  createInstallmentPlan(ctx.userId, installmentPlanInput.parse({ transactionId, installments, rateEa, method }));

const detail = async (cardId: string) => (await getCardDetail(ctx.userId, cardId))!;
const statementOn = async (cardId: string, closingDate: string) =>
  (await detail(cardId)).statements.find((s) => s.closingDate === closingDate);

/** Intereses de cuotas registrados en la tarjeta (`FEE` del sistema), en orden de fecha. */
const interestFees = async (cardId: string) =>
  (
    await db.transaction.findMany({
      where: { cardId, type: "FEE", source: "SYSTEM" },
      orderBy: { date: "asc" },
      select: { amount: true, note: true },
    })
  ).map((t) => ({ amount: Number(t.amount), note: t.note }));

/** Lo que la tabla dice que ya se causó hoy (con fechas fijas, sirve aunque las pruebas corran después). */
const expectedInterest = (amount: number, installments: number, rateEa: number, purchaseDate: string) =>
  dueInterestCharges(
    installmentSchedule(
      { amount, installments, rateEa, method: "FIXED_PRINCIPAL", purchaseDate, settledOn: null },
      CYCLE,
    ),
    todayIso(),
  ).map((r) => r.interest);

describe("Tarjetas: compras diferidas a cuotas", () => {
  let visaId = "";
  let visa = "";
  let bankId = "";
  let tvId = "";
  let planId = "";
  const schedule = amortizationSchedule({
    amount: 1_200_000,
    installments: 6,
    rateEa: RATE,
    method: "FIXED_PRINCIPAL",
  });

  it("diferir una compra: el extracto factura la cuota y sus intereses, y la deuda sigue completa", async () => {
    bankId = await createBankAccount(ctx.userId, { name: "Nómina", openingBalance: 10_000_000 });
    ({ id: visaId } = await creditCard("Visa"));
    visa = await accountOf(visaId);
    ({ id: tvId } = await expense(visa, 1_200_000, "2026-08-10", "Televisor"));
    await expense(visa, 100_000, "2026-08-12", "Mercado");

    await closeStatement(ctx.userId, visaId, "2026-08-15");
    expect((await statementOn(visaId, "2026-08-15"))?.statementBalance).toBe(1_300_000);
    expect((await listDeferrablePurchases(ctx.userId, visaId)).map((p) => p.description)).toEqual([
      "Mercado",
      "Televisor",
    ]);

    ({ id: planId } = await defer(tvId, 6, RATE));
    // El extracto ya cerrado se recalcula: compras normales + capital de la cuota 1 + sus intereses.
    const first = schedule[0];
    expect(first).toMatchObject({ principal: 200_000 });
    expect(first.interest).toBeCloseTo(24_000, 0);
    expect(await statementOn(visaId, "2026-08-15")).toMatchObject({
      statementBalance: round2(100_000 + first.payment),
      installmentsBilled: first.payment,
    });

    // Los intereses de los cortes ya pasados quedan causados, una vez cada uno, con la fecha del corte.
    const expected = expectedInterest(1_200_000, 6, RATE, "2026-08-10");
    const fees = await interestFees(visaId);
    expect(fees.map((f) => f.amount)).toEqual(expected);
    expect(fees[0].note).toBe("Intereses cuota 1/6 · Televisor");

    // La deuda incluye toda la compra (y los intereses causados); lo diferido es el capital aún sin facturar.
    const card = (await listCards(ctx.userId)).find((c) => c.id === visaId)!.credit!;
    const billed = expected.length;
    expect(card.debt).toBe(round2(1_300_000 + expected.reduce((a, b) => a + b, 0)));
    expect(card.deferred).toBe(round2(1_200_000 - 200_000 * billed));
    expect(await listDeferrablePurchases(ctx.userId, visaId)).toHaveLength(1);

    const plan = (await detail(visaId)).installmentPlans[0];
    expect(plan).toMatchObject({ description: "Televisor", installments: 6, rateEa: RATE, settledOn: null });
    expect(plan.monthlyRatePct).toBeCloseTo(2, 4);
    expect(plan.schedule.map((r) => r.closingDate).slice(0, 3)).toEqual(["2026-08-15", "2026-09-15", "2026-10-15"]);
    expect(plan.status.billedCount).toBe(billed);
  });

  it("pagar el total del extracto paga solo la cuota; el siguiente extracto factura la cuota 2", async () => {
    const payment = await payCard(
      ctx.userId,
      payCardInput.parse({ cardId: visaId, fromAccountId: bankId, kind: "STATEMENT_TOTAL", date: "2026-08-20" }),
    );
    expect(payment.amount).toBe(round2(100_000 + schedule[0].payment));

    await closeStatement(ctx.userId, visaId, "2026-09-15");
    expect(await statementOn(visaId, "2026-09-15")).toMatchObject({
      statementBalance: schedule[1].payment,
      installmentsBilled: schedule[1].payment,
    });
    // Cerrar de nuevo (o el cron) no duplica intereses.
    const before = (await interestFees(visaId)).length;
    await closeStatement(ctx.userId, visaId, "2026-09-15");
    await closeDueStatements({ userId: ctx.userId });
    expect(await interestFees(visaId)).toHaveLength(before);
  });

  it("cambiar la tasa o las cuotas recalcula los intereses y los extractos automáticos", async () => {
    await updateInstallmentPlan(
      ctx.userId,
      updateInstallmentPlanInput.parse({ id: planId, installments: 6, rateEa: 0, method: "FIXED_PRINCIPAL" }),
    );
    expect(await interestFees(visaId)).toEqual([]);
    expect((await statementOn(visaId, "2026-08-15"))?.statementBalance).toBe(300_000);
    expect((await statementOn(visaId, "2026-09-15"))?.statementBalance).toBe(
      round2(300_000 - (100_000 + schedule[0].payment) + 200_000),
    );

    await updateInstallmentPlan(
      ctx.userId,
      updateInstallmentPlanInput.parse({ id: planId, installments: 12, rateEa: RATE, method: "FIXED_PRINCIPAL" }),
    );
    expect((await interestFees(visaId)).map((f) => f.amount)).toEqual(
      expectedInterest(1_200_000, 12, RATE, "2026-08-10"),
    );
    expect((await interestFees(visaId))[0].note).toBe("Intereses cuota 1/12 · Televisor");
  });

  it("un interés borrado a mano no se vuelve a crear; el cron causa los cortes que falten", async () => {
    const fees = await db.transaction.findMany({ where: { cardId: visaId, type: "FEE" }, orderBy: { date: "asc" } });
    await deleteTransaction(ctx.userId, fees[0].id);
    await closeStatement(ctx.userId, visaId, "2026-08-15");
    await closeDueStatements({ userId: ctx.userId });
    expect(await interestFees(visaId)).toHaveLength(fees.length - 1);

    // Un corte que aún no se causó (simulado borrando su registro): el cierre diario lo crea.
    const last = await db.cardInstallmentCharge.findFirstOrThrow({ where: { planId }, orderBy: { number: "desc" } });
    await db.transaction.delete({ where: { id: last.transactionId! } });
    await db.cardInstallmentCharge.delete({ where: { id: last.id } });
    const result = await closeDueStatements({ userId: ctx.userId });
    expect(result.errors).toEqual([]);
    expect(await interestFees(visaId)).toHaveLength(fees.length - 1);
  });

  it("pagada por anticipado: no factura más cuotas ni intereses desde esa fecha; se puede deshacer", async () => {
    const all = await interestFees(visaId);
    await settleInstallmentPlan(ctx.userId, settleInstallmentPlanInput.parse({ id: planId, date: "2026-09-20" }));
    const plan = (await detail(visaId)).installmentPlans[0];
    expect(plan.settledOn).toBe("2026-09-20");
    expect(plan.status).toMatchObject({ unbilledPrincipal: 0, next: null, billedCount: 2 });
    // Quedan los intereses de los cortes antes del pago (la cuota 1 se borró a mano en la prueba anterior).
    expect((await interestFees(visaId)).map((f) => f.note)).toEqual(["Intereses cuota 2/12 · Televisor"]);
    expect((await listCards(ctx.userId)).find((c) => c.id === visaId)!.credit!.deferred).toBe(0);

    await expect(
      settleInstallmentPlan(ctx.userId, settleInstallmentPlanInput.parse({ id: planId, date: "2026-08-01" })),
    ).rejects.toThrow("la fecha debe ser posterior");
    await expect(
      settleInstallmentPlan(ctx.userId, settleInstallmentPlanInput.parse({ id: planId, date: "2999-01-01" })),
    ).rejects.toThrow("no puede ser futura");

    await settleInstallmentPlan(ctx.userId, settleInstallmentPlanInput.parse({ id: planId, date: null }));
    expect(await interestFees(visaId)).toHaveLength(all.length);
  });

  it("editar la compra recalcula; si deja de ser con la tarjeta, deja de estar diferida", async () => {
    await updateTransaction(
      ctx.userId,
      tvId,
      transactionInput.parse({ type: "EXPENSE", accountId: visa, amount: 2_400_000, date: "2026-08-10", note: "TV" }),
    );
    const doubled = expectedInterest(2_400_000, 12, RATE, "2026-08-10");
    // Se recalculan todos (también el que se había borrado a mano: cambió la compra).
    expect((await interestFees(visaId)).map((f) => f.amount)).toEqual(doubled);
    expect((await interestFees(visaId))[0].note).toBe("Intereses cuota 1/12 · TV");

    // Solo cambia la nota: los intereses no se tocan.
    const ids = (await db.transaction.findMany({ where: { cardId: visaId, type: "FEE" } })).map((t) => t.id).sort();
    await updateTransaction(
      ctx.userId,
      tvId,
      transactionInput.parse({
        type: "EXPENSE",
        accountId: visa,
        amount: 2_400_000,
        date: "2026-08-10",
        note: "TV 55",
      }),
    );
    expect((await db.transaction.findMany({ where: { cardId: visaId, type: "FEE" } })).map((t) => t.id).sort()).toEqual(
      ids,
    );

    await updateTransaction(
      ctx.userId,
      tvId,
      transactionInput.parse({ type: "EXPENSE", accountId: bankId, amount: 2_400_000, date: "2026-08-10" }),
    );
    expect(await db.cardInstallmentPlan.count({ where: { cardId: visaId } })).toBe(0);
    expect(await interestFees(visaId)).toEqual([]);
  });

  it("validaciones: solo compras con tarjeta de crédito, una vez, del usuario; y 2 a 48 cuotas", async () => {
    const { id: bankExpense } = await expense(bankId, 50_000, "2026-08-11");
    await expect(defer(bankExpense, 3, 0)).rejects.toThrow(
      "Solo se difieren compras hechas con una tarjeta de crédito",
    );
    const { id: phone } = await expense(visa, 900_000, "2026-08-11", "Celular");
    await defer(phone, 3, 0);
    await expect(defer(phone, 3, 0)).rejects.toThrow("ya está diferida");
    await expect(defer("no-existe", 3, 0)).rejects.toThrow("La compra no existe");
    expect(() => installmentPlanInput.parse({ transactionId: phone, installments: 1, rateEa: 0 })).toThrow();
    expect(() => installmentPlanInput.parse({ transactionId: phone, installments: 49, rateEa: 0 })).toThrow();
    expect(() => installmentPlanInput.parse({ transactionId: phone, installments: 3, rateEa: -1 })).toThrow();
  });

  it("borrar la compra borra sus intereses; dejar de diferir vuelve a facturarla completa", async () => {
    const { id: laptop } = await expense(visa, 3_000_000, "2026-09-01", "Portátil");
    const { id: laptopPlan } = await defer(laptop, 12, RATE);
    expect((await interestFees(visaId)).some((f) => f.note?.endsWith("Portátil"))).toBe(true);
    await deleteTransaction(ctx.userId, laptop);
    expect(await db.cardInstallmentPlan.count({ where: { id: laptopPlan } })).toBe(0);
    expect((await interestFees(visaId)).some((f) => f.note?.endsWith("Portátil"))).toBe(false);

    const { id: sofa } = await expense(visa, 600_000, "2026-08-14", "Sofá");
    const august = async () => (await statementOn(visaId, "2026-08-15"))!.statementBalance;
    await closeStatement(ctx.userId, visaId, "2026-08-15");
    const before = await august();
    const { id: sofaPlan } = await defer(sofa, 3, RATE);
    const sofaFirst = amortizationSchedule({
      amount: 600_000,
      installments: 3,
      rateEa: RATE,
      method: "FIXED_PRINCIPAL",
    })[0];
    expect(await august()).toBe(round2(before - 600_000 + sofaFirst.payment));
    await deleteInstallmentPlan(ctx.userId, sofaPlan);
    expect(await august()).toBe(before);
    expect((await interestFees(visaId)).some((f) => f.note?.endsWith("Sofá"))).toBe(false);
  });

  it("los datos del banco no se recalculan, pero los intereses sí se causan; otro usuario no ve la compra", async () => {
    const { id: masterId } = await creditCard("Master");
    const master = await accountOf(masterId);
    const { id: bike } = await expense(master, 1_000_000, "2026-08-05", "Bicicleta");
    await recordStatement(
      ctx.userId,
      recordStatementInput.parse({ cardId: masterId, closingDate: "2026-08-15", statementBalance: 1_000_000 }),
    );
    await defer(bike, 10, RATE);
    expect(await statementOn(masterId, "2026-08-15")).toMatchObject({ statementBalance: 1_000_000, source: "WEB" });
    expect((await interestFees(masterId)).length).toBe(expectedInterest(1_000_000, 10, RATE, "2026-08-05").length);

    const other = await db.user.create({
      data: { username: `itest-otro-${Date.now()}`, displayName: "Otro", passwordHash: "x" },
    });
    try {
      await expect(
        createInstallmentPlan(
          other.id,
          installmentPlanInput.parse({ transactionId: bike, installments: 3, rateEa: 0 }),
        ),
      ).rejects.toThrow("La compra no existe");
      const plan = await db.cardInstallmentPlan.findUniqueOrThrow({ where: { transactionId: bike } });
      await expect(deleteInstallmentPlan(other.id, plan.id)).rejects.toThrow("no existe");
    } finally {
      await db.user.delete({ where: { id: other.id } });
    }
  });

  /** Borra el registro del último interés causado de la compra, como si ese corte aún no se hubiera causado. */
  const forgetLastCharge = async (transactionId: string) => {
    const plan = await db.cardInstallmentPlan.findUniqueOrThrow({ where: { transactionId } });
    const last = await db.cardInstallmentCharge.findFirstOrThrow({
      where: { planId: plan.id },
      orderBy: { number: "desc" },
    });
    await db.cardInstallmentCharge.delete({ where: { id: last.id } });
    if (last.transactionId) await db.transaction.delete({ where: { id: last.transactionId } });
  };

  it("el cron causa los intereses aunque todos los extractos del periodo sean del banco", async () => {
    const { id: amexId } = await creditCard("Amex");
    const amex = await accountOf(amexId);
    const { id: bed } = await expense(amex, 2_000_000, "2026-08-05", "Cama");
    await defer(bed, 12, RATE);
    const periods = closedPeriodsBetween(CYCLE, addDays(todayIso(), -AUTO_CLOSE_LOOKBACK_DAYS), todayIso());
    for (const p of periods) {
      await recordStatement(ctx.userId, recordStatementInput.parse({ cardId: amexId, closingDate: p.closingDate }));
    }
    const count = (await interestFees(amexId)).length;
    await forgetLastCharge(bed);
    expect((await closeDueStatements({ userId: ctx.userId })).errors).toEqual([]);
    expect(await interestFees(amexId)).toHaveLength(count);
  });

  it("varios cierres seguidos o a la vez causan cada interés una sola vez", async () => {
    const { id: dinersId } = await creditCard("Diners");
    const diners = await accountOf(dinersId);
    const { id: fridge } = await expense(diners, 1_500_000, "2026-08-05", "Nevera");
    await defer(fridge, 12, RATE);
    await closeStatement(ctx.userId, dinersId, "2026-08-15");
    const count = (await interestFees(dinersId)).length;
    for (let round = 0; round < 3; round++) {
      await forgetLastCharge(fridge);
      // La BD local (`prisma dev`) ejecuta las transacciones de una en una, así que aquí no compiten de verdad; en
      // Neon sí, y ahí la clave única (compra, cuota) con `skipDuplicates` hace que solo uno cree el interés.
      await Promise.all([1, 2, 3].map(() => closeStatement(ctx.userId, dinersId, "2026-08-15")));
      expect(await interestFees(dinersId)).toHaveLength(count);
    }
  });
});
