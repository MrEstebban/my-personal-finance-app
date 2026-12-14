import { describe, expect, it } from "vitest";
import {
  buildCashflow,
  conversionDate,
  rankCategoryExpenses,
  savingsRate,
  type FlowRow,
} from "./cashflow";

describe("tasa de ahorro", () => {
  it("porcentaje del ingreso que no se gastó, con un decimal", () => {
    expect(savingsRate(6_000_000, 4_500_000)).toBe(25);
    expect(savingsRate(3_000_000, 1_000_000)).toBe(66.7);
    expect(savingsRate(1_000_000, 1_500_000)).toBe(-50);
  });
  it("sin ingresos no hay tasa", () => {
    expect(savingsRate(0, 200_000)).toBeNull();
  });
});

describe("fecha de conversión", () => {
  it("último día del mes, o hoy si el mes no ha terminado", () => {
    expect(conversionDate("2026-11", "2026-12-14")).toBe("2026-11-30");
    expect(conversionDate("2026-12", "2026-12-14")).toBe("2026-12-14");
  });
});

describe("flujo de caja mensual", () => {
  const months = ["2026-10", "2026-11", "2026-12"];
  const rates = [
    { date: "2026-10-15", rate: 4_000 },
    { date: "2026-11-20", rate: 4_100 },
  ];

  it("suma por mes, convierte USD con la TRM al cierre y rellena meses vacíos", () => {
    const rows: FlowRow[] = [
      { month: "2026-11", type: "INCOME", currency: "COP", total: 6_000_000 },
      { month: "2026-11", type: "EXPENSE", currency: "COP", total: 3_000_000 },
      { month: "2026-11", type: "EXPENSE", currency: "USD", total: 100 },
      { month: "2026-12", type: "INCOME", currency: "COP", total: 1_000_000 },
    ];
    const r = buildCashflow(rows, months, rates, "2026-12-14");
    expect(r.missingRate).toBe(false);
    expect(r.months).toEqual([
      { month: "2026-10", income: 0, expense: 0, net: 0, savingsRate: null },
      {
        month: "2026-11",
        income: 6_000_000,
        expense: 3_410_000,
        net: 2_590_000,
        savingsRate: 43.2,
      },
      {
        month: "2026-12",
        income: 1_000_000,
        expense: 0,
        net: 1_000_000,
        savingsRate: 100,
      },
    ]);
  });

  it("sin TRM para ese mes, omite el monto en USD y avisa", () => {
    const rows: FlowRow[] = [
      { month: "2026-10", type: "EXPENSE", currency: "USD", total: 50 },
      { month: "2026-10", type: "EXPENSE", currency: "COP", total: 200_000 },
    ];
    const r = buildCashflow(
      rows,
      months,
      [{ date: "2026-11-01", rate: 4_000 }],
      "2026-12-14",
    );
    expect(r.missingRate).toBe(true);
    expect(r.months[0].expense).toBe(200_000);
  });

  it("ignora filas fuera del rango pedido", () => {
    const rows: FlowRow[] = [
      { month: "2026-01", type: "INCOME", currency: "COP", total: 5 },
    ];
    expect(
      buildCashflow(rows, months, [], "2026-12-14").months.every(
        (m) => m.income === 0,
      ),
    ).toBe(true);
  });
});

describe("gastos por categoría", () => {
  const categories = new Map([
    ["food", { name: "Mercado", color: "#1BAF7A", icon: "shopping-cart" }],
    ["fun", { name: "Restaurantes", color: null, icon: null }],
  ]);

  it("ordena de mayor a menor, con porcentaje y 'Sin categoría'", () => {
    const r = rankCategoryExpenses(
      [
        { categoryId: "fun", currency: "COP", total: 100_000 },
        { categoryId: "food", currency: "COP", total: 250_000 },
        { categoryId: "food", currency: "USD", total: 25 },
        { categoryId: null, currency: "COP", total: 50_000 },
      ],
      categories,
      4_000,
    );
    expect(r.total).toBe(500_000);
    expect(r.missingRate).toBe(false);
    expect(r.items.map((i) => [i.name, i.total, i.pct])).toEqual([
      ["Mercado", 350_000, 70],
      ["Restaurantes", 100_000, 20],
      ["Sin categoría", 50_000, 10],
    ]);
  });

  it("categoría desconocida cuenta como 'Sin categoría'; USD sin TRM se omite", () => {
    const r = rankCategoryExpenses(
      [
        { categoryId: "borrada", currency: "COP", total: 10_000 },
        { categoryId: "food", currency: "USD", total: 5 },
      ],
      categories,
      null,
    );
    expect(r.missingRate).toBe(true);
    expect(r.items).toEqual([
      {
        categoryId: null,
        name: "Sin categoría",
        color: null,
        icon: null,
        total: 10_000,
        pct: 100,
      },
    ]);
  });

  it("mes sin gastos", () => {
    expect(rankCategoryExpenses([], categories, null)).toEqual({
      items: [],
      total: 0,
      missingRate: false,
    });
  });
});
