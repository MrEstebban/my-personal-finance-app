import { describe, expect, it } from "vitest";
import { amortize } from "./amortization";

const sum = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;

describe("amortize (tabla compartida de tarjetas y préstamos)", () => {
  it("cuota fija (francés) al 2 % mensual: misma cuota y la última absorbe el redondeo", () => {
    const rows = amortize({ amount: 1_000_000, installments: 3, monthlyRate: 0.02, method: "FIXED_PAYMENT" });
    expect(rows.map((r) => r.payment)).toEqual([346_754.67, 346_754.67, 346_754.68]);
    expect(rows.map((r) => r.interest)).toEqual([20_000, 13_464.91, 6_799.11]);
    expect(rows.at(-1)!.balance).toBe(0);
  });

  it("abono fijo a capital: capital igual e intereses sobre el saldo", () => {
    const rows = amortize({ amount: 1_200_000, installments: 3, monthlyRate: 0.02, method: "FIXED_PRINCIPAL" });
    expect(rows.map((r) => [r.principal, r.interest, r.payment])).toEqual([
      [400_000, 24_000, 424_000],
      [400_000, 16_000, 416_000],
      [400_000, 8_000, 408_000],
    ]);
  });

  it("plano (interés sobre el monto inicial): mismos intereses en todas las cuotas", () => {
    const rows = amortize({ amount: 1_200_000, installments: 3, monthlyRate: 0.02, method: "FLAT" });
    expect(rows.map((r) => [r.principal, r.interest, r.payment, r.balance])).toEqual([
      [400_000, 24_000, 424_000, 800_000],
      [400_000, 24_000, 424_000, 400_000],
      [400_000, 24_000, 424_000, 0],
    ]);
    expect(sum(rows.map((r) => r.interest))).toBe(72_000);
  });

  it("sin intereses los tres sistemas dan lo mismo", () => {
    const input = { amount: 100_000, installments: 3, monthlyRate: 0 } as const;
    const flat = amortize({ ...input, method: "FLAT" });
    expect(flat.map((r) => r.payment)).toEqual([33_333.33, 33_333.33, 33_333.34]);
    expect(amortize({ ...input, method: "FIXED_PAYMENT" })).toEqual(flat);
    expect(amortize({ ...input, method: "FIXED_PRINCIPAL" })).toEqual(flat);
  });
});
