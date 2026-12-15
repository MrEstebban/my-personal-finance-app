import { describe, expect, it } from "vitest";
import { goalProgress } from "./goal";
import { monthlyBalanceSeries, monthlyRateSeries } from "./series";

describe("goalProgress", () => {
  it("null sin meta", () => {
    expect(goalProgress({ balance: 100, goalAmount: null, goalDate: null, today: "2026-01-01" })).toBeNull();
  });

  it("calcula avance, faltante y ahorro mensual necesario", () => {
    const g = goalProgress({ balance: 2_500_000, goalAmount: 10_000_000, goalDate: "2026-07-01", today: "2026-01-01" });
    expect(g).toMatchObject({ pct: 25, remaining: 7_500_000, reached: false, daysLeft: 181 });
    // 181 días ≈ 6 meses → 1.250.000 al mes
    expect(g?.monthlyNeeded).toBe(1_250_000);
  });

  it("tope 100 % y sin cuota cuando ya se alcanzó o venció", () => {
    expect(goalProgress({ balance: 12, goalAmount: 10, goalDate: "2026-07-01", today: "2026-01-01" })).toMatchObject({
      pct: 100,
      reached: true,
      monthlyNeeded: null,
    });
    expect(
      goalProgress({ balance: 5, goalAmount: 10, goalDate: "2025-12-01", today: "2026-01-01" })?.monthlyNeeded,
    ).toBeNull();
  });
});

describe("monthlyBalanceSeries", () => {
  it("acumula saldo inicial y movimientos, rellenando meses vacíos", () => {
    const s = monthlyBalanceSeries({
      openingDate: "2026-01-15",
      openingBalance: 1_000,
      monthlyDeltas: [
        { month: "2026-01", delta: 500 },
        { month: "2026-03", delta: -200 },
      ],
      endMonth: "2026-04",
    });
    expect(s).toEqual([
      { month: "2026-01", balance: 1_500 },
      { month: "2026-02", balance: 1_500 },
      { month: "2026-03", balance: 1_300 },
      { month: "2026-04", balance: 1_300 },
    ]);
  });
});

describe("monthlyRateSeries", () => {
  it("toma la tasa vigente al cierre de cada mes", () => {
    const s = monthlyRateSeries(
      [
        { effectiveFrom: "2026-01-10", rateEa: 10 },
        { effectiveFrom: "2026-02-15", rateEa: 9 },
      ],
      "2026-03",
      "2026-03-05",
    );
    expect(s).toEqual([
      { month: "2026-01", rateEa: 10 },
      { month: "2026-02", rateEa: 9 },
      { month: "2026-03", rateEa: 9 },
    ]);
  });
});
