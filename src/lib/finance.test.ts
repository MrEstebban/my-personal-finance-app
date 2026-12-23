import { describe, expect, it } from "vitest";
import {
  compoundInterest,
  dailyRateFromEa,
  eaFromDailyRate,
  eaFromMonthlyPct,
  impliedEa,
  monthlyRateFromEa,
} from "./finance";

describe("finance", () => {
  it("convierte E.A. a diaria y de vuelta", () => {
    const daily = dailyRateFromEa(9.25);
    expect(eaFromDailyRate(daily)).toBeCloseTo(9.25, 10);
  });

  it("un año completo a 10 % E.A. rinde 10 %", () => {
    expect(compoundInterest(1_000_000, 10, 365)).toBeCloseTo(100_000, 6);
  });

  it("CDT a 90 días al 12 % E.A.", () => {
    // 10.000.000 × (1,12^(90/365) − 1) ≈ 283.381,57
    expect(compoundInterest(10_000_000, 12, 90)).toBeCloseTo(283_381.57, 1);
  });

  it("E.A. implícita entre dos saldos", () => {
    expect(impliedEa(100, 110, 365)).toBeCloseTo(10, 8);
    expect(impliedEa(0, 110, 365)).toBeNull();
  });
});

describe("tasa mensual ↔ E.A.", () => {
  it("2 % mensual ≈ 26,82 % E.A. y de vuelta", () => {
    expect(eaFromMonthlyPct(2)).toBeCloseTo(26.8242, 4);
    expect(monthlyRateFromEa(eaFromMonthlyPct(2))).toBeCloseTo(0.02, 12);
    expect(eaFromMonthlyPct(0)).toBe(0);
  });
});
