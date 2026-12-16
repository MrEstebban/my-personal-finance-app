import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addDays, monthKey, todayIso } from "@/lib/dates";
import { createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { getCardsReport, getMonthlyCashflow, getNetWorth, getNetWorthHistory } from "@/modules/dashboard/queries";
import { createTransaction } from "@/modules/transactions/service";
import { transactionInput } from "@/modules/transactions/schemas";
import { cardChargeInput, createCardInput, payCardInput } from "./schemas";
import { createCard, recordCardCharge } from "./service";
import { payCard } from "./statements";

/**
 * Tarjetas en Resumen y Tableros (paso 18.7): el flujo de caja no cuenta dos veces (compra + pago), la deuda es un
 * pasivo del patrimonio y el reporte de tarjetas. Todo con fecha de hoy: el mes en curso.
 */
const ctx = setupTestUser();

describe("Tarjetas en el flujo de caja, el patrimonio y los tableros", () => {
  const today = todayIso();
  const month = monthKey(today);
  let bankId = "";
  let visaId = "";
  let visaAccount = "";
  let debitId = "";

  it("compra con tarjeta + pago de la tarjeta = un solo gasto; intereses aparte; la devolución es ingreso", async () => {
    bankId = await createBankAccount(ctx.userId, { name: "Nómina", openingBalance: 1_000_000 });
    await db.account.update({ where: { id: bankId }, data: { institutionId: ctx.institutionId } });
    ({ id: visaId } = await createCard(
      ctx.userId,
      createCardInput.parse({
        kind: "CREDIT",
        name: "Visa",
        institutionId: ctx.institutionId,
        startDate: addDays(today, -1),
        closingDay: Number(addDays(today, 20).slice(8)),
        dueMode: "DAYS_AFTER",
        dueValue: 15,
      }),
    ));
    visaAccount = (await db.card.findUniqueOrThrow({ where: { id: visaId } })).accountId;
    ({ id: debitId } = await createCard(
      ctx.userId,
      createCardInput.parse({ kind: "DEBIT", name: "Débito", accountId: bankId }),
    ));
    await db.category.create({ data: { userId: ctx.userId, kind: "INCOME", name: "Reembolsos" } });

    const expense = (accountId: string, amount: number, cardId: string) =>
      createTransaction(
        ctx.userId,
        transactionInput.parse({ type: "EXPENSE", accountId, amount, date: today, cardId }),
      );
    await expense(visaAccount, 300_000, visaId);
    await expense(bankId, 40_000, debitId);
    const charge = (kind: string, amount: number) =>
      recordCardCharge(ctx.userId, cardChargeInput.parse({ cardId: visaId, kind, amount, date: today }));
    await charge("INTEREST", 7_000);
    await charge("HANDLING_FEE", 3_000);
    await charge("REFUND", 50_000);
    // Paga toda la deuda (300.000 + 10.000 − 50.000) desde la nómina.
    const paid = await payCard(
      ctx.userId,
      payCardInput.parse({ cardId: visaId, kind: "FULL_BALANCE", fromAccountId: bankId, date: today }),
    );
    expect(paid.amount).toBe(260_000);

    const { months } = await getMonthlyCashflow(ctx.userId, { count: 1 });
    expect(months.at(-1)).toMatchObject({ month, expense: 300_000 + 40_000, income: 50_000 });
  });

  it("la deuda de la tarjeta es un pasivo: resta del total, no achica la entidad y cuadra con el historial", async () => {
    await createTransaction(
      ctx.userId,
      transactionInput.parse({ type: "EXPENSE", accountId: visaAccount, amount: 120_000, date: today, cardId: visaId }),
    );
    const bank = 1_000_000 - 40_000 - 260_000;
    const nw = await getNetWorth(ctx.userId);
    expect(nw.liabilities).toBe(120_000);
    expect(nw.total).toBe(bank - 120_000);
    expect(nw.assets).toBe(bank);
    // Banco y tarjeta son de la misma entidad: la entidad muestra lo que hay, no lo que hay menos la deuda.
    expect(nw.byInstitution.find((i) => i.key === ctx.institutionId)?.value).toBe(bank);
    expect(nw.byType.find((t) => t.type === "CREDIT_CARD")?.value).toBe(-120_000);

    const { points } = await getNetWorthHistory(ctx.userId, { count: 2 });
    expect(points.at(-1)).toMatchObject({ month, total: nw.total });
    expect(points.at(-1)?.byType.CREDIT_CARD).toBe(-120_000);
  });

  it("el reporte de tarjetas: gasto por tarjeta, intereses y cuotas aparte, y la deuda del mes", async () => {
    const report = await getCardsReport(ctx.userId, { from: month, to: month });
    expect(report.series.map((s) => [s.name, s.colorIndex])).toEqual([
      ["Visa", 0],
      ["Débito", 1],
    ]);
    expect(report.creditSeries.map((s) => s.name)).toEqual(["Visa"]);
    expect(report.spend).toEqual([{ month, values: { [visaId]: 420_000, [debitId]: 40_000 }, total: 460_000 }]);
    expect(report.fees).toEqual([{ month, values: { [visaId]: 10_000 }, total: 10_000 }]);
    expect(report.debt).toEqual([{ month, values: { [visaId]: 120_000 }, total: 120_000 }]);
    expect(report.totals).toEqual({ spend: 460_000, fees: 10_000, debtNow: 120_000 });
  });
});
