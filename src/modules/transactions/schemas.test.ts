import { describe, expect, it } from "vitest";
import { transactionFiltersSchema } from "./schemas";

describe("transactionFiltersSchema", () => {
  it("interpreta los filtros de la URL", () => {
    const f = transactionFiltersSchema.parse({
      from: "2026-12-01",
      to: "2026-12-31",
      types: "INCOME,EXPENSE",
      accounts: "a1,a2",
      source: "TELEGRAM",
      min: "1000",
      q: " almuerzo ",
      page: "2",
    });
    expect(f).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-31",
      types: ["INCOME", "EXPENSE"],
      accounts: ["a1", "a2"],
      categories: [],
      source: "TELEGRAM",
      min: 1000,
      q: "almuerzo",
      page: 2,
    });
  });

  it("ignora valores inválidos en lugar de fallar", () => {
    const f = transactionFiltersSchema.parse({
      from: "13/12/2026",
      types: "FOO,EXPENSE,",
      source: "EMAIL",
      min: "-5",
      max: "abc",
      q: "x".repeat(101),
      page: "0",
    });
    expect(f).toEqual({
      from: undefined,
      to: undefined,
      types: ["EXPENSE"],
      accounts: [],
      categories: [],
      cards: [],
      institution: undefined,
      source: undefined,
      min: undefined,
      max: undefined,
      q: undefined,
      page: 1,
    });
  });

  it("sin parámetros no filtra nada", () => {
    expect(transactionFiltersSchema.parse({})).toMatchObject({ types: [], accounts: [], page: 1 });
  });
});
