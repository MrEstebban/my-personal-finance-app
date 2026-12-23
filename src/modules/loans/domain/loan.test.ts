import { describe, expect, it } from "vitest";
import {
  checkLoanPayment,
  defaultInterestDay,
  loanState,
  loanStatus,
  sortLoanEvents,
  splitPayment,
  validateLoanTerms,
  type LoanEvent,
  type LoanTerms,
} from "./loan";

const TERMS: LoanTerms = {
  startDate: "2026-10-05",
  monthlyRatePct: 2,
  interestBase: "OUTSTANDING",
  interestDay: 5,
  repayment: "FLEXIBLE",
  installments: null,
  firstDueDate: null,
  expectedPayoffDate: null,
};
const INSTALLMENTS: LoanTerms = { ...TERMS, repayment: "INSTALLMENTS", installments: 3, firstDueDate: "2026-11-05" };

const lend = (date: string, amount: number): LoanEvent => ({ kind: "DISBURSEMENT", date, amount });
const interest = (date: string, amount: number): LoanEvent => ({ kind: "INTEREST", date, amount });
const pay = (date: string, amount: number, id?: string): LoanEvent => ({ kind: "PAYMENT", date, amount, id });
const termsError = (t: LoanTerms) => validateLoanTerms(t)?.message ?? null;

describe("validateLoanTerms", () => {
  it("acepta un préstamo cuando se pueda, con o sin interés, y uno en cuotas fijas", () => {
    expect(termsError(TERMS)).toBeNull();
    expect(termsError({ ...TERMS, monthlyRatePct: 0 })).toBeNull();
    expect(termsError(INSTALLMENTS)).toBeNull();
    expect(termsError({ ...TERMS, expectedPayoffDate: "2027-03-01" })).toBeNull();
  });

  it("señala el campo del error para mostrarlo en el formulario", () => {
    expect(validateLoanTerms({ ...TERMS, monthlyRatePct: -1 })?.field).toBe("monthlyRatePct");
    expect(validateLoanTerms({ ...TERMS, interestDay: 0 })?.field).toBe("interestDay");
    expect(validateLoanTerms({ ...INSTALLMENTS, installments: 0 })?.field).toBe("installments");
    expect(validateLoanTerms({ ...INSTALLMENTS, firstDueDate: null })?.field).toBe("firstDueDate");
    expect(validateLoanTerms({ ...TERMS, expectedPayoffDate: "2026-10-01" })?.field).toBe("expectedPayoffDate");
  });

  it("el día de pago por defecto es el del préstamo o, con cuotas fijas, el de la primera cuota", () => {
    expect(defaultInterestDay(TERMS)).toBe(5);
    expect(defaultInterestDay({ ...INSTALLMENTS, firstDueDate: "2026-11-30" })).toBe(30);
  });

  it("rechaza tasas negativas o absurdas (una E.A. escrita como mensual)", () => {
    expect(termsError({ ...TERMS, monthlyRatePct: -1 })).toBe("La tasa no puede ser negativa");
    expect(termsError({ ...TERMS, monthlyRatePct: 60 })).toMatch(/Revisa la tasa: es mensual/);
    expect(termsError({ ...TERMS, monthlyRatePct: Number.NaN })).toBe("La tasa no puede ser negativa");
  });

  it("el día de pago va de 1 a 31", () => {
    for (const interestDay of [0, 32, 2.5]) {
      expect(termsError({ ...TERMS, interestDay })).toBe("El día de pago debe estar entre 1 y 31");
    }
  });

  it("cuotas fijas: número de cuotas, primera cuota después del préstamo y en el día de pago", () => {
    expect(termsError({ ...INSTALLMENTS, installments: null })).toMatch(/número de cuotas/);
    expect(termsError({ ...INSTALLMENTS, installments: 0 })).toMatch(/número de cuotas/);
    expect(termsError({ ...INSTALLMENTS, installments: 121 })).toMatch(/entre 1 y 120/);
    expect(termsError({ ...INSTALLMENTS, firstDueDate: null })).toBe("Escribe la fecha de la primera cuota");
    expect(termsError({ ...INSTALLMENTS, firstDueDate: "2026-10-05" })).toMatch(/después de la fecha/);
    expect(termsError({ ...INSTALLMENTS, firstDueDate: "2026-11-10" })).toMatch(/día de pago del mes/);
    // Día de pago 31: en noviembre la cuota cae el 30.
    expect(termsError({ ...INSTALLMENTS, interestDay: 31, firstDueDate: "2026-11-30" })).toBeNull();
  });

  it("la fecha esperada de pago debe ser después del préstamo", () => {
    expect(termsError({ ...TERMS, expectedPayoffDate: "2026-10-05" })).toMatch(/fecha esperada/);
  });
});

describe("orden de los eventos", () => {
  it("por fecha; el mismo día: desembolso, interés, abono y cierre (estable)", () => {
    const events: LoanEvent[] = [
      pay("2026-11-05", 1, "a"),
      { kind: "WRITE_OFF", date: "2026-11-05", amount: 1 },
      interest("2026-11-05", 1),
      lend("2026-11-05", 1),
      pay("2026-11-05", 2, "b"),
      lend("2026-10-05", 1),
    ];
    expect(sortLoanEvents(events).map((e) => `${e.date.slice(5)} ${e.kind} ${e.id ?? ""}`.trim())).toEqual([
      "10-05 DISBURSEMENT",
      "11-05 DISBURSEMENT",
      "11-05 INTEREST",
      "11-05 PAYMENT a",
      "11-05 PAYMENT b",
      "11-05 WRITE_OFF",
    ]);
  });
});

describe("loanState: cada abono paga primero intereses y luego capital", () => {
  it("préstamo de $ 1.000.000 al 2 %: abono de $ 420.000 = $ 20.000 de intereses + $ 400.000 de capital", () => {
    const s = loanState([
      lend("2026-10-05", 1_000_000),
      interest("2026-11-05", 20_000),
      pay("2026-11-10", 420_000, "t1"),
    ]);
    expect(s).toMatchObject({
      principal: 600_000,
      pendingInterest: 0,
      owed: 600_000,
      disbursed: 1_000_000,
      interestAccrued: 20_000,
      paid: 420_000,
      interestPaid: 20_000,
      principalPaid: 400_000,
      writtenOff: 0,
      overpaid: 0,
    });
    expect(s.splits).toEqual([
      {
        id: "t1",
        kind: "PAYMENT",
        date: "2026-11-10",
        amount: 420_000,
        toInterest: 20_000,
        toPrincipal: 400_000,
        excess: 0,
      },
    ]);
  });

  it("un abono menor que los intereses pendientes no toca el capital", () => {
    const s = loanState([lend("2026-10-05", 1_000_000), interest("2026-11-05", 20_000), pay("2026-11-10", 15_000)]);
    expect(s).toMatchObject({ principal: 1_000_000, pendingInterest: 5_000, owed: 1_005_000 });
  });

  it("un abono el mismo día de la causación paga esos intereses (aunque venga antes en la lista)", () => {
    const s = loanState([pay("2026-11-05", 30_000), interest("2026-11-05", 20_000), lend("2026-10-05", 1_000_000)]);
    expect(s.splits[0]).toMatchObject({ toInterest: 20_000, toPrincipal: 10_000 });
  });

  it("con una fecha de corte solo cuenta lo ocurrido hasta ese día", () => {
    const events = [lend("2026-10-05", 1_000_000), interest("2026-11-05", 20_000), pay("2026-11-10", 420_000)];
    expect(loanState(events, "2026-11-09")).toMatchObject({ principal: 1_000_000, pendingInterest: 20_000 });
    expect(loanState(events, "2026-10-04").owed).toBe(0);
  });

  it("pagar de más deja saldo a favor; un nuevo préstamo primero se cruza con él", () => {
    const paid = loanState([lend("2026-10-05", 100_000), pay("2026-10-20", 120_000)]);
    expect(paid).toMatchObject({ owed: 0, overpaid: 20_000, paid: 120_000, principalPaid: 100_000 });
    expect(paid.splits[0].excess).toBe(20_000);
    const lentAgain = loanState([lend("2026-10-05", 100_000), pay("2026-10-20", 120_000), lend("2026-11-01", 50_000)]);
    expect(lentAgain).toMatchObject({ principal: 30_000, overpaid: 0, disbursed: 130_000 });
  });

  it("dar por perdido cierra intereses y capital sin contarlo como pago", () => {
    const s = loanState([
      lend("2026-10-05", 1_000_000),
      interest("2026-11-05", 20_000),
      pay("2026-11-10", 420_000),
      interest("2026-12-05", 12_000),
      { kind: "WRITE_OFF", date: "2026-12-20", amount: 612_000 },
    ]);
    expect(s).toMatchObject({ owed: 0, writtenOff: 612_000, paid: 420_000 });
    expect(s.splits.at(-1)).toMatchObject({ kind: "WRITE_OFF", toInterest: 12_000, toPrincipal: 600_000 });
  });

  it("splitPayment muestra el reparto antes de guardar", () => {
    expect(splitPayment({ principal: 600_000, pendingInterest: 12_000 }, 100_000)).toEqual({
      toInterest: 12_000,
      toPrincipal: 88_000,
      excess: 0,
    });
    expect(splitPayment({ principal: 0, pendingInterest: 0 }, 5_000)).toEqual({
      toInterest: 0,
      toPrincipal: 0,
      excess: 5_000,
    });
  });
});

describe("checkLoanPayment", () => {
  it("sin saldo, sin monto o por encima de lo que se debe no se puede", () => {
    expect(checkLoanPayment(100, 0).error).toBe("El préstamo no tiene saldo pendiente");
    expect(checkLoanPayment(0, 50_000).error).toBe("El abono debe ser mayor a 0");
    expect(checkLoanPayment(60_000, 50_000).error).toMatch(/^El abono supera lo que se debe \(\$\s?50\.000\)$/);
    expect(checkLoanPayment(50_000, 50_000).error).toBeNull();
  });
});

describe("loanStatus", () => {
  const today = "2026-12-23";
  it("saldado o cerrado sin pagar cuando no se debe nada", () => {
    const terms = { repayment: "FLEXIBLE" as const, expectedPayoffDate: null };
    expect(loanStatus({ state: { owed: 0, writtenOff: 0 }, terms, overdueInstallments: 0, today })).toBe("SETTLED");
    expect(loanStatus({ state: { owed: 0, writtenOff: 5_000 }, terms, overdueInstallments: 0, today })).toBe(
      "WRITTEN_OFF",
    );
  });

  it("cuotas fijas: atrasado si hay una cuota vencida sin cubrir", () => {
    const terms = { repayment: "INSTALLMENTS" as const, expectedPayoffDate: null };
    const state = { owed: 100_000, writtenOff: 0 };
    expect(loanStatus({ state, terms, overdueInstallments: 1, today })).toBe("OVERDUE");
    expect(loanStatus({ state, terms, overdueInstallments: 0, today })).toBe("CURRENT");
  });

  it("cuando se pueda: atrasado solo después de la fecha esperada (si hay)", () => {
    const state = { owed: 100_000, writtenOff: 0 };
    const status = (expectedPayoffDate: string | null) =>
      loanStatus({ state, terms: { repayment: "FLEXIBLE", expectedPayoffDate }, overdueInstallments: 0, today });
    expect(status(null)).toBe("CURRENT");
    expect(status("2026-12-23")).toBe("CURRENT");
    expect(status("2026-12-22")).toBe("OVERDUE");
  });
});
