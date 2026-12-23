import { describe, expect, it } from "vitest";
import { amortize } from "@/lib/amortization";
import {
  accrueInterest,
  firstInterestDate,
  interestEvents,
  interestDates,
  monthlyInterest,
  owedByMonth,
  projectLoan,
} from "./interest";
import { loanState, type LoanEvent, type LoanTerms } from "./loan";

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

const lend = (date: string, amount: number): LoanEvent => ({ kind: "DISBURSEMENT", date, amount });
const pay = (date: string, amount: number): LoanEvent => ({ kind: "PAYMENT", date, amount });
const amounts = (periods: { amount: number }[]) => periods.map((p) => p.amount);

describe("fechas de causación", () => {
  it("con el día del préstamo, la primera es un mes después", () => {
    expect(firstInterestDate(TERMS)).toBe("2026-11-05");
  });

  it("con otro día de pago, el primero que esté al menos 15 días después", () => {
    expect(firstInterestDate({ ...TERMS, interestDay: 20 })).toBe("2026-10-20");
    expect(firstInterestDate({ ...TERMS, interestDay: 6 })).toBe("2026-11-06");
    expect(firstInterestDate({ ...TERMS, interestDay: 19 })).toBe("2026-11-19");
  });

  it("con cuotas fijas, la primera es la fecha de la primera cuota", () => {
    expect(
      firstInterestDate({
        ...TERMS,
        repayment: "INSTALLMENTS",
        firstDueDate: "2026-10-30",
        interestDay: 30,
      }),
    ).toBe("2026-10-30");
  });

  it("día 31: en meses cortos el último día, y vuelve al 31 cuando el mes lo tiene", () => {
    const terms = { ...TERMS, startDate: "2027-01-31", interestDay: 31 };
    expect(interestDates(terms, "2027-05-31")).toEqual(["2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
  });

  it("hasta la fecha indicada inclusive; antes del primer periodo, ninguna", () => {
    expect(interestDates(TERMS, "2027-01-05")).toEqual(["2026-11-05", "2026-12-05", "2027-01-05"]);
    expect(interestDates(TERMS, "2026-11-04")).toEqual([]);
  });
});

describe("monthlyInterest", () => {
  it("sobre el saldo usa el capital pendiente; sobre el monto, lo prestado", () => {
    const capital = { principal: 600_000, disbursed: 1_000_000 };
    expect(monthlyInterest(TERMS, capital)).toBe(12_000);
    expect(monthlyInterest({ ...TERMS, interestBase: "ORIGINAL" }, capital)).toBe(20_000);
  });

  it("sin capital pendiente o sin tasa no hay intereses (aunque la base sea el monto prestado)", () => {
    expect(monthlyInterest({ ...TERMS, interestBase: "ORIGINAL" }, { principal: 0, disbursed: 1_000_000 })).toBe(0);
    expect(monthlyInterest({ ...TERMS, monthlyRatePct: 0 }, { principal: 600_000, disbursed: 1_000_000 })).toBe(0);
  });

  it("redondea a centavos", () => {
    // 333.333 × 1,7 % = 5.666,661
    expect(monthlyInterest({ ...TERMS, monthlyRatePct: 1.7 }, { principal: 333_333, disbursed: 333_333 })).toBe(
      5_666.66,
    );
  });
});

describe("accrueInterest: capital al inicio del periodo, sin intereses sobre intereses", () => {
  const events = [lend("2026-10-05", 1_000_000), pay("2026-11-10", 420_000)];

  it("sobre el saldo: el abono del 10/11 (20.000 de intereses + 400.000 de capital) baja el interés desde el 5/01", () => {
    const periods = accrueInterest(TERMS, events, "2027-01-05");
    expect(periods.map((p) => [p.periodStart, p.periodEnd, p.base, p.amount])).toEqual([
      ["2026-10-05", "2026-11-05", 1_000_000, 20_000],
      ["2026-11-05", "2026-12-05", 1_000_000, 20_000],
      ["2026-12-05", "2027-01-05", 600_000, 12_000],
    ]);
    expect(periods.every((p) => !p.recorded)).toBe(true);
  });

  it("sobre el monto prestado: 20.000 cada mes mientras quede capital", () => {
    expect(amounts(accrueInterest({ ...TERMS, interestBase: "ORIGINAL" }, events, "2027-01-05"))).toEqual([
      20_000, 20_000, 20_000,
    ]);
  });

  it("los intereses sin pagar no generan intereses", () => {
    expect(amounts(accrueInterest(TERMS, [lend("2026-10-05", 1_000_000)], "2027-01-05"))).toEqual([
      20_000, 20_000, 20_000,
    ]);
  });

  it("un abono el día en que empieza el periodo ya cuenta para ese periodo", () => {
    const periods = accrueInterest(TERMS, [lend("2026-10-05", 1_000_000), pay("2026-11-05", 520_000)], "2026-12-05");
    expect(amounts(periods)).toEqual([20_000, 10_000]);
  });

  it("prestar más a mitad de mes cuenta desde el periodo siguiente", () => {
    const periods = accrueInterest(TERMS, [lend("2026-10-05", 1_000_000), lend("2026-10-20", 500_000)], "2026-12-05");
    expect(amounts(periods)).toEqual([20_000, 30_000]);
  });

  it("pagado todo, no se causan más intereses", () => {
    const periods = accrueInterest(TERMS, [lend("2026-10-05", 100_000), pay("2026-11-05", 102_000)], "2027-01-05");
    expect(amounts(periods)).toEqual([2_000, 0, 0]);
  });

  it("dar por perdido a mitad del periodo detiene los intereses: el periodo en curso ya no se causa", () => {
    const writeOff: LoanEvent = { kind: "WRITE_OFF", date: "2026-11-20", amount: 1_020_000 };
    expect(amounts(accrueInterest(TERMS, [lend("2026-10-05", 1_000_000), writeOff], "2027-01-05"))).toEqual([
      20_000, 0, 0,
    ]);
  });

  it("saldado a mitad del periodo no se reabre; un abono parcial sí deja causar el periodo en curso", () => {
    const settle = [lend("2026-10-05", 1_000_000), pay("2026-11-20", 1_020_000)];
    expect(amounts(accrueInterest(TERMS, settle, "2027-01-05"))).toEqual([20_000, 0, 0]);
    expect(loanState([...settle, ...interestEvents(accrueInterest(TERMS, settle, "2027-01-05"))]).owed).toBe(0);
    const partial = [lend("2026-10-05", 1_000_000), pay("2026-11-20", 1_019_000)];
    expect(amounts(accrueInterest(TERMS, partial, "2026-12-05"))).toEqual([20_000, 20_000]);
  });

  it("saldar el mismo día de la causación paga ese interés y no causa más", () => {
    const settle = [lend("2026-10-05", 1_000_000), pay("2026-11-05", 1_020_000)];
    expect(amounts(accrueInterest(TERMS, settle, "2027-01-05"))).toEqual([20_000, 0, 0]);
  });

  it("respeta los ya registrados (un interés borrado cuenta como 0) y con eso reparte los abonos", () => {
    const periods = accrueInterest(TERMS, events, "2027-01-05", new Map([["2026-11-05", 0]]));
    // Sin el interés de noviembre, el abono del 10/11 va todo a capital: queda 580.000.
    expect(periods.map((p) => [p.amount, p.recorded])).toEqual([
      [0, true],
      [20_000, false],
      [11_600, false],
    ]);
  });

  it("ignora los eventos de interés que lleguen (los calcula o los toma de `recorded`)", () => {
    const withInterest: LoanEvent[] = [...events, { kind: "INTEREST", date: "2026-11-05", amount: 999 }];
    expect(amounts(accrueInterest(TERMS, withInterest, "2027-01-05"))).toEqual([20_000, 20_000, 12_000]);
  });

  it("cuotas fijas pagadas a tiempo: los intereses causados coinciden con la tabla (francés y plano)", () => {
    const terms: LoanTerms = { ...TERMS, repayment: "INSTALLMENTS", installments: 3, firstDueDate: "2026-11-05" };
    const french = amortize({ amount: 1_000_000, installments: 3, monthlyRate: 0.02, method: "FIXED_PAYMENT" });
    const onTime = [
      lend("2026-10-05", 1_000_000),
      ...french.map((r, k) => pay(["2026-11-05", "2026-12-05", "2027-01-05"][k], r.payment)),
    ];
    expect(amounts(accrueInterest(terms, onTime, "2027-01-05"))).toEqual(french.map((r) => r.interest));

    const flat = amortize({ amount: 1_200_000, installments: 3, monthlyRate: 0.02, method: "FLAT" });
    const flatOnTime = [
      lend("2026-10-05", 1_200_000),
      ...flat.map((r, k) => pay(["2026-11-05", "2026-12-05", "2027-01-05"][k], r.payment)),
    ];
    expect(amounts(accrueInterest({ ...terms, interestBase: "ORIGINAL" }, flatOnTime, "2027-01-05"))).toEqual([
      24_000, 24_000, 24_000,
    ]);
  });
});

describe("projectLoan: el estado de hoy con los intereses causados", () => {
  it("suma los intereses de cada periodo cerrado y cuenta los que falta registrar", () => {
    const events = [lend("2026-10-05", 1_000_000), pay("2026-11-10", 420_000)];
    const projection = projectLoan(TERMS, events, new Map([["2026-11-05", 20_000]]), "2026-12-23");
    expect(amounts(projection.periods)).toEqual([20_000, 20_000]);
    // 1.000.000 + 40.000 de intereses − 420.000 abonados.
    expect(projection.state).toMatchObject({ owed: 620_000, principal: 600_000, pendingInterest: 20_000 });
    expect(projection.unrecordedInterest).toBe(20_000);
  });

  it("sin interés no hay periodos con monto ni nada por registrar", () => {
    const projection = projectLoan(
      { ...TERMS, monthlyRatePct: 0 },
      [lend("2026-10-05", 500_000)],
      new Map(),
      "2026-12-23",
    );
    expect(projection.state.owed).toBe(500_000);
    expect(projection.unrecordedInterest).toBe(0);
  });
});

describe("owedByMonth: lo que se debía al cierre de cada mes", () => {
  it("con intereses y un abono, hasta el mes actual (a hoy)", () => {
    const events = [lend("2026-10-05", 1_000_000), pay("2026-11-10", 420_000)];
    const periods = accrueInterest(TERMS, events, "2026-12-23");
    expect(owedByMonth(events, periods, "2026-10-05", "2026-12-23")).toEqual([
      { month: "2026-10", owed: 1_000_000 },
      // + 20.000 del 5/11 − 420.000 del 10/11.
      { month: "2026-11", owed: 600_000 },
      // + 20.000 del 5/12 (el capital al empezar el periodo, el 5/11, aún era 1.000.000).
      { month: "2026-12", owed: 620_000 },
    ]);
  });
});
