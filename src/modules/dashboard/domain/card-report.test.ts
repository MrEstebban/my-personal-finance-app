import { describe, expect, it } from "vitest";
import { cardSeries, monthlyByCard, monthlyDebt, OTHER_CARDS_KEY, type ReportCard } from "./card-report";

const cards: ReportCard[] = [
  { id: "visa", name: "Visa", kind: "CREDIT" },
  { id: "master", name: "Master", kind: "CREDIT" },
  { id: "debito", name: "Débito", kind: "DEBIT" },
];
const months = ["2026-10", "2026-11", "2026-12"];
const today = "2026-12-16";

describe("cardSeries", () => {
  it("cada tarjeta conserva su lugar (y su color) en el orden dado", () => {
    const { series, keyOf } = cardSeries(cards);
    expect(series).toEqual([
      { key: "visa", name: "Visa", colorIndex: 0 },
      { key: "master", name: "Master", colorIndex: 1 },
      { key: "debito", name: "Débito", colorIndex: 2 },
    ]);
    expect(keyOf.get("debito")).toBe("debito");
  });

  it("más tarjetas que colores: las últimas van en «Otras», sin repetir color", () => {
    const { series, keyOf } = cardSeries(cards, 2);
    expect(series.map((s) => [s.key, s.colorIndex])).toEqual([
      ["visa", 0],
      ["master", 1],
      [OTHER_CARDS_KEY, null],
    ]);
    expect(keyOf.get("debito")).toBe(OTHER_CARDS_KEY);
  });
});

describe("monthlyByCard", () => {
  const { keyOf } = cardSeries(cards, 2);

  it("suma por mes y tarjeta, agrupa «Otras» y rellena los meses sin gasto", () => {
    const { points, missingRate } = monthlyByCard({
      rows: [
        { cardId: "visa", month: "2026-11", currency: "COP", total: 100_000 },
        { cardId: "debito", month: "2026-11", currency: "COP", total: 30_000 },
        { cardId: "master", month: "2026-12", currency: "COP", total: 50_000 },
      ],
      keyOf,
      months,
      rates: [],
      today,
    });
    expect(points).toEqual([
      { month: "2026-10", values: {}, total: 0 },
      { month: "2026-11", values: { visa: 100_000, otras: 30_000 }, total: 130_000 },
      { month: "2026-12", values: { master: 50_000 }, total: 50_000 },
    ]);
    expect(missingRate).toBe(false);
  });

  it("convierte USD con la TRM del cierre del mes; sin TRM lo omite y avisa", () => {
    const rows = [{ cardId: "visa", month: "2026-11", currency: "USD" as const, total: 10 }];
    const withRate = monthlyByCard({ rows, keyOf, months, rates: [{ date: "2026-11-01", rate: 4000 }], today });
    expect(withRate.points[1].values.visa).toBe(40_000);
    const without = monthlyByCard({ rows, keyOf, months, rates: [], today });
    expect([without.points[1].total, without.missingRate]).toEqual([0, true]);
  });

  it("ignora meses fuera del rango y tarjetas desconocidas", () => {
    const { points } = monthlyByCard({
      rows: [
        { cardId: "visa", month: "2026-09", currency: "COP", total: 1 },
        { cardId: "otra", month: "2026-10", currency: "COP", total: 1 },
      ],
      keyOf,
      months,
      rates: [],
      today,
    });
    expect(points.every((p) => p.total === 0)).toBe(true);
  });
});

describe("monthlyDebt", () => {
  const { keyOf } = cardSeries(cards);
  const accounts = [
    { cardId: "visa", accountId: "acc-visa", openingBalance: -200_000, openingDate: "2026-09-01" },
    { cardId: "master", accountId: "acc-master", openingBalance: 0, openingDate: "2026-11-10" },
  ];

  it("acumula saldo inicial y movimientos (también los de antes del rango) y cuenta la deuda de cada mes", () => {
    const points = monthlyDebt({
      accounts,
      monthlyDeltas: [
        { accountId: "acc-visa", month: "2026-09", delta: -50_000 },
        { accountId: "acc-visa", month: "2026-11", delta: -100_000 },
        { accountId: "acc-visa", month: "2026-12", delta: 350_000 },
        { accountId: "acc-master", month: "2026-11", delta: -80_000 },
        { accountId: "banco", month: "2026-11", delta: 999 },
      ],
      keyOf,
      months,
      today,
    });
    expect(points).toEqual([
      { month: "2026-10", values: { visa: 250_000, master: 0 }, total: 250_000 },
      { month: "2026-11", values: { visa: 350_000, master: 80_000 }, total: 430_000 },
      // Pagó de más la Visa: saldo a favor, deuda 0.
      { month: "2026-12", values: { visa: 0, master: 80_000 }, total: 80_000 },
    ]);
  });

  it("antes de abrir la tarjeta su saldo inicial no cuenta", () => {
    const [october] = monthlyDebt({
      accounts: [{ cardId: "visa", accountId: "acc-visa", openingBalance: -500_000, openingDate: "2026-11-05" }],
      monthlyDeltas: [],
      keyOf,
      months,
      today,
    });
    expect(october.total).toBe(0);
  });

  it("sin meses no hay puntos", () => {
    expect(monthlyDebt({ accounts, monthlyDeltas: [], keyOf, months: [], today })).toEqual([]);
  });
});
