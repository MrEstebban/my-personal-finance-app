import { describe, expect, it } from "vitest";
import {
  monthsBetween,
  parseMonthRange,
  rangeDates,
  rangePresets,
  rankTopExpenses,
  summarizeCashflow,
  type ExpenseRow,
} from "./cashflow-range";

describe("rango de meses", () => {
  it("por defecto: últimos 12 meses", () => {
    const r = parseMonthRange(undefined, undefined, "2026-12");
    expect([r.from, r.to, r.months.length]).toEqual(["2026-01", "2026-12", 12]);
  });

  it("ordena, acota al mes actual y a 60 meses; ignora valores inválidos", () => {
    expect(parseMonthRange("2026-10", "2026-03", "2026-12")).toMatchObject({
      from: "2026-03",
      to: "2026-10",
    });
    expect(parseMonthRange("2026-06", "2027-05", "2026-12")).toMatchObject({
      from: "2026-06",
      to: "2026-12",
    });
    expect(parseMonthRange("2010-01", "2026-12", "2026-12")).toMatchObject({
      from: "2022-01",
      to: "2026-12",
    });
    expect(parseMonthRange("abc", "2026-13", "2026-12")).toMatchObject({
      from: "2026-01",
      to: "2026-12",
    });
    expect(parseMonthRange("2027-02", "2027-05", "2026-12")).toMatchObject({
      from: "2026-12",
      to: "2026-12",
    });
  });

  it("meses entre dos claves y fechas del rango", () => {
    expect(monthsBetween("2025-11", "2026-02")).toBe(3);
    expect(rangeDates("2026-10", "2026-12", "2026-12-15")).toEqual({
      from: "2026-10-01",
      to: "2026-12-15",
    });
    expect(rangeDates("2026-01", "2026-03", "2026-12-15")).toEqual({
      from: "2026-01-01",
      to: "2026-03-31",
    });
  });

  it("atajos", () => {
    expect(rangePresets("2026-12").map((p) => [p.key, p.from, p.to])).toEqual([
      ["3m", "2026-10", "2026-12"],
      ["6m", "2026-07", "2026-12"],
      ["12m", "2026-01", "2026-12"],
      ["ytd", "2026-01", "2026-12"],
      ["ly", "2025-01", "2025-12"],
    ]);
  });
});

describe("flujo de caja del rango", () => {
  it("acumulado, totales, promedios y meses en déficit", () => {
    const r = summarizeCashflow([
      {
        month: "2026-10",
        income: 5_000_000,
        expense: 3_000_000,
        net: 2_000_000,
        savingsRate: 40,
      },
      {
        month: "2026-11",
        income: 5_000_000,
        expense: 6_000_000,
        net: -1_000_000,
        savingsRate: -20,
      },
      {
        month: "2026-12",
        income: 2_000_000,
        expense: 0,
        net: 2_000_000,
        savingsRate: 100,
      },
    ]);
    expect(r.rows.map((x) => x.cumulative)).toEqual([
      2_000_000, 1_000_000, 3_000_000,
    ]);
    expect(r.totals).toEqual({
      income: 12_000_000,
      expense: 9_000_000,
      net: 3_000_000,
      savingsRate: 25,
    });
    expect(r.average).toEqual({
      income: 4_000_000,
      expense: 3_000_000,
      net: 1_000_000,
    });
    expect(r.deficitMonths).toBe(1);
  });
});

describe("top de gastos", () => {
  const row = (
    id: string,
    amount: number,
    currency: "COP" | "USD",
    date: string,
  ): ExpenseRow => ({
    id,
    date,
    amount,
    currency,
    note: null,
    category: null,
    account: "Cuenta",
  });

  it("convierte USD, ordena por monto en COP, calcula el % y limita", () => {
    const r = rankTopExpenses(
      [
        row("a", 300_000, "COP", "2026-12-01"),
        row("b", 100, "USD", "2026-11-10"),
        row("c", 50_000, "COP", "2026-12-02"),
      ],
      [{ date: "2026-11-01", rate: 4_000 }],
      "2026-12-15",
      1_000_000,
      2,
    );
    expect(r.items.map((x) => [x.id, x.amountCop, x.share])).toEqual([
      ["b", 400_000, 40],
      ["a", 300_000, 30],
    ]);
    expect(r.missingRate).toBe(false);
  });

  it("USD sin TRM se omite y se avisa", () => {
    const r = rankTopExpenses(
      [row("b", 100, "USD", "2026-11-10")],
      [],
      "2026-12-15",
      0,
    );
    expect(r).toEqual({ items: [], missingRate: true });
  });
});
