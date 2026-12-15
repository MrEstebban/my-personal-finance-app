import { describe, expect, it } from "vitest";
import { buildNetWorthHistory, type HistoryAccount } from "./net-worth-history";

const accounts: HistoryAccount[] = [
  {
    id: "bank",
    type: "BANK",
    currency: "COP",
    openingBalance: 1_000_000,
    openingDate: "2026-09-15",
  },
  {
    id: "pocket",
    type: "POCKET",
    currency: "COP",
    openingBalance: 0,
    openingDate: "2026-01-01",
  },
  {
    id: "broker",
    type: "BROKERAGE",
    currency: "USD",
    openingBalance: 0,
    openingDate: "2026-11-01",
  },
];
const monthlyDeltas = [
  { accountId: "bank", month: "2026-08", delta: 100 }, // antes del rango: va a la base
  { accountId: "bank", month: "2026-10", delta: -200_000 },
  { accountId: "pocket", month: "2026-10", delta: 200_000 },
  { accountId: "bank", month: "2026-11", delta: 3_000_000 },
  { accountId: "bank", month: "2026-11", delta: -400_000 },
  { accountId: "broker", month: "2026-11", delta: 100 },
  { accountId: "bank", month: "2027-01", delta: 5 }, // después del rango: se ignora
];
const positions = new Map([
  ["2026-11-30", new Map([["broker", 60]])],
  ["2026-12-14", new Map([["broker", 70]])],
]);
const months = ["2026-09", "2026-10", "2026-11", "2026-12"];
const today = "2026-12-14";

describe("patrimonio mes a mes", () => {
  it("acumula movimientos, respeta la apertura y valora las inversiones al corte", () => {
    const points = buildNetWorthHistory({
      accounts,
      monthlyDeltas,
      positions,
      rates: [{ date: "2026-11-20", rate: 4_000 }],
      months,
      today,
    });
    expect(
      points.map((p) => [p.month, p.date, p.total, p.missingRate]),
    ).toEqual([
      ["2026-09", "2026-09-30", 1_000_100, false],
      ["2026-10", "2026-10-31", 1_000_100, false],
      ["2026-11", "2026-11-30", 4_240_100, false],
      ["2026-12", "2026-12-14", 4_280_100, false],
    ]);
    expect(points[1].byType).toEqual({ BANK: 800_100, POCKET: 200_000 });
    expect(points[2].byType.BROKERAGE).toBe(640_000);
  });

  it("sin TRM omite lo que está en USD y marca el mes", () => {
    const points = buildNetWorthHistory({
      accounts,
      monthlyDeltas,
      positions,
      rates: [],
      months,
      today,
    });
    expect(points[2]).toMatchObject({ total: 3_600_100, missingRate: true });
    expect(points[0].missingRate).toBe(false);
  });

  it("la TRM es la vigente en cada corte", () => {
    const points = buildNetWorthHistory({
      accounts,
      monthlyDeltas,
      positions,
      rates: [
        { date: "2026-11-20", rate: 4_000 },
        { date: "2026-12-10", rate: 3_900 },
      ],
      months,
      today,
    });
    expect(points[2].byType.BROKERAGE).toBe(640_000);
    expect(points[3].byType.BROKERAGE).toBe(663_000);
  });

  it("sin meses no hay puntos", () => {
    expect(
      buildNetWorthHistory({
        accounts,
        monthlyDeltas,
        positions,
        rates: [],
        months: [],
        today,
      }),
    ).toEqual([]);
  });
});
