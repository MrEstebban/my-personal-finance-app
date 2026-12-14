import { describe, expect, it } from "vitest";
import { conversionDate, rateAsOf, toCop } from "./convert";

describe("toCop", () => {
  it("COP no se convierte", () => {
    expect(toCop(1000, "COP", null)).toBe(1000);
    expect(toCop(1000, "COP", 4000)).toBe(1000);
  });
  it("USD se multiplica por la TRM", () => {
    expect(toCop(12.5, "USD", 4012.35)).toBe(50154.38);
  });
  it("sin tasa válida devuelve null", () => {
    expect(toCop(10, "USD", null)).toBeNull();
    expect(toCop(10, "USD", 0)).toBeNull();
  });
});

describe("rateAsOf", () => {
  const rates = [
    { date: "2026-03-01", rate: 4100 },
    { date: "2026-01-01", rate: 3900 },
    { date: "2026-02-01", rate: 4000 },
  ];
  it("toma la última tasa ≤ fecha", () => {
    expect(rateAsOf(rates, "2026-02-15")).toBe(4000);
    expect(rateAsOf(rates, "2026-03-01")).toBe(4100);
  });
  it("null si no hay tasa anterior", () => {
    expect(rateAsOf(rates, "2025-12-31")).toBeNull();
    expect(rateAsOf([], "2026-01-01")).toBeNull();
  });
});

describe("fecha de conversión", () => {
  it("último día del mes, o hoy si el mes no ha terminado", () => {
    expect(conversionDate("2026-11", "2026-12-14")).toBe("2026-11-30");
    expect(conversionDate("2026-12", "2026-12-14")).toBe("2026-12-14");
  });
});
