import { describe, expect, it } from "vitest";
import { totalsInCop, type TotalsRow } from "./totals";

const today = "2026-12-14";
const rates = [
  { date: "2026-10-15", rate: 4_000 },
  { date: "2026-11-20", rate: 4_100 },
];

describe("totales del historial en COP", () => {
  it("solo COP: suma directa", () => {
    const rows: TotalsRow[] = [
      { type: "INCOME", currency: "COP", date: "2026-12-01", amount: 6_000_000 },
      { type: "EXPENSE", currency: "COP", date: "2026-12-02", amount: 45_000 },
      { type: "YIELD", currency: "COP", date: "2026-12-03", amount: -1_500 },
    ];
    expect(totalsInCop(rows, [], today)).toEqual({
      income: 6_000_000,
      expense: 45_000,
      yield: -1_500,
      convertedUsd: false,
      missingRate: false,
    });
  });

  it("USD con la TRM al cierre de su mes (no la del día)", () => {
    const rows: TotalsRow[] = [
      { type: "EXPENSE", currency: "COP", date: "2026-11-05", amount: 100_000 },
      // 10 de noviembre: se usa la TRM vigente al 30 de noviembre (4.100), no la del 10 (4.000).
      { type: "EXPENSE", currency: "USD", date: "2026-11-10", amount: 100 },
      { type: "INCOME", currency: "USD", date: "2026-10-20", amount: 10 },
    ];
    const t = totalsInCop(rows, rates, today);
    expect(t.expense).toBe(510_000);
    expect(t.income).toBe(40_000);
    expect(t.convertedUsd).toBe(true);
    expect(t.missingRate).toBe(false);
  });

  it("USD sin TRM: se omite y se avisa", () => {
    const rows: TotalsRow[] = [
      { type: "EXPENSE", currency: "USD", date: "2026-09-10", amount: 50 },
      { type: "EXPENSE", currency: "COP", date: "2026-09-10", amount: 20_000 },
    ];
    const t = totalsInCop(rows, rates, today);
    expect(t.expense).toBe(20_000);
    expect(t.missingRate).toBe(true);
    expect(t.convertedUsd).toBe(false);
  });

  it("ignora tipos que no son ingreso, gasto o rendimiento", () => {
    const rows: TotalsRow[] = [{ type: "TRANSFER", currency: "COP", date: "2026-12-01", amount: 1 }];
    expect(totalsInCop(rows, [], today).income).toBe(0);
  });
});
