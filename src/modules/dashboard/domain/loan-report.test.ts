import { describe, expect, it } from "vitest";
import { monthlyLoanInterest, monthlyLoanOwed } from "./loan-report";

const MONTHS = ["2026-10", "2026-11", "2026-12"];

describe("monthlyLoanInterest", () => {
  it("separa los intereses a mi favor (me deben) de los a mi cargo (debo) y llena los meses sin intereses", () => {
    expect(
      monthlyLoanInterest(
        [
          { month: "2026-10", direction: "RECEIVABLE", total: 20_000 },
          { month: "2026-11", direction: "RECEIVABLE", total: 20_000 },
          { month: "2026-11", direction: "RECEIVABLE", total: 5_000 },
          { month: "2026-11", direction: "PAYABLE", total: 15_000 },
          { month: "2026-09", direction: "PAYABLE", total: 99_999 },
        ],
        MONTHS,
      ),
    ).toEqual([
      { month: "2026-10", earned: 20_000, paid: 0 },
      { month: "2026-11", earned: 25_000, paid: 15_000 },
      { month: "2026-12", earned: 0, paid: 0 },
    ]);
  });
});

describe("monthlyLoanOwed", () => {
  it("lo que me deben (saldo positivo) y lo que debo (saldo negativo) al cierre de cada mes", () => {
    const points = monthlyLoanOwed({
      accounts: [
        { accountId: "juan", direction: "RECEIVABLE", openingBalance: 0, openingDate: "2026-09-05" },
        { accountId: "mama", direction: "PAYABLE", openingBalance: -2_000_000, openingDate: "2026-11-10" },
      ],
      monthlyDeltas: [
        // Antes del rango: se prestó 1.000.000.
        { accountId: "juan", month: "2026-09", delta: 1_000_000 },
        { accountId: "juan", month: "2026-10", delta: 20_000 },
        { accountId: "juan", month: "2026-11", delta: -400_000 },
        { accountId: "mama", month: "2026-12", delta: 500_000 },
        { accountId: "otra", month: "2026-12", delta: 7 },
      ],
      months: MONTHS,
      today: "2026-12-23",
    });
    expect(points).toEqual([
      { month: "2026-10", receivable: 1_020_000, payable: 0 },
      { month: "2026-11", receivable: 620_000, payable: 2_000_000 },
      { month: "2026-12", receivable: 620_000, payable: 1_500_000 },
    ]);
  });

  it("pagado de más cuenta como 0 (no resta del otro préstamo) y sin meses no hay puntos", () => {
    const points = monthlyLoanOwed({
      accounts: [{ accountId: "ana", direction: "RECEIVABLE", openingBalance: 100_000, openingDate: "2026-10-01" }],
      monthlyDeltas: [{ accountId: "ana", month: "2026-11", delta: -120_000 }],
      months: MONTHS,
      today: "2026-12-23",
    });
    expect(points.map((p) => p.receivable)).toEqual([100_000, 0, 0]);
    expect(monthlyLoanOwed({ accounts: [], monthlyDeltas: [], months: [], today: "2026-12-23" })).toEqual([]);
  });
});
