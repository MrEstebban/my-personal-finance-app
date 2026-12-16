import { describe, expect, it } from "vitest";
import { CARD_PAYMENT_KIND_LABELS, STATEMENT_STATUS_LABELS } from "./labels";
import {
  availableCredit,
  checkPayment,
  creditInFavor,
  creditUsedPct,
  debtFromBalance,
  isValidLast4,
  paymentOptions,
  statementState,
} from "./statement";

describe("deuda y cupo", () => {
  it("la deuda es el saldo negativo de la cuenta de la tarjeta", () => {
    expect(debtFromBalance(-620_000)).toBe(620_000);
    expect(debtFromBalance(0)).toBe(0);
    expect(debtFromBalance(150)).toBe(0);
    expect(creditInFavor(150)).toBe(150);
    expect(creditInFavor(-620_000)).toBe(0);
  });

  it("cupo disponible = cupo − deuda (+ saldo a favor)", () => {
    expect(availableCredit(5_000_000, -620_000)).toBe(4_380_000);
    expect(availableCredit(1_000_000, 50_000)).toBe(1_050_000);
    expect(availableCredit(null, -620_000)).toBeNull();
  });

  it("sobre el cupo, el disponible queda negativo", () => {
    expect(availableCredit(1_000_000, -1_200_000)).toBe(-200_000);
    expect(creditUsedPct(1_000_000, -1_200_000)).toBe(120);
  });

  it("porcentaje del cupo usado", () => {
    expect(creditUsedPct(5_000_000, -620_000)).toBe(12.4);
    expect(creditUsedPct(null, -620_000)).toBeNull();
    expect(creditUsedPct(0, -620_000)).toBeNull();
  });
});

describe("estado del extracto", () => {
  const base = { statementBalance: 620_000, minimumPayment: 62_000, dueDate: "2026-12-30" };

  it("sin pagos antes de la fecha límite: pendiente", () => {
    expect(statementState({ ...base, payments: [] }, "2026-12-20")).toEqual({
      status: "PENDING",
      paid: 0,
      remaining: 620_000,
      minimumRemaining: 62_000,
    });
  });

  it("el día de la fecha límite todavía no está vencido", () => {
    expect(statementState({ ...base, payments: [] }, "2026-12-30").status).toBe("PENDING");
  });

  it("abono menor que el mínimo: parcial antes de la fecha límite y vencido después", () => {
    expect(statementState({ ...base, payments: [30_000] }, "2026-12-20")).toMatchObject({
      status: "PARTIAL",
      minimumRemaining: 32_000,
    });
    expect(statementState({ ...base, payments: [30_000] }, "2026-12-31").status).toBe("OVERDUE");
  });

  it("sin pagos después de la fecha límite: vencido", () => {
    expect(statementState({ ...base, payments: [] }, "2027-01-02").status).toBe("OVERDUE");
  });

  it("cubrir el mínimo deja el extracto al día, incluso después de la fecha límite", () => {
    expect(statementState({ ...base, payments: [62_000] }, "2026-12-20").status).toBe("MINIMUM_COVERED");
    expect(statementState({ ...base, payments: [40_000, 22_000] }, "2027-01-05")).toMatchObject({
      status: "MINIMUM_COVERED",
      paid: 62_000,
      remaining: 558_000,
      minimumRemaining: 0,
    });
  });

  it("pagar el saldo facturado (en uno o varios pagos, o de más) lo deja pagado", () => {
    expect(statementState({ ...base, payments: [300_000, 320_000] }, "2026-12-20")).toMatchObject({
      status: "PAID",
      remaining: 0,
    });
    expect(statementState({ ...base, payments: [700_000] }, "2027-01-05")).toMatchObject({
      status: "PAID",
      paid: 700_000,
    });
  });

  it("extracto sin saldo: nada que pagar", () => {
    expect(statementState({ ...base, statementBalance: 0, payments: [] }, "2027-01-05").status).toBe("NOTHING_DUE");
  });

  it("sin mínimo conocido: al día solo con el pago total", () => {
    const noMin = { ...base, minimumPayment: null };
    expect(statementState({ ...noMin, payments: [100_000] }, "2026-12-20")).toMatchObject({
      status: "PARTIAL",
      minimumRemaining: null,
    });
    expect(statementState({ ...noMin, payments: [100_000] }, "2026-12-31").status).toBe("OVERDUE");
    expect(statementState({ ...noMin, payments: [620_000] }, "2026-12-31").status).toBe("PAID");
  });

  it("un mínimo mayor que el saldo facturado se limita al saldo", () => {
    expect(
      statementState({ ...base, statementBalance: 50_000, minimumPayment: 62_000, payments: [] }, "2026-12-20"),
    ).toMatchObject({ minimumRemaining: 50_000 });
  });
});

describe("montos de cada tipo de pago", () => {
  const state = { status: "PARTIAL" as const, paid: 30_000, remaining: 590_000, minimumRemaining: 32_000 };

  it("mínimo pendiente, total del extracto pendiente y deuda total; el abono lo escribe la persona", () => {
    expect(paymentOptions(state, 700_000)).toEqual({
      MINIMUM: 32_000,
      STATEMENT_TOTAL: 590_000,
      FULL_BALANCE: 700_000,
      PARTIAL: null,
    });
  });

  it("nunca más que la deuda actual (p. ej. tras una devolución)", () => {
    expect(paymentOptions(state, 20_000)).toMatchObject({
      MINIMUM: 20_000,
      STATEMENT_TOTAL: 20_000,
      FULL_BALANCE: 20_000,
    });
  });

  it("sin extracto solo queda pagar la deuda total; sin deuda, 0", () => {
    expect(paymentOptions(null, 150_000)).toEqual({
      MINIMUM: null,
      STATEMENT_TOTAL: null,
      FULL_BALANCE: 150_000,
      PARTIAL: null,
    });
    expect(paymentOptions(null, -50).FULL_BALANCE).toBe(0);
  });

  it("sin mínimo conocido no se sugiere pago mínimo", () => {
    expect(paymentOptions({ ...state, minimumRemaining: null }, 700_000).MINIMUM).toBeNull();
  });
});

describe("validación de un pago", () => {
  it("debe ser mayor a 0 y la tarjeta debe tener deuda", () => {
    expect(checkPayment("PARTIAL", 0, 500_000, null).error).toMatch(/mayor a 0/);
    expect(checkPayment("PARTIAL", -10, 500_000, null).error).toMatch(/mayor a 0/);
    expect(checkPayment("FULL_BALANCE", 100, 0, null).error).toMatch(/no tiene deuda/);
    // Sin deuda, el pago total de la deuda sugiere $ 0: el mensaje debe decir que no hay deuda.
    expect(checkPayment("FULL_BALANCE", 0, 0, null).error).toBe("La tarjeta no tiene deuda por pagar");
  });

  it("no puede superar la deuda", () => {
    expect(checkPayment("PARTIAL", 600_000, 500_000, null).error).toBe(
      "El pago supera la deuda de la tarjeta ($ 500.000)",
    );
    expect(checkPayment("FULL_BALANCE", 500_000, 500_000, null)).toEqual({ error: null, warning: null });
  });

  it("un abono menor que el mínimo pendiente se permite con aviso", () => {
    const check = checkPayment("PARTIAL", 20_000, 500_000, 32_000);
    expect(check.error).toBeNull();
    expect(check.warning).toMatch(/menos que el pago mínimo pendiente \(\$ 32\.000\)/);
    expect(checkPayment("PARTIAL", 32_000, 500_000, 32_000).warning).toBeNull();
    expect(checkPayment("PARTIAL", 20_000, 500_000, null).warning).toBeNull();
  });
});

describe("otros", () => {
  it("últimos 4 dígitos: opcionales y exactamente 4 números", () => {
    expect(isValidLast4(null)).toBe(true);
    expect(isValidLast4("4321")).toBe(true);
    expect(isValidLast4("432")).toBe(false);
    expect(isValidLast4("43a1")).toBe(false);
    expect(isValidLast4("12345")).toBe(false);
  });

  it("etiquetas en español para tipos de pago y estados", () => {
    expect(CARD_PAYMENT_KIND_LABELS.PARTIAL).toBe("Abono");
    expect(STATEMENT_STATUS_LABELS.MINIMUM_COVERED).toBe("Mínimo cubierto");
  });
});
