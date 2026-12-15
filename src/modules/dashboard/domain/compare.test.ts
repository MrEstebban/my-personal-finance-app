import { describe, expect, it } from "vitest";
import {
  categoryTotalsInCop,
  compareCategories,
  comparisonPeriods,
} from "./compare";

describe("períodos a comparar", () => {
  it("mes en curso: ambos meses hasta el mismo día", () => {
    const { current, previous } = comparisonPeriods(
      "month",
      "2026-12",
      "2026-12-15",
    );
    expect(current).toEqual({
      from: "2026-12-01",
      to: "2026-12-15",
      label: "Diciembre de 2026 · hasta el 15",
      partial: true,
    });
    expect(previous).toMatchObject({
      from: "2026-11-01",
      to: "2026-11-15",
      label: "Noviembre de 2026 · hasta el 15",
    });
  });

  it("mes en curso el 31: el mes anterior se acota a su último día", () => {
    expect(
      comparisonPeriods("month", "2027-03", "2027-03-31").previous,
    ).toMatchObject({ from: "2027-02-01", to: "2027-02-28" });
  });

  it("mes pasado: meses completos", () => {
    const { current, previous } = comparisonPeriods(
      "month",
      "2026-03",
      "2026-12-15",
    );
    expect(current).toMatchObject({
      from: "2026-03-01",
      to: "2026-03-31",
      label: "Marzo de 2026",
      partial: false,
    });
    expect(previous).toMatchObject({
      from: "2026-02-01",
      to: "2026-02-28",
      label: "Febrero de 2026",
    });
  });

  it("año en curso: hasta hoy contra el mismo tramo del año anterior", () => {
    const { current, previous } = comparisonPeriods(
      "year",
      "2026",
      "2026-12-15",
    );
    expect(current).toMatchObject({
      from: "2026-01-01",
      to: "2026-12-15",
      label: "2026 · hasta el 15/12",
    });
    expect(previous).toMatchObject({
      from: "2025-01-01",
      to: "2025-12-15",
      label: "2025 · hasta el 15/12",
    });
  });

  it("año pasado: años completos", () => {
    const { current, previous } = comparisonPeriods(
      "year",
      "2025",
      "2026-12-15",
    );
    expect(current).toMatchObject({
      from: "2025-01-01",
      to: "2025-12-31",
      label: "2025",
      partial: false,
    });
    expect(previous).toMatchObject({
      from: "2024-01-01",
      to: "2024-12-31",
      label: "2024",
    });
  });
});

describe("totales por categoría en COP", () => {
  it("convierte USD con la TRM al cierre de cada mes y avisa si falta", () => {
    const { totals, missingRate } = categoryTotalsInCop(
      [
        {
          categoryId: "food",
          month: "2026-10",
          currency: "COP",
          total: 100_000,
        },
        { categoryId: "food", month: "2026-11", currency: "USD", total: 10 },
        { categoryId: "fun", month: "2026-09", currency: "USD", total: 5 },
      ],
      [{ date: "2026-10-15", rate: 4_000 }],
      "2026-12-15",
    );
    expect(totals.get("food")).toBe(140_000);
    expect(totals.has("fun")).toBe(false);
    expect(missingRate).toBe(true);
  });
});

describe("comparar categorías", () => {
  const categories = new Map([
    ["food", { name: "Mercado", color: null, icon: null }],
    ["fun", { name: "Restaurantes", color: null, icon: null }],
    ["new", { name: "Gimnasio", color: null, icon: null }],
  ]);

  it("une ambos períodos, calcula diferencias y ordena por el mayor de los dos", () => {
    const r = compareCategories(
      new Map<string | null, number>([
        ["food", 600_000],
        ["new", 90_000],
        ["borrada", 10_000],
      ]),
      new Map<string | null, number>([
        ["food", 500_000],
        ["fun", 200_000],
      ]),
      categories,
    );
    expect(
      r.rows.map((x) => [x.name, x.current, x.previous, x.diff, x.diffPct]),
    ).toEqual([
      ["Mercado", 600_000, 500_000, 100_000, 20],
      ["Restaurantes", 0, 200_000, -200_000, -100],
      ["Gimnasio", 90_000, 0, 90_000, null],
      ["Sin categoría", 10_000, 0, 10_000, null],
    ]);
    expect(r.totals).toEqual({
      current: 700_000,
      previous: 700_000,
      diff: 0,
      diffPct: 0,
    });
  });

  it("sin datos", () => {
    expect(compareCategories(new Map(), new Map(), categories)).toEqual({
      rows: [],
      totals: { current: 0, previous: 0, diff: 0, diffPct: null },
    });
  });
});
