import { describe, expect, it } from "vitest";
import { describeLoanRate, describeLoanRepayment, loanStatusLabel } from "./labels";

describe("textos de préstamos", () => {
  it("el cierre sin pagar se llama distinto si me debían o si debía", () => {
    expect(loanStatusLabel("WRITTEN_OFF", "RECEIVABLE")).toBe("Dado por perdido");
    expect(loanStatusLabel("WRITTEN_OFF", "PAYABLE")).toBe("Perdonada");
    expect(loanStatusLabel("OVERDUE", "PAYABLE")).toBe("Atrasado");
    expect(loanStatusLabel("SETTLED", "RECEIVABLE")).toBe("Saldado");
  });

  it("tasa: mensual con su base, o sin interés", () => {
    expect(describeLoanRate({ monthlyRatePct: 2, interestBase: "OUTSTANDING" })).toBe("2 % mensual sobre el saldo");
    expect(describeLoanRate({ monthlyRatePct: 1.5, interestBase: "ORIGINAL" })).toBe(
      "1,5 % mensual sobre el monto prestado",
    );
    expect(describeLoanRate({ monthlyRatePct: 0, interestBase: "ORIGINAL" })).toBe("Sin interés");
  });

  it("forma de pago: cuotas con el día o cuando se pueda con la fecha esperada", () => {
    const flexible = { repayment: "FLEXIBLE" as const, installments: null, interestDay: 5, expectedPayoffDate: null };
    expect(describeLoanRepayment(flexible)).toBe("Cuando se pueda");
    expect(describeLoanRepayment({ ...flexible, expectedPayoffDate: "2027-03-01" })).toBe(
      "Cuando se pueda (se espera el 01/03/2027)",
    );
    expect(describeLoanRepayment({ ...flexible, repayment: "INSTALLMENTS", installments: 4, interestDay: 1 })).toBe(
      "4 cuotas fijas, el día 1",
    );
    expect(describeLoanRepayment({ ...flexible, repayment: "INSTALLMENTS", installments: 1, interestDay: 1 })).toBe(
      "1 cuota fija, el día 1",
    );
  });
});
