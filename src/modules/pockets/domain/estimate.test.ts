import { describe, expect, it } from "vitest";
import { compoundInterest, dailyRateFromEa } from "@/lib/finance";
import { estimateAccruedYield, estimatePocket, rateOn } from "./estimate";

const RATES = [
  { effectiveFrom: "2026-01-01", rateEa: 10 },
  { effectiveFrom: "2026-03-01", rateEa: 9 },
  { effectiveFrom: "2026-02-01", rateEa: 9.5 },
];

describe("rateOn", () => {
  it("devuelve la tasa de mayor effectiveFrom <= fecha (sin importar el orden)", () => {
    expect(rateOn(RATES, "2026-01-15")).toBe(10);
    expect(rateOn(RATES, "2026-02-01")).toBe(9.5);
    expect(rateOn(RATES, "2026-02-28")).toBe(9.5);
    expect(rateOn(RATES, "2026-12-31")).toBe(9);
  });

  it("null antes de la primera tasa o sin tasas", () => {
    expect(rateOn(RATES, "2025-12-31")).toBeNull();
    expect(rateOn([], "2026-01-01")).toBeNull();
  });
});

describe("estimateAccruedYield", () => {
  it("365 días a tasa constante ≈ la tasa E.A.", () => {
    const r = estimateAccruedYield({
      fromDate: "2025-01-01",
      startBalance: 1_000_000,
      events: [],
      rates: [{ effectiveFrom: "2020-01-01", rateEa: 10 }],
      until: "2026-01-01",
    });
    expect(r.days).toBe(365);
    expect(r.accrued).toBeCloseTo(100_000, 1);
    expect(r.endBalance).toBeCloseTo(1_100_000, 1);
  });

  it("coincide con compoundInterest a tasa constante", () => {
    const r = estimateAccruedYield({
      fromDate: "2026-01-01",
      startBalance: 5_000_000,
      events: [],
      rates: [{ effectiveFrom: "2026-01-01", rateEa: 8.25 }],
      until: "2026-01-31",
    });
    expect(r.accrued).toBeCloseTo(compoundInterest(5_000_000, 8.25, 30), 1);
  });

  it("aplica el cambio de tasa a mitad del período", () => {
    // 31 días al 10 % (enero) y 10 días al 9,5 % (febrero)
    const r = estimateAccruedYield({
      fromDate: "2026-01-01",
      startBalance: 1_000_000,
      events: [],
      rates: RATES,
      until: "2026-02-11",
    });
    const expected = 1_000_000 * (Math.pow(1.1, 31 / 365) * Math.pow(1.095, 10 / 365) - 1);
    expect(r.days).toBe(41);
    expect(r.accrued).toBeCloseTo(expected, 1);
    expect(r.byMonth.map((m) => m.month)).toEqual(["2026-01", "2026-02"]);
    expect(r.byMonth.reduce((s, m) => s + m.accrued, 0)).toBeCloseTo(r.accrued, 1);
  });

  it("un depósito a mitad del período rinde desde su fecha", () => {
    const rates = [{ effectiveFrom: "2026-01-01", rateEa: 12 }];
    const r = estimateAccruedYield({
      fromDate: "2026-01-01",
      startBalance: 1_000_000,
      events: [{ date: "2026-01-11", delta: 2_000_000 }],
      rates,
      until: "2026-01-21",
    });
    // 1M durante 20 días + 2M durante 10 días (sobre el interés compuesto acumulado)
    const expected = 1_000_000 * (Math.pow(1.12, 20 / 365) - 1) + 2_000_000 * (Math.pow(1.12, 10 / 365) - 1);
    expect(r.accrued).toBeCloseTo(expected, 1);
    expect(r.endBalance).toBeCloseTo(3_000_000 + expected, 1);
  });

  it("ignora eventos en fromDate o desde until (ya incluidos o aún sin rendir)", () => {
    const base = {
      fromDate: "2026-01-01",
      startBalance: 1_000_000,
      rates: [{ effectiveFrom: "2026-01-01", rateEa: 10 }],
      until: "2026-01-11",
    };
    const plain = estimateAccruedYield({ ...base, events: [] });
    const withEdges = estimateAccruedYield({
      ...base,
      events: [
        { date: "2026-01-01", delta: 500_000 },
        { date: "2026-01-11", delta: 500_000 },
      ],
    });
    expect(withEdges.accrued).toBe(plain.accrued);
  });

  it("saldo cero o negativo no genera interés", () => {
    const rates = [{ effectiveFrom: "2026-01-01", rateEa: 10 }];
    expect(
      estimateAccruedYield({ fromDate: "2026-01-01", startBalance: 0, events: [], rates, until: "2026-06-01" }).accrued,
    ).toBe(0);
    expect(
      estimateAccruedYield({ fromDate: "2026-01-01", startBalance: -100, events: [], rates, until: "2026-06-01" })
        .accrued,
    ).toBe(0);
  });

  it("sin tasa vigente no causa interés; until <= fromDate da 0 días", () => {
    const r = estimateAccruedYield({
      fromDate: "2025-12-30",
      startBalance: 1_000_000,
      events: [],
      rates: [{ effectiveFrom: "2026-01-01", rateEa: 10 }],
      until: "2026-01-02",
    });
    // Solo el 1 de enero tiene tasa
    expect(r.accrued).toBeCloseTo(1_000_000 * dailyRateFromEa(10), 2);
    expect(
      estimateAccruedYield({ fromDate: "2026-01-05", startBalance: 1, events: [], rates: [], until: "2026-01-01" })
        .days,
    ).toBe(0);
  });
});

describe("estimatePocket", () => {
  const rates = [{ effectiveFrom: "2026-01-01", rateEa: 10 }];

  it("sin rendimientos registrados, estima desde la apertura", () => {
    const r = estimatePocket({
      openingDate: "2026-01-01",
      openingBalance: 0,
      movements: [{ date: "2026-01-01", delta: 1_000_000, isYield: false }],
      rates,
      today: "2026-01-31",
    });
    expect(r.balance).toBe(1_000_000);
    expect(r.baselineDate).toBe("2026-01-01");
    expect(r.accruedYield).toBeCloseTo(compoundInterest(1_000_000, 10, 30), 1);
    expect(r.estimatedBalance).toBeCloseTo(1_000_000 + r.accruedYield, 2);
  });

  it("la línea base es el último YIELD registrado", () => {
    const r = estimatePocket({
      openingDate: "2026-01-01",
      openingBalance: 1_000_000,
      movements: [
        { date: "2026-01-31", delta: 7_900, isYield: true },
        { date: "2026-02-10", delta: 500_000, isYield: false },
      ],
      rates,
      today: "2026-02-20",
    });
    expect(r.baselineDate).toBe("2026-01-31");
    expect(r.balance).toBe(1_507_900);
    const expected = 1_007_900 * (Math.pow(1.1, 20 / 365) - 1) + 500_000 * (Math.pow(1.1, 10 / 365) - 1);
    expect(r.accruedYield).toBeCloseTo(expected, 1);
  });

  it("ignora movimientos futuros y cajitas aún no abiertas", () => {
    const future = estimatePocket({
      openingDate: "2027-01-01",
      openingBalance: 1_000_000,
      movements: [],
      rates,
      today: "2026-12-01",
    });
    expect(future).toMatchObject({ balance: 0, accruedYield: 0, estimatedBalance: 0 });

    const r = estimatePocket({
      openingDate: "2026-01-01",
      openingBalance: 100,
      movements: [{ date: "2026-12-31", delta: 1_000, isYield: false }],
      rates,
      today: "2026-01-01",
    });
    expect(r.balance).toBe(100);
    expect(r.accruedYield).toBe(0);
  });
});
