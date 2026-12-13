import { describe, expect, it } from "vitest";
import { monthlyBalanceSeries, monthlyRateSeries } from "./series";

describe("monthlyBalanceSeries", () => {
  it("acumula el saldo inicial y los movimientos mes a mes, incluidos meses sin movimientos", () => {
    expect(
      monthlyBalanceSeries({
        openingDate: "2026-09-15",
        openingBalance: 1_000_000,
        monthlyDeltas: [
          { month: "2026-09", delta: 200_000 },
          { month: "2026-11", delta: -50_000 },
          { month: "2026-11", delta: 10_000 },
        ],
        endMonth: "2026-12",
      }),
    ).toEqual([
      { month: "2026-09", balance: 1_200_000 },
      { month: "2026-10", balance: 1_200_000 },
      { month: "2026-11", balance: 1_160_000 },
      { month: "2026-12", balance: 1_160_000 },
    ]);
  });

  it("empieza en el primer mes con actividad aunque sea anterior a la apertura", () => {
    const series = monthlyBalanceSeries({
      openingDate: "2026-11-01",
      openingBalance: 500,
      monthlyDeltas: [{ month: "2026-10", delta: 100 }],
      endMonth: "2026-11",
    });
    expect(series).toEqual([
      { month: "2026-10", balance: 100 },
      { month: "2026-11", balance: 600 },
    ]);
  });

  it("devuelve vacío si toda la actividad es posterior al mes final", () => {
    expect(
      monthlyBalanceSeries({ openingDate: "2027-01-10", openingBalance: 100, monthlyDeltas: [], endMonth: "2026-12" }),
    ).toEqual([]);
  });
});

describe("monthlyRateSeries", () => {
  const rates = [
    { effectiveFrom: "2026-10-01", rateEa: 9.25 },
    { effectiveFrom: "2026-11-20", rateEa: 8.75 },
    { effectiveFrom: "2026-12-20", rateEa: 8.5 },
  ];

  it("toma la tasa vigente al cierre de cada mes (o hoy en el mes en curso)", () => {
    expect(monthlyRateSeries(rates, "2026-12", "2026-12-13")).toEqual([
      { month: "2026-10", rateEa: 9.25 },
      { month: "2026-11", rateEa: 8.75 },
      // La tasa del 20 de diciembre aún no está vigente el 13.
      { month: "2026-12", rateEa: 8.75 },
    ]);
  });

  it("sin tasas no hay serie", () => {
    expect(monthlyRateSeries([], "2026-12", "2026-12-13")).toEqual([]);
  });
});
