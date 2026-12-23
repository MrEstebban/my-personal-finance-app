import { describe, expect, it } from "vitest";
import { summarizeProductYields, weightedRate, type ProductYield } from "./product-yields";

const p = (over: Partial<ProductYield> & Pick<ProductYield, "id" | "kind">): ProductYield => ({
  name: over.id,
  institution: null,
  active: true,
  balance: 0,
  rateEa: null,
  registeredYield: 0,
  pendingYield: 0,
  ...over,
});

const products: ProductYield[] = [
  p({
    id: "viaje",
    kind: "POCKET",
    balance: 1_000_000,
    rateEa: 9.25,
    registeredYield: 14_000,
    pendingYield: 500,
  }),
  p({
    id: "emerg",
    kind: "POCKET",
    balance: 3_000_000,
    rateEa: 8,
    registeredYield: 20_000,
    pendingYield: 1_000,
  }),
  p({
    id: "cdt1",
    kind: "CDT",
    balance: 10_000_000,
    rateEa: 12,
    pendingYield: 150_000,
  }),
  p({
    id: "cdt-viejo",
    kind: "CDT",
    active: false,
    balance: 0,
    rateEa: 11,
    registeredYield: 272_047,
  }),
  p({
    id: "fic",
    kind: "FUND",
    balance: 2_000_000,
    rateEa: 7.5,
    registeredYield: 30_000,
  }),
  p({ id: "fic-nuevo", kind: "FUND", balance: 500_000, rateEa: null }),
];

describe("tasa promedio ponderada", () => {
  it("pondera por saldo e ignora los que no tienen tasa o saldo", () => {
    expect(
      weightedRate([
        { balance: 1_000_000, rateEa: 9.25 },
        { balance: 3_000_000, rateEa: 8 },
      ]),
    ).toBe(8.31);
    expect(
      weightedRate([
        { balance: 0, rateEa: 20 },
        { balance: 100, rateEa: null },
      ]),
    ).toBeNull();
  });
});

describe("rentabilidad por producto", () => {
  const r = summarizeProductYields(products);

  it("activos de mayor a menor E.A. (sin tasa al final) y cerrados aparte", () => {
    expect(r.active.map((x) => x.id)).toEqual(["cdt1", "viaje", "emerg", "fic", "fic-nuevo"]);
    expect(r.closed.map((x) => x.id)).toEqual(["cdt-viejo"]);
  });

  it("resumen por tipo: saldo y tasa de los activos; rendimientos incluyen los cerrados", () => {
    expect(r.byKind).toEqual([
      {
        kind: "POCKET",
        label: "Cajitas",
        count: 2,
        balance: 4_000_000,
        weightedRate: 8.31,
        registeredYield: 34_000,
        pendingYield: 1_500,
      },
      {
        kind: "CDT",
        label: "CDTs",
        count: 1,
        balance: 10_000_000,
        weightedRate: 12,
        registeredYield: 272_047,
        pendingYield: 150_000,
      },
      {
        kind: "FUND",
        label: "Fondos",
        count: 2,
        balance: 2_500_000,
        weightedRate: 7.5,
        registeredYield: 30_000,
        pendingYield: 0,
      },
    ]);
  });

  it("totales", () => {
    // (1M·9,25 + 3M·8 + 10M·12 + 2M·7,5) / 16M = 168,25 / 16 = 10,52 (fic-nuevo sin tasa no pesa)
    expect(r.totals).toEqual({
      balance: 16_500_000,
      weightedRate: 10.52,
      registeredYield: 336_047,
      pendingYield: 151_500,
    });
  });

  it("sin productos", () => {
    expect(summarizeProductYields([]).totals).toEqual({
      balance: 0,
      weightedRate: null,
      registeredYield: 0,
      pendingYield: 0,
    });
  });
});

describe("rentabilidad con préstamos que me deben (paso 19.6)", () => {
  it("los préstamos con interés salen como un tipo más; sin ellos no aparece el tipo", () => {
    const juan: ProductYield = {
      id: "juan",
      name: "Préstamo a Juan",
      kind: "LOAN",
      institution: null,
      active: true,
      balance: 600_000,
      rateEa: 26.82,
      registeredYield: 52_000,
      pendingYield: 12_000,
    };
    const r = summarizeProductYields([...products, juan]);
    expect(r.byKind.map((k) => k.kind)).toEqual(["POCKET", "CDT", "FUND", "LOAN"]);
    expect(r.byKind.at(-1)).toMatchObject({ label: "Préstamos", count: 1, balance: 600_000, weightedRate: 26.82 });
    expect(r.active[0].id).toBe("juan");
    expect(summarizeProductYields(products).byKind.map((k) => k.kind)).toEqual(["POCKET", "CDT", "FUND"]);
  });
});
