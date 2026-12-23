import { describe, expect, it } from "vitest";
import { ACCOUNT_TYPE_LABELS } from "@/modules/transactions/domain/ledger";
import { buildNetWorth, type NetWorthItem } from "./net-worth";

const bancolombia = { id: "bc", name: "Bancolombia", color: "#fdda24" };
const nu = { id: "nu", name: "Nu", color: "#820ad1" };
const trii = { id: "trii", name: "Trii", color: null };

const items: NetWorthItem[] = [
  {
    accountId: "a",
    type: "BANK",
    currency: "COP",
    institution: bancolombia,
    value: 5_000_000,
  },
  {
    accountId: "b",
    type: "POCKET",
    currency: "COP",
    institution: nu,
    value: 2_000_000,
  },
  {
    accountId: "c",
    type: "CDT",
    currency: "COP",
    institution: bancolombia,
    value: 10_000_000,
  },
  {
    accountId: "d",
    type: "CASH",
    currency: "COP",
    institution: null,
    value: 200_000,
  },
  {
    accountId: "e",
    type: "BROKERAGE",
    currency: "USD",
    institution: trii,
    value: 700,
  },
  {
    accountId: "f",
    type: "WALLET",
    currency: "COP",
    institution: null,
    value: 0,
  },
];

describe("patrimonio", () => {
  it("suma en COP con la TRM y agrupa por tipo y por entidad", () => {
    const nw = buildNetWorth(items, 4_000, ACCOUNT_TYPE_LABELS);
    expect(nw.total).toBe(20_000_000);
    expect(nw.missingRate).toBe(false);
    expect(nw.byType.map((t) => [t.name, t.value, t.pct])).toEqual([
      ["CDT", 10_000_000, 50],
      ["Cuenta bancaria", 5_000_000, 25],
      ["Inversiones", 2_800_000, 14],
      ["Cajita", 2_000_000, 10],
      ["Efectivo", 200_000, 1],
    ]);
    expect(nw.byInstitution.map((i) => [i.name, i.value, i.pct])).toEqual([
      ["Bancolombia", 15_000_000, 75],
      ["Trii", 2_800_000, 14],
      ["Nu", 2_000_000, 10],
      ["Sin entidad", 200_000, 1],
    ]);
  });

  it("las cuentas en 0 no aparecen en la distribución", () => {
    const nw = buildNetWorth(items, 4_000, ACCOUNT_TYPE_LABELS);
    expect(nw.byType.some((t) => t.type === "WALLET")).toBe(false);
  });

  it("sin TRM omite lo que está en USD y avisa", () => {
    const nw = buildNetWorth(items, null, ACCOUNT_TYPE_LABELS);
    expect(nw.total).toBe(17_200_000);
    expect(nw.missingRate).toBe(true);
    expect(nw.byType.some((t) => t.type === "BROKERAGE")).toBe(false);
  });

  it("un saldo negativo resta del total pero no entra en la base de los porcentajes", () => {
    const nw = buildNetWorth(
      [
        {
          accountId: "a",
          type: "BANK",
          currency: "COP",
          institution: null,
          value: 1_000_000,
        },
        {
          accountId: "b",
          type: "CASH",
          currency: "COP",
          institution: null,
          value: -200_000,
        },
      ],
      null,
      ACCOUNT_TYPE_LABELS,
    );
    expect(nw.total).toBe(800_000);
    expect(nw.assets).toBe(1_000_000);
    expect(nw.byType.find((t) => t.type === "BANK")?.pct).toBe(100);
  });
});

describe("buildNetWorth con tarjetas de crédito", () => {
  const withCard: NetWorthItem[] = [
    { accountId: "bank", type: "BANK", currency: "COP", institution: bancolombia, value: 3_000_000 },
    { accountId: "card", type: "CREDIT_CARD", currency: "COP", institution: bancolombia, value: -800_000 },
    { accountId: "nu-card", type: "CREDIT_CARD", currency: "COP", institution: nu, value: 50_000 },
  ];

  it("la deuda resta del total y se reporta como pasivo (un saldo a favor la reduce)", () => {
    const nw = buildNetWorth(withCard, null, ACCOUNT_TYPE_LABELS);
    expect(nw.total).toBe(3_000_000 - 800_000 + 50_000);
    expect(nw.liabilities).toBe(750_000);
    expect(nw.assets).toBe(3_000_000);
  });

  it("la deuda no achica la entidad del banco en la distribución por entidad", () => {
    const nw = buildNetWorth(withCard, null, ACCOUNT_TYPE_LABELS);
    expect(nw.byInstitution).toEqual([
      { key: "bc", name: "Bancolombia", color: "#fdda24", value: 3_000_000, pct: 100 },
    ]);
  });

  it("por tipo, las tarjetas quedan con su valor neto negativo (cuadra con el historial)", () => {
    const nw = buildNetWorth(withCard, null, ACCOUNT_TYPE_LABELS);
    expect(nw.byType.find((t) => t.type === "CREDIT_CARD")?.value).toBe(-750_000);
    expect(nw.byType.reduce((s, t) => s + t.value, 0)).toBe(nw.total);
  });

  it("sin tarjetas no hay pasivos", () => {
    expect(buildNetWorth(items, 4000, ACCOUNT_TYPE_LABELS).liabilities).toBe(0);
  });
});

describe("buildNetWorth con préstamos entre personas (D-31)", () => {
  const withLoans: NetWorthItem[] = [
    { accountId: "bank", type: "BANK", currency: "COP", institution: bancolombia, value: 3_000_000 },
    { accountId: "juan", type: "LOAN_RECEIVABLE", currency: "COP", institution: null, value: 500_000 },
    { accountId: "mama", type: "LOAN_PAYABLE", currency: "COP", institution: null, value: -1_200_000 },
    { accountId: "card", type: "CREDIT_CARD", currency: "COP", institution: bancolombia, value: -300_000 },
  ];

  it("lo que me deben es un activo; lo que debo, un pasivo junto con las tarjetas", () => {
    const nw = buildNetWorth(withLoans, null, ACCOUNT_TYPE_LABELS);
    expect(nw.total).toBe(3_000_000 + 500_000 - 1_200_000 - 300_000);
    expect(nw.assets).toBe(3_500_000);
    expect(nw.liabilities).toBe(1_500_000);
    expect(nw.byType.find((t) => t.type === "LOAN_RECEIVABLE")).toMatchObject({
      name: "Préstamo que me deben",
      value: 500_000,
    });
    expect(nw.byType.find((t) => t.type === "LOAN_PAYABLE")?.value).toBe(-1_200_000);
  });

  it("lo que debo no entra en la distribución por entidad; lo que me deben va en su propio grupo", () => {
    const cash: NetWorthItem = { accountId: "cash", type: "CASH", currency: "COP", institution: null, value: 200_000 };
    const nw = buildNetWorth([...withLoans, cash], null, ACCOUNT_TYPE_LABELS);
    expect(nw.byInstitution.map((i) => [i.name, i.value])).toEqual([
      ["Bancolombia", 3_000_000],
      ["Préstamos que me deben", 500_000],
      ["Sin entidad", 200_000],
    ]);
    // Los porcentajes suman 100 (los pasivos no reparten patrimonio).
    expect(nw.byInstitution.reduce((s, i) => s + i.pct, 0)).toBeCloseTo(100, 0);
  });
});
