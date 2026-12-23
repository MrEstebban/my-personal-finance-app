import { describe, expect, it } from "vitest";
import { parseEntry, parseLoanMessage } from "./parser";

const TODAY = "2026-12-23";
const loan = (text: string) => parseLoanMessage(text, TODAY);

describe("parseLoanMessage", () => {
  it("me pagó: abono a lo que me deben, con cuenta y fecha", () => {
    expect(loan("juan me pagó 200k @nequi")).toEqual({
      ok: true,
      loan: {
        kind: "PAYMENT_IN",
        personHint: "juan",
        amount: 200_000,
        accountHint: "nequi",
        date: TODAY,
        monthlyRatePct: null,
      },
    });
    expect(loan("Me abonó Juan Pérez 50 mil ayer")).toMatchObject({
      loan: { kind: "PAYMENT_IN", personHint: "Juan Pérez", amount: 50_000, date: "2026-12-22" },
    });
  });

  it("le pagué: abono a lo que debo", () => {
    expect(loan("le pagué a mamá 300k @nomina")).toMatchObject({
      loan: { kind: "PAYMENT_OUT", personHint: "mamá", amount: 300_000, accountHint: "nomina" },
    });
    expect(loan("Le abone 100.000 a la tía")).toMatchObject({ loan: { kind: "PAYMENT_OUT", personHint: "tía" } });
  });

  it("le presté / me prestó: un préstamo (con tasa opcional)", () => {
    expect(loan("le presté 500k a juan @nequi")).toMatchObject({
      loan: { kind: "LEND", personHint: "juan", amount: 500_000, accountHint: "nequi", monthlyRatePct: null },
    });
    expect(loan("presté 1M a Carlos al 2%")).toMatchObject({
      loan: { kind: "LEND", personHint: "Carlos", amount: 1_000_000, monthlyRatePct: 2 },
    });
    expect(loan("mamá me prestó 2 palos al 1,5 % mensual")).toMatchObject({
      loan: { kind: "BORROW", personHint: "mamá", amount: 2_000_000, monthlyRatePct: 1.5 },
    });
    expect(loan("me prestó mi hermano 300 mil 15/12")).toMatchObject({
      loan: { kind: "BORROW", personHint: "hermano", amount: 300_000, date: "2026-12-15" },
    });
  });

  it("sin persona: prestar pide a quién; un pago sin persona es un movimiento normal", () => {
    expect(loan("le presté 500k")).toEqual({ ok: false, reason: "no_person", kind: "LEND" });
    expect(loan("me pagaron 500k")).toEqual({ ok: false, reason: "not_loan" });
    expect(parseEntry("me pagaron 500k", TODAY)).toMatchObject({ ok: true, entry: { type: "INCOME" } });
  });

  it("sin monto o con una fecha imposible avisa", () => {
    expect(loan("le presté a juan")).toEqual({ ok: false, reason: "no_amount", kind: "LEND" });
    expect(loan("juan me pagó 200k 31/02")).toEqual({ ok: false, reason: "invalid_date", kind: "PAYMENT_IN" });
  });

  it("si no hay verbo de préstamo, no es un préstamo", () => {
    for (const text of ["25000 almuerzo", "pagué 50000 almuerzo", "pago tarjeta visa minimo", "ingreso 1M salario"]) {
      expect(loan(text)).toEqual({ ok: false, reason: "not_loan" });
    }
  });

  it("la persona es un solo grupo de palabras: lo que sigue es una nota, no parte del nombre", () => {
    expect(loan("juan me pagó 200k de la deuda")).toMatchObject({ loan: { personHint: "juan", amount: 200_000 } });
    expect(loan("le presté 500k a juan pablo para el arriendo")).toMatchObject({
      loan: { kind: "LEND", personHint: "juan pablo" },
    });
    expect(loan("le pagué a mamá 300k por el mercado @nomina")).toMatchObject({
      loan: { personHint: "mamá", accountHint: "nomina" },
    });
    expect(loan("juan_pablo me pagó 300000")).toMatchObject({ loan: { personHint: "juan_pablo", amount: 300_000 } });
  });

  it("un tipo explícito al inicio manda: es un movimiento, no un préstamo", () => {
    for (const text of [
      "i juan me pagó 200k",
      "/g juan me pagó 200k",
      "gasto le pagué a mamá 300k",
      "/i@MiBot juan me pagó 1k",
    ]) {
      expect(loan(text)).toEqual({ ok: false, reason: "not_loan" });
    }
    expect(parseEntry("i juan me pagó 200k", TODAY)).toMatchObject({
      ok: true,
      entry: { type: "INCOME", amount: 200_000 },
    });
  });
});
