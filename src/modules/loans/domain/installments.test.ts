import { describe, expect, it } from "vitest";
import { installmentStates, loanInstallmentSchedule, nextInstallment } from "./installments";
import type { LoanTerms } from "./loan";

const TERMS: LoanTerms = {
  startDate: "2026-10-05",
  monthlyRatePct: 2,
  interestBase: "OUTSTANDING",
  interestDay: 5,
  repayment: "INSTALLMENTS",
  installments: 3,
  firstDueDate: "2026-11-05",
  expectedPayoffDate: null,
};

describe("loanInstallmentSchedule", () => {
  it("sobre el saldo: cuota fija (francés), una por mes desde la primera", () => {
    const rows = loanInstallmentSchedule(TERMS, 1_000_000);
    expect(rows.map((r) => [r.number, r.dueDate, r.payment, r.interest])).toEqual([
      [1, "2026-11-05", 346_754.67, 20_000],
      [2, "2026-12-05", 346_754.67, 13_464.91],
      [3, "2027-01-05", 346_754.68, 6_799.11],
    ]);
  });

  it("sobre el monto prestado: capital / n + tasa × monto en todas", () => {
    const rows = loanInstallmentSchedule({ ...TERMS, interestBase: "ORIGINAL" }, 1_200_000);
    expect(rows.map((r) => r.payment)).toEqual([424_000, 424_000, 424_000]);
  });

  it("día de pago 31: en meses cortos el último día", () => {
    const rows = loanInstallmentSchedule({ ...TERMS, interestDay: 31, firstDueDate: "2027-01-31" }, 300_000);
    expect(rows.map((r) => r.dueDate)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });

  it("sin interés: el monto dividido en partes iguales", () => {
    const rows = loanInstallmentSchedule({ ...TERMS, monthlyRatePct: 0 }, 900_000);
    expect(rows.map((r) => r.payment)).toEqual([300_000, 300_000, 300_000]);
  });

  it("vacío si no hay número de cuotas, primera fecha o monto", () => {
    expect(loanInstallmentSchedule({ ...TERMS, installments: null }, 1_000_000)).toEqual([]);
    expect(loanInstallmentSchedule({ ...TERMS, firstDueDate: null }, 1_000_000)).toEqual([]);
    expect(loanInstallmentSchedule(TERMS, 0)).toEqual([]);
  });
});

describe("installmentStates", () => {
  const schedule = loanInstallmentSchedule({ ...TERMS, monthlyRatePct: 0 }, 900_000);
  const statuses = (paid: number, today: string) => installmentStates(schedule, paid, today).map((s) => s.status);

  it("sin abonos: pendientes hasta su fecha y vencidas desde el día siguiente", () => {
    expect(statuses(0, "2026-11-05")).toEqual(["PENDING", "PENDING", "PENDING"]);
    expect(statuses(0, "2026-11-06")).toEqual(["OVERDUE", "PENDING", "PENDING"]);
    expect(statuses(0, "2027-01-06")).toEqual(["OVERDUE", "OVERDUE", "OVERDUE"]);
  });

  it("lo abonado cubre las cuotas en orden (parcial antes de vencer, vencida después)", () => {
    expect(statuses(200_000, "2026-11-01")).toEqual(["PARTIAL", "PENDING", "PENDING"]);
    expect(statuses(200_000, "2026-11-10")).toEqual(["OVERDUE", "PENDING", "PENDING"]);
    expect(statuses(450_000, "2026-11-10")).toEqual(["PAID", "PARTIAL", "PENDING"]);
    const states = installmentStates(schedule, 450_000, "2026-11-10");
    expect(states.map((s) => [s.paid, s.remaining])).toEqual([
      [300_000, 0],
      [150_000, 150_000],
      [0, 300_000],
    ]);
  });

  it("un abono tarde también cubre la cuota vencida", () => {
    expect(statuses(300_000, "2026-12-20")).toEqual(["PAID", "OVERDUE", "PENDING"]);
  });

  it("la próxima cuota es la más antigua sin cubrir; pagado todo, ninguna", () => {
    expect(nextInstallment(installmentStates(schedule, 450_000, "2026-11-10"))).toMatchObject({
      number: 2,
      remaining: 150_000,
    });
    expect(nextInstallment(installmentStates(schedule, 900_000, "2026-11-10"))).toBeNull();
  });
});
