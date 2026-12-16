import { describe, expect, it } from "vitest";
import { suggestedPaymentAmount, type PaymentOptions } from "./statement";

const options = (over: Partial<PaymentOptions> = {}): PaymentOptions => ({
  MINIMUM: 50_000,
  STATEMENT_TOTAL: 400_000,
  FULL_BALANCE: 650_000,
  PARTIAL: null,
  ...over,
});

describe("suggestedPaymentAmount", () => {
  it("cada tipo de pago con su monto", () => {
    expect(suggestedPaymentAmount("MINIMUM", options(), "2026-11-15")).toEqual({ amount: 50_000, error: null });
    expect(suggestedPaymentAmount("STATEMENT_TOTAL", options(), "2026-11-15")).toEqual({
      amount: 400_000,
      error: null,
    });
    // La deuda total no necesita extracto.
    expect(suggestedPaymentAmount("FULL_BALANCE", options(), null)).toEqual({ amount: 650_000, error: null });
  });

  it("explica por qué no se puede", () => {
    expect(suggestedPaymentAmount("PARTIAL", options(), "2026-11-15").error).toBe("Escribe cuánto vas a abonar");
    expect(suggestedPaymentAmount("MINIMUM", options(), null).error).toContain("aún no tiene un extracto cerrado");
    expect(suggestedPaymentAmount("MINIMUM", options({ MINIMUM: null }), "2026-11-15").error).toBe(
      "Registra el pago mínimo del extracto del 15/11/2026 o usa otro tipo de pago",
    );
    expect(suggestedPaymentAmount("MINIMUM", options({ MINIMUM: 0 }), "2026-11-15").error).toBe(
      "El pago mínimo de este extracto ya está cubierto",
    );
    expect(suggestedPaymentAmount("STATEMENT_TOTAL", options({ STATEMENT_TOTAL: 0 }), "2026-11-15").error).toBe(
      "El extracto ya está pagado",
    );
  });
});
