import { describe, expect, it } from "vitest";
import { installmentStates, loanInstallmentSchedule } from "./installments";
import { loanDueDates, loanReminderKind, type LoanDueDates } from "./reminders";

const TODAY = "2026-12-23";

describe("loanDueDates", () => {
  const terms = { monthlyRatePct: 0, interestBase: "OUTSTANDING", interestDay: 10, installments: 3 } as const;
  // Cuotas de 100.000 el 10/11, 10/12 y 10/01.
  const schedule = loanInstallmentSchedule({ ...terms, firstDueDate: "2026-11-10" }, 300_000);

  it("cuotas fijas: la próxima que no ha pasado y lo vencido (la fecha más reciente, cuánto y cuántas)", () => {
    const states = installmentStates(schedule, 50_000, TODAY);
    expect(loanDueDates({ repayment: "INSTALLMENTS", expectedPayoffDate: null }, states, 250_000, TODAY)).toEqual({
      upcoming: { date: "2027-01-10", amount: 100_000, installment: 3 },
      overdue: { lastDate: "2026-12-10", amount: 150_000, installments: 2 },
    });
    // Al día: sin atraso; la cuota de hoy todavía es la próxima.
    const onTime = installmentStates(schedule, 200_000, "2027-01-10");
    expect(
      loanDueDates({ repayment: "INSTALLMENTS", expectedPayoffDate: null }, onTime, 100_000, "2027-01-10"),
    ).toEqual({ upcoming: { date: "2027-01-10", amount: 100_000, installment: 3 }, overdue: null });
  });

  it("cuando se pueda: la fecha acordada (próxima o vencida) por todo lo que se debe; sin fecha o sin saldo, nada", () => {
    const flexible = (expectedPayoffDate: string | null) => ({ repayment: "FLEXIBLE" as const, expectedPayoffDate });
    expect(loanDueDates(flexible("2026-12-23"), [], 80_000, TODAY)).toEqual({
      upcoming: { date: "2026-12-23", amount: 80_000, installment: null },
      overdue: null,
    });
    expect(loanDueDates(flexible("2026-12-22"), [], 80_000, TODAY)).toEqual({
      upcoming: null,
      overdue: { lastDate: "2026-12-22", amount: 80_000, installments: 0 },
    });
    expect(loanDueDates(flexible(null), [], 80_000, TODAY)).toEqual({ upcoming: null, overdue: null });
    expect(loanDueDates(flexible("2026-12-22"), [], 0, TODAY)).toEqual({ upcoming: null, overdue: null });
  });
});

describe("loanReminderKind", () => {
  const upcoming = (date: string): LoanDueDates => ({ upcoming: { date, amount: 1, installment: 1 }, overdue: null });
  const overdue = (lastDate: string): LoanDueDates => ({
    upcoming: null,
    overdue: { lastDate, amount: 1, installments: 1 },
  });
  const kind = (due: LoanDueDates, today: string, lastReminderOn: string | null = null) =>
    loanReminderKind({ due, lastReminderOn, daysBefore: 3, today });

  it("unos días antes (una vez en la ventana, aunque el cron no corriera el primer día) y el mismo día", () => {
    expect(kind(upcoming("2026-12-26"), "2026-12-22")).toBeNull();
    expect(kind(upcoming("2026-12-26"), "2026-12-23")).toBe("SOON");
    expect(kind(upcoming("2026-12-26"), "2026-12-24", "2026-12-23")).toBeNull();
    expect(kind(upcoming("2026-12-26"), "2026-12-25")).toBe("SOON");
    expect(kind(upcoming("2026-12-26"), "2026-12-26", "2026-12-23")).toBe("TODAY");
    expect(kind(upcoming("2026-12-26"), "2026-12-26", "2026-12-26")).toBeNull();
  });

  it("atrasado: una vez por cada fecha vencida nueva, desde el día siguiente", () => {
    expect(kind(overdue("2026-12-26"), "2026-12-27", "2026-12-26")).toBe("OVERDUE");
    expect(kind(overdue("2026-12-26"), "2026-12-30")).toBe("OVERDUE");
    expect(kind(overdue("2026-12-26"), "2026-12-30", "2026-12-27")).toBeNull();
    // La cuota siguiente vence sin pagarse: aviso nuevo.
    expect(kind(overdue("2027-01-26"), "2027-01-27", "2026-12-27")).toBe("OVERDUE");
  });

  it("la próxima fecha manda; si no toca, el atraso pendiente", () => {
    const both: LoanDueDates = { ...upcoming("2027-01-10"), overdue: overdue("2026-12-10").overdue };
    expect(kind(both, "2027-01-08", "2026-12-11")).toBe("SOON");
    expect(kind(both, "2027-01-09", "2027-01-08")).toBeNull();
    expect(kind(both, "2026-12-20", null)).toBe("OVERDUE");
  });
});
