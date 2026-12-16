import { describe, expect, it } from "vitest";
import { parseCardPayment, parseEntry } from "./parser";

const TODAY = "2026-12-16";
const pay = (text: string) => parseCardPayment(text, TODAY);

describe("parseCardPayment", () => {
  it("pago mínimo con cuenta de origen", () => {
    expect(pay("pago tarjeta visa minimo @nomina")).toEqual({
      ok: true,
      payment: { cardHint: "visa", kind: "MINIMUM", amount: null, accountHint: "nomina", date: TODAY },
    });
  });

  it("total del extracto, toda la deuda y abono", () => {
    expect(pay("pagar tarjeta visa oro total")).toMatchObject({
      payment: { cardHint: "visa oro", kind: "STATEMENT_TOTAL", amount: null },
    });
    expect(pay("pago de la tarjeta master toda la deuda")).toMatchObject({
      payment: { cardHint: "master", kind: "FULL_BALANCE" },
    });
    expect(pay("pagué la tarjeta nu 200k ayer")).toMatchObject({
      payment: { cardHint: "nu", kind: "PARTIAL", amount: 200_000, date: "2026-12-15" },
    });
  });

  it("los últimos 4 dígitos son la tarjeta, no el monto", () => {
    expect(pay("pago tarjeta 4321 150.000 desde @nequi")).toMatchObject({
      payment: { cardHint: "4321", kind: "PARTIAL", amount: 150_000, accountHint: "nequi" },
    });
    expect(pay("pago tarjeta visa 4321 min")).toMatchObject({ payment: { cardHint: "visa 4321", kind: "MINIMUM" } });
  });

  it("acepta tildes, mayúsculas y el comando /pagar (con o sin «tarjeta»)", () => {
    expect(pay("Pago Tarjeta VISA Mínimo")).toMatchObject({ payment: { cardHint: "VISA", kind: "MINIMUM" } });
    expect(pay("/pagar visa total")).toMatchObject({ payment: { cardHint: "visa", kind: "STATEMENT_TOTAL" } });
    expect(pay("/pagar@MiBot tarjeta visa 50 mil")).toMatchObject({
      payment: { cardHint: "visa", kind: "PARTIAL", amount: 50_000 },
    });
  });

  it("sin tarjeta indicada deja la pista vacía (si hay una sola, se usa esa)", () => {
    expect(pay("pago tarjeta minimo")).toMatchObject({ payment: { cardHint: null, kind: "MINIMUM" } });
    // "tarjeta de crédito" no es el nombre de la tarjeta.
    expect(pay("pago tarjeta de crédito minimo")).toMatchObject({ payment: { cardHint: null, kind: "MINIMUM" } });
    expect(pay("pago de la tarjeta de credito visa total")).toMatchObject({
      payment: { cardHint: "visa", kind: "STATEMENT_TOTAL" },
    });
  });

  it("sin tipo ni monto pide qué pagar; fecha imposible avisa", () => {
    expect(pay("pago tarjeta visa")).toEqual({ ok: false, reason: "no_kind" });
    expect(pay("/pagar")).toEqual({ ok: false, reason: "no_kind" });
    expect(pay("pago tarjeta visa minimo 31/02")).toEqual({ ok: false, reason: "invalid_date" });
  });

  it("si no habla de una tarjeta no es un pago (y sigue siendo un gasto normal)", () => {
    expect(pay("pagué 50000 almuerzo")).toEqual({ ok: false, reason: "not_payment" });
    expect(pay("25000 taxi")).toEqual({ ok: false, reason: "not_payment" });
    expect(pay("pago arriendo 1.2M")).toEqual({ ok: false, reason: "not_payment" });
    expect(parseEntry("pagué 50000 almuerzo", TODAY)).toMatchObject({ ok: true, entry: { type: "EXPENSE" } });
  });
});
