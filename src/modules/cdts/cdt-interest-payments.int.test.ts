import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { listCdts } from "./queries";
import { createCdt, liquidateCdt, payCdtInterest, revertCdtInterestPayment, revertCdtLiquidation } from "./service";
import { cdtInterestPaymentInput, createCdtInput, liquidateCdtInput } from "./schemas";

/**
 * CDT con pago mensual de intereses: cada pago periódico lleva el neto a la cuenta
 * y la liquidación solo entrega el capital y lo que falte de intereses (nada se
 * cuenta dos veces).
 */
const ctx = setupTestUser();

const PRINCIPAL = 10_000_000;
// 10.000.000 al 12 % E.A., mensual: 30 días → 93.582,03 por período; retención 4 % → 3.743.
const PERIOD_GROSS = 93_582;
const PERIOD_TAX = 3_743;
const PERIOD_NET = PERIOD_GROSS - PERIOD_TAX;
const OPENING_BANK = 20_000_000;

describe("CDT con pago periódico de intereses", () => {
  let bankId = "";
  let cdtId = "";
  const cdt = async () => (await listCdts(ctx.userId)).find((c) => c.id === cdtId)!;
  const pay = (date: string, overrides: Record<string, unknown> = {}) =>
    payCdtInterest(
      ctx.userId,
      cdtInterestPaymentInput.parse({
        cdtId,
        destinationAccountId: bankId,
        date,
        grossInterest: PERIOD_GROSS,
        withholding: PERIOD_TAX,
        ...overrides,
      }),
    );

  it("el calendario sugiere el primer pago y el CDT empieza solo con su capital", async () => {
    bankId = await createBankAccount(ctx.userId, { openingBalance: OPENING_BANK });
    ({ id: cdtId } = await createCdt(
      ctx.userId,
      createCdtInput.parse({
        institutionId: ctx.institutionId,
        principal: PRINCIPAL,
        startDate: "2026-01-01",
        termDays: 180,
        rateEa: 12,
        interestPayment: "MONTHLY",
        fundingAccountId: bankId,
      }),
    ));
    const c = await cdt();
    expect(c.nextInterestPayment).toEqual({
      index: 1,
      date: "2026-01-31",
      gross: PERIOD_GROSS,
      withholding: PERIOD_TAX,
    });
    expect(c.interestPayments).toEqual([]);
    expect(await balanceOf(ctx.userId, cdtId)).toBe(PRINCIPAL);
  });

  it("registrar un pago lleva el neto al banco y deja el CDT con su capital", async () => {
    expect(await pay("2026-01-31")).toEqual({ net: PERIOD_NET, date: "2026-01-31" });
    await pay("2026-03-02");
    expect(await balanceOf(ctx.userId, cdtId)).toBe(PRINCIPAL);
    expect(await balanceOf(ctx.userId, bankId)).toBe(OPENING_BANK - PRINCIPAL + 2 * PERIOD_NET);

    const c = await cdt();
    expect(c.interestPayments.map((p) => [p.date, p.gross, p.withholding, p.net, p.destination?.id])).toEqual([
      ["2026-01-31", PERIOD_GROSS, PERIOD_TAX, PERIOD_NET, bankId],
      ["2026-03-02", PERIOD_GROSS, PERIOD_TAX, PERIOD_NET, bankId],
    ]);
    expect(c.paidInterestGross).toBe(2 * PERIOD_GROSS);
    expect(c.nextInterestPayment?.date).toBe("2026-04-01");
  });

  it("valida el tipo de CDT, las fechas y los duplicados", async () => {
    await expect(pay("2026-03-02")).rejects.toThrow("Ya hay un pago de intereses registrado en esa fecha");
    await expect(pay("2026-06-30")).rejects.toThrow("se registran al liquidar");
    await expect(pay("2025-12-31")).rejects.toThrow("anterior a la apertura");
    const { id: atMaturity } = await createCdt(
      ctx.userId,
      createCdtInput.parse({
        institutionId: ctx.institutionId,
        principal: 1_000_000,
        startDate: "2026-01-01",
        termDays: 90,
        rateEa: 10,
      }),
    );
    await expect(pay("2026-02-01", { cdtId: atMaturity })).rejects.toThrow("paga los intereses al vencimiento");
  });

  it("deshacer un pago borra sus tres movimientos", async () => {
    await revertCdtInterestPayment(ctx.userId, { cdtId, date: "2026-03-02" });
    expect((await cdt()).interestPayments.map((p) => p.date)).toEqual(["2026-01-31"]);
    expect(await balanceOf(ctx.userId, bankId)).toBe(OPENING_BANK - PRINCIPAL + PERIOD_NET);
    await expect(revertCdtInterestPayment(ctx.userId, { cdtId, date: "2026-03-02" })).rejects.toThrow(
      "No hay un pago de intereses",
    );
    await pay("2026-03-02");
  });

  it("la liquidación solo entrega el capital y lo que falta de intereses (sin doble conteo)", async () => {
    for (const date of ["2026-04-01", "2026-05-01", "2026-05-31"]) await pay(date);
    await expect(
      liquidateCdt(
        ctx.userId,
        liquidateCdtInput.parse({
          cdtId,
          destinationAccountId: bankId,
          date: "2026-05-31",
          grossInterest: 0,
          withholding: 0,
        }),
      ),
    ).rejects.toThrow("la liquidación debe ser posterior");

    // 5 pagos registrados: la proyección (6 × 93.582,03 = 561.492) menos lo pagado deja el último período.
    const c = await cdt();
    expect(c.paidInterestGross).toBe(5 * PERIOD_GROSS);
    expect(c.nextInterestPayment).toBeNull();
    expect(c.remainingTotal).toBe(PRINCIPAL + (c.net - 5 * PERIOD_NET));

    const result = await liquidateCdt(
      ctx.userId,
      liquidateCdtInput.parse({
        cdtId,
        destinationAccountId: bankId,
        date: "2026-06-30",
        grossInterest: PERIOD_GROSS,
        withholding: PERIOD_TAX,
      }),
    );
    expect(result.amount).toBe(PRINCIPAL + PERIOD_NET);
    expect(await balanceOf(ctx.userId, cdtId)).toBe(0);
    // El banco recibe el capital y los 6 períodos de intereses netos, una sola vez.
    expect(await balanceOf(ctx.userId, bankId)).toBe(OPENING_BANK + 6 * PERIOD_NET);

    const liquidated = await cdt();
    expect(liquidated.interestPayments).toHaveLength(5);
    expect(liquidated.liquidation).toMatchObject({ grossInterest: PERIOD_GROSS, withholding: PERIOD_TAX });
  });

  it("con el CDT liquidado no se deshacen pagos; revertir la liquidación conserva los pagos periódicos", async () => {
    await expect(revertCdtInterestPayment(ctx.userId, { cdtId, date: "2026-01-31" })).rejects.toThrow(
      "Revierte primero la liquidación",
    );
    await revertCdtLiquidation(ctx.userId, cdtId);
    expect((await cdt()).interestPayments).toHaveLength(5);
    expect(await balanceOf(ctx.userId, cdtId)).toBe(PRINCIPAL);
    const yields = await db.transaction.count({ where: { accountId: cdtId, type: "YIELD" } });
    expect(yields).toBe(5);
  });
});
