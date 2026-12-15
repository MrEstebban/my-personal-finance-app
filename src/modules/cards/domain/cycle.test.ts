import { describe, expect, it } from "vitest";
import {
  closedPeriodsBetween,
  closingDatesBetween,
  cycleOn,
  dayInMonth,
  dueDateFor,
  nextClosingOnOrAfter,
  periodEndingOn,
  previousClosingBefore,
  statementPeriodFor,
  validateCycleRule,
  type CycleRule,
} from "./cycle";

/** Corte el 15, fecha límite 15 días después. */
const A: CycleRule = { effectiveFrom: "2026-01-01", closingDay: 15, dueDay: null, dueDaysAfterClosing: 15 };

describe("día del mes con meses cortos", () => {
  it("usa el último día cuando el mes no tiene ese día (incluido febrero bisiesto)", () => {
    expect(dayInMonth("2026-02", 31)).toBe("2026-02-28");
    expect(dayInMonth("2028-02", 31)).toBe("2028-02-29");
    expect(dayInMonth("2026-04", 31)).toBe("2026-04-30");
    expect(dayInMonth("2026-12", 5)).toBe("2026-12-05");
  });
});

describe("validación de la regla", () => {
  it("acepta un corte con fecha límite como días después o como día fijo", () => {
    expect(validateCycleRule(A)).toBeNull();
    expect(validateCycleRule({ closingDay: 30, dueDay: 15, dueDaysAfterClosing: null })).toBeNull();
  });

  it("rechaza días de corte fuera de 1–31 o no enteros", () => {
    for (const closingDay of [0, 32, 1.5]) {
      expect(validateCycleRule({ ...A, closingDay })).toMatch(/día de corte/);
    }
  });

  it("exige exactamente una forma de fecha límite", () => {
    expect(validateCycleRule({ closingDay: 15, dueDay: 30, dueDaysAfterClosing: 15 })).toMatch(/solo una/);
    expect(validateCycleRule({ closingDay: 15, dueDay: null, dueDaysAfterClosing: null })).toMatch(/solo una/);
  });

  it("rechaza día de pago o días después del corte fuera de rango", () => {
    expect(validateCycleRule({ closingDay: 15, dueDay: 32, dueDaysAfterClosing: null })).toMatch(/día de pago/);
    expect(validateCycleRule({ closingDay: 15, dueDay: null, dueDaysAfterClosing: 0 })).toMatch(/entre 1 y 60/);
    expect(validateCycleRule({ closingDay: 15, dueDay: null, dueDaysAfterClosing: 61 })).toMatch(/entre 1 y 60/);
  });
});

describe("fechas de corte", () => {
  it("un corte por mes desde que aplica la regla", () => {
    expect(closingDatesBetween([A], "2026-01-01", "2026-04-30")).toEqual([
      "2026-01-15",
      "2026-02-15",
      "2026-03-15",
      "2026-04-15",
    ]);
  });

  it("corte el 31 cae en el último día de los meses cortos", () => {
    const rule = { ...A, closingDay: 31 };
    expect(closingDatesBetween([rule], "2026-01-01", "2026-04-30")).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  it("sin cortes antes de que aplique la regla ni fuera del rango", () => {
    expect(closingDatesBetween([{ ...A, effectiveFrom: "2026-03-20" }], "2026-01-01", "2026-04-30")).toEqual([
      "2026-04-15",
    ]);
    expect(closingDatesBetween([A], "2026-04-30", "2026-04-01")).toEqual([]);
  });

  it("corte siguiente y anterior a una fecha", () => {
    expect(nextClosingOnOrAfter([A], "2026-03-10")).toBe("2026-03-15");
    expect(nextClosingOnOrAfter([A], "2026-03-15")).toBe("2026-03-15");
    expect(nextClosingOnOrAfter([A], "2026-03-16")).toBe("2026-04-15");
    expect(previousClosingBefore([A], "2026-03-15")).toBe("2026-02-15");
    expect(previousClosingBefore([A], "2026-01-10")).toBeNull();
  });

  it("regla vigente en una fecha", () => {
    const later = { ...A, effectiveFrom: "2026-03-20", closingDay: 25 };
    expect(cycleOn([A, later], "2025-12-31")).toBeNull();
    expect(cycleOn([later, A], "2026-03-19")).toBe(A);
    expect(cycleOn([A, later], "2026-03-20")).toBe(later);
  });
});

describe("fecha límite de pago", () => {
  it("N días después del corte, también cruzando de año", () => {
    expect(dueDateFor(A, "2026-03-15")).toBe("2026-03-30");
    expect(dueDateFor({ ...A, dueDaysAfterClosing: 20 }, "2026-12-15")).toBe("2027-01-04");
  });

  it("día fijo: el primero después del corte (mismo mes o el siguiente)", () => {
    const fixed = { closingDay: 15, dueDay: 30, dueDaysAfterClosing: null };
    expect(dueDateFor(fixed, "2026-03-15")).toBe("2026-03-30");
    // Febrero no tiene 30: el 28, que sigue siendo después del corte.
    expect(dueDateFor(fixed, "2026-02-15")).toBe("2026-02-28");
  });

  it("día fijo antes del día de corte: va al mes siguiente (y al año siguiente en diciembre)", () => {
    const fixed = { closingDay: 30, dueDay: 15, dueDaysAfterClosing: null };
    expect(dueDateFor(fixed, "2026-01-30")).toBe("2026-02-15");
    expect(dueDateFor(fixed, "2026-02-28")).toBe("2026-03-15");
    expect(dueDateFor(fixed, "2026-12-30")).toBe("2027-01-15");
  });
});

describe("periodo (extracto) de un movimiento", () => {
  it("del día siguiente al corte anterior hasta el corte, con su fecha límite", () => {
    expect(statementPeriodFor([A], "2026-03-10")).toEqual({
      periodStart: "2026-02-16",
      closingDate: "2026-03-15",
      dueDate: "2026-03-30",
    });
  });

  it("una compra del día de corte entra en ese extracto; la del día siguiente, en el próximo", () => {
    expect(statementPeriodFor([A], "2026-03-15")?.closingDate).toBe("2026-03-15");
    expect(statementPeriodFor([A], "2026-03-16")).toMatchObject({
      periodStart: "2026-03-16",
      closingDate: "2026-04-15",
    });
  });

  it("el primer extracto empieza cuando se registró la tarjeta (o con la compra anterior)", () => {
    expect(periodEndingOn([A], "2026-01-15")?.periodStart).toBe("2026-01-01");
    expect(statementPeriodFor([A], "2025-12-20")).toEqual({
      periodStart: "2025-12-20",
      closingDate: "2026-01-15",
      dueDate: "2026-01-30",
    });
  });

  it("sin reglas no hay periodo", () => {
    expect(statementPeriodFor([], "2026-03-10")).toBeNull();
    expect(periodEndingOn([], "2026-03-15")).toBeNull();
  });
});

describe("cambio de fecha de corte (historial)", () => {
  it("a un día más tarde: el mes del cambio tiene el último corte viejo y el primero nuevo", () => {
    const D: CycleRule = { effectiveFrom: "2026-03-20", closingDay: 25, dueDay: null, dueDaysAfterClosing: 10 };
    expect(closingDatesBetween([A, D], "2026-01-01", "2026-05-31")).toEqual([
      "2026-01-15",
      "2026-02-15",
      "2026-03-15",
      "2026-03-25",
      "2026-04-25",
      "2026-05-25",
    ]);
    // Una compra del 18/03 cierra con la regla nueva y paga con su plazo (10 días).
    expect(statementPeriodFor([A, D], "2026-03-18")).toEqual({
      periodStart: "2026-03-16",
      closingDate: "2026-03-25",
      dueDate: "2026-04-04",
    });
    // Los extractos anteriores no cambian.
    expect(periodEndingOn([A, D], "2026-03-15")).toEqual({
      periodStart: "2026-02-16",
      closingDate: "2026-03-15",
      dueDate: "2026-03-30",
    });
  });

  it("a un día más temprano que ya pasó ese mes: el primer corte nuevo es el mes siguiente", () => {
    const E: CycleRule = { effectiveFrom: "2026-03-20", closingDay: 10, dueDay: 25, dueDaysAfterClosing: null };
    expect(closingDatesBetween([A, E], "2026-01-01", "2026-05-31")).toEqual([
      "2026-01-15",
      "2026-02-15",
      "2026-03-15",
      "2026-04-10",
      "2026-05-10",
    ]);
    expect(statementPeriodFor([A, E], "2026-03-25")).toEqual({
      periodStart: "2026-03-16",
      closingDate: "2026-04-10",
      dueDate: "2026-04-25",
    });
  });

  it("si la regla nueva aplica antes del corte viejo del mes, ese mes ya corta con la nueva", () => {
    const F: CycleRule = { effectiveFrom: "2026-03-10", closingDay: 25, dueDay: null, dueDaysAfterClosing: 10 };
    expect(closingDatesBetween([A, F], "2026-02-01", "2026-04-30")).toEqual(["2026-02-15", "2026-03-25", "2026-04-25"]);
  });
});

describe("periodos ya cerrados (para el cron)", () => {
  it("solo los cortes anteriores a hoy: el día de corte el periodo sigue abierto", () => {
    expect(closedPeriodsBetween([A], "2026-01-01", "2026-03-15").map((p) => p.closingDate)).toEqual([
      "2026-01-15",
      "2026-02-15",
    ]);
    expect(closedPeriodsBetween([A], "2026-01-01", "2026-03-16").map((p) => p.closingDate)).toContain("2026-03-15");
  });

  it("recupera varios cortes perdidos desde una fecha", () => {
    const periods = closedPeriodsBetween([A], "2026-02-01", "2026-05-20");
    expect(periods.map((p) => p.closingDate)).toEqual(["2026-02-15", "2026-03-15", "2026-04-15", "2026-05-15"]);
    expect(periods[1]).toEqual({ periodStart: "2026-02-16", closingDate: "2026-03-15", dueDate: "2026-03-30" });
  });
});
