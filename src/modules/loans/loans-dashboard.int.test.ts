import { describe, expect, it } from "vitest";
import { todayIso } from "@/lib/dates";
import { createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { getLoansReport, getMonthlyCashflow, getProductYields, hasDashboardData } from "@/modules/dashboard/queries";
import { getLoansOverview } from "./queries";
import { createLoanInput, loanMovementInput, writeOffLoanInput } from "./schemas";
import { createLoan, recordLoanPayment, writeOffLoan } from "./service";

/**
 * Préstamos en Resumen y Tableros (paso 19.6): el flujo de caja no cuenta prestar, abonar ni los intereses (solo el
 * cierre sin pagar, que es una pérdida o una ganancia real); reporte de intereses y saldos por mes; rentabilidad de los
 * préstamos que me deben con interés; y los tableros aparecen aunque solo haya préstamos.
 */
const ctx = setupTestUser();

describe("Préstamos en Resumen y Tableros", () => {
  let bankId = "";
  let juan = "";
  let rosa = "";

  it("con solo préstamos ya hay tableros", async () => {
    bankId = await createBankAccount(ctx.userId, { name: "Nómina", openingBalance: 5_000_000 });
    expect(await hasDashboardData(ctx.userId)).toBe(false);
    ({ id: juan } = await createLoan(
      ctx.userId,
      createLoanInput.parse({
        direction: "RECEIVABLE",
        counterparty: "Juan",
        amount: 1_000_000,
        date: "2026-09-05",
        accountId: bankId,
        monthlyRatePct: 2,
      }),
    ));
    expect(await hasDashboardData(ctx.userId)).toBe(true);
  });

  it("flujo de caja: prestar, abonar y los intereses no son ingreso ni gasto; dar por perdido sí es gasto", async () => {
    await recordLoanPayment(
      ctx.userId,
      loanMovementInput.parse({ id: juan, accountId: bankId, amount: 420_000, date: "2026-10-20" }),
    );
    await createLoan(
      ctx.userId,
      createLoanInput.parse({
        direction: "PAYABLE",
        counterparty: "Mamá",
        amount: 2_000_000,
        date: "2026-10-10",
        accountId: bankId,
        monthlyRatePct: 1,
      }),
    );
    const flows = (await getMonthlyCashflow(ctx.userId, { end: "2026-12", count: 4 })).months;
    expect(flows.every((m) => m.income === 0 && m.expense === 0)).toBe(true);

    ({ id: rosa } = await createLoan(
      ctx.userId,
      createLoanInput.parse({
        direction: "RECEIVABLE",
        counterparty: "Rosa",
        amount: 300_000,
        date: "2026-11-01",
        accountId: bankId,
      }),
    ));
    await writeOffLoan(ctx.userId, writeOffLoanInput.parse({ id: rosa, date: "2026-12-01" }));
    const december = (await getMonthlyCashflow(ctx.userId, { end: "2026-12", count: 1 })).months[0];
    expect(december).toMatchObject({ income: 0, expense: 300_000 });
  });

  it("Tableros: intereses a favor y a cargo por mes, y saldos al cierre de cada mes", async () => {
    const report = await getLoansReport(ctx.userId, { from: "2026-09", to: "2026-12" });
    expect(report).toMatchObject({ hasLoans: true, hasReceivable: true, hasPayable: true });
    expect(report.interest).toEqual([
      { month: "2026-09", earned: 0, paid: 0 },
      // Juan: 20.000 el 5/10.
      { month: "2026-10", earned: 20_000, paid: 0 },
      // Juan: 20.000 el 5/11; Mamá: 20.000 el 10/11.
      { month: "2026-11", earned: 20_000, paid: 20_000 },
      // Juan: 600.000 × 2 % el 5/12; Mamá: 20.000 el 10/12.
      { month: "2026-12", earned: 12_000, paid: 20_000 },
    ]);
    expect(report.totals).toMatchObject({ earned: 52_000, paid: 40_000 });
    expect(report.owed.map((p) => [p.month, p.receivable, p.payable])).toEqual([
      ["2026-09", 1_000_000, 0],
      ["2026-10", 600_000, 2_000_000],
      // Rosa (300.000) entra en noviembre y se cierra en diciembre.
      ["2026-11", 920_000, 2_020_000],
      ["2026-12", 632_000, 2_040_000],
    ]);
  });

  it("Rentabilidad: los préstamos que me deben con interés, con su tasa en E.A.; sin interés no salen", async () => {
    const { id: luis } = await createLoan(
      ctx.userId,
      createLoanInput.parse({ direction: "RECEIVABLE", counterparty: "Luis", amount: 100_000, date: todayIso() }),
    );
    const yields = await getProductYields(ctx.userId);
    const loans = yields.byKind.find((k) => k.kind === "LOAN");
    expect(loans).toMatchObject({ label: "Préstamos", count: 1, balance: 632_000, registeredYield: 52_000 });
    expect(loans?.weightedRate).toBeCloseTo(26.82, 2);
    expect(yields.active.find((p) => p.id === juan)).toMatchObject({ kind: "LOAN", institution: "Juan" });
    for (const id of [rosa, luis]) {
      expect(yields.active.some((p) => p.id === id) || yields.closed.some((p) => p.id === id)).toBe(false);
    }
  });

  it("Resumen: me deben, debo y los próximos cobro y pago", async () => {
    const overview = await getLoansOverview(ctx.userId);
    // Juan (632.000) y Luis (100.000, sin interés).
    expect(overview.receivable).toEqual({ total: 732_000, count: 2 });
    expect(overview.payable.count).toBe(1);
    expect(overview.payable.total).toBeGreaterThanOrEqual(2_040_000);
    // Ninguno tiene cuotas ni fecha esperada.
    expect(overview.nextCollection).toBeNull();
    expect(overview.nextPayment).toBeNull();
  });
});
