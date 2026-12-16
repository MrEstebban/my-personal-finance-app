import { describe, expect, it } from "vitest";
import { monthlyRateFromEa } from "@/lib/finance";
import type { CycleRule } from "./cycle";
import {
  amortizationSchedule,
  billedBalance,
  dueInterestCharges,
  installmentBilledOn,
  installmentSchedule,
  installmentStatusAt,
  type InstallmentPlanInput,
} from "./installments";

/** E.A. equivalente al 2 % M.V. */
const EA_2_MV = (Math.pow(1.02, 12) - 1) * 100;
/** Corte el 15. */
const CYCLE: CycleRule[] = [{ effectiveFrom: "2026-01-01", closingDay: 15, dueDay: null, dueDaysAfterClosing: 15 }];

const sum = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;

describe("tasa M.V. desde la E.A.", () => {
  it("26,82 % E.A. ≈ 2 % M.V.; 0 % es 0", () => {
    expect(monthlyRateFromEa(EA_2_MV)).toBeCloseTo(0.02, 12);
    expect(monthlyRateFromEa(26.8242)).toBeCloseTo(0.02, 6);
    expect(monthlyRateFromEa(0)).toBe(0);
  });
});

describe("tabla de amortización", () => {
  it("abono fijo a capital: capital igual cada mes, intereses sobre el saldo y la cuota baja", () => {
    const rows = amortizationSchedule({
      amount: 1_200_000,
      installments: 12,
      rateEa: EA_2_MV,
      method: "FIXED_PRINCIPAL",
    });
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual({ number: 1, principal: 100_000, interest: 24_000, payment: 124_000, balance: 1_100_000 });
    expect(rows[1]).toMatchObject({ principal: 100_000, interest: 22_000, payment: 122_000, balance: 1_000_000 });
    expect(rows[11]).toMatchObject({ principal: 100_000, interest: 2_000, balance: 0 });
    // Intereses totales = 2 % × (1,2M + 1,1M + … + 0,1M) = 2 % × 7,8M.
    expect(sum(rows.map((r) => r.interest))).toBe(156_000);
  });

  it("cuota fija (francés): misma cuota cada mes y el capital crece", () => {
    const rows = amortizationSchedule({ amount: 1_000_000, installments: 3, rateEa: EA_2_MV, method: "FIXED_PAYMENT" });
    expect(rows.map((r) => r.payment)).toEqual([346_754.67, 346_754.67, 346_754.68]);
    expect(rows.map((r) => r.interest)).toEqual([20_000, 13_464.91, 6_799.11]);
    expect(rows.map((r) => r.principal)).toEqual([326_754.67, 333_289.76, 339_955.57]);
    expect(rows.at(-1)!.balance).toBe(0);
    expect(sum(rows.map((r) => r.principal))).toBe(1_000_000);
  });

  it("sin intereses las dos formas dan lo mismo; la última cuota absorbe el redondeo", () => {
    const input = { amount: 100_000, installments: 3, rateEa: 0 } as const;
    const fixed = amortizationSchedule({ ...input, method: "FIXED_PRINCIPAL" });
    const french = amortizationSchedule({ ...input, method: "FIXED_PAYMENT" });
    expect(fixed.map((r) => r.principal)).toEqual([33_333.33, 33_333.33, 33_333.34]);
    expect(french).toEqual(fixed);
    expect(fixed.every((r) => r.interest === 0)).toBe(true);
  });
});

const PLAN: InstallmentPlanInput = {
  amount: 1_200_000,
  installments: 3,
  rateEa: EA_2_MV,
  method: "FIXED_PRINCIPAL",
  purchaseDate: "2026-03-10",
  settledOn: null,
};

describe("cortes de cada cuota", () => {
  it("la cuota 1 se factura en el primer corte desde la compra; luego una por corte", () => {
    const schedule = installmentSchedule(PLAN, CYCLE);
    expect(schedule.map((r) => r.closingDate)).toEqual(["2026-03-15", "2026-04-15", "2026-05-15"]);
    expect(schedule.every((r) => !r.cancelled)).toBe(true);
  });

  it("una compra el mismo día del corte entra en ese extracto", () => {
    const schedule = installmentSchedule({ ...PLAN, purchaseDate: "2026-03-15" }, CYCLE);
    expect(schedule[0].closingDate).toBe("2026-03-15");
  });

  it("un pago anticipado cancela las cuotas de los cortes desde ese día", () => {
    const schedule = installmentSchedule({ ...PLAN, settledOn: "2026-04-15" }, CYCLE);
    expect(schedule.map((r) => r.cancelled)).toEqual([false, true, true]);
  });
});

describe("estado de la compra diferida", () => {
  const schedule = installmentSchedule(PLAN, CYCLE);

  it("antes del primer corte todo el capital está por facturar", () => {
    expect(installmentStatusAt(schedule, PLAN, "2026-03-14")).toMatchObject({
      billedCount: 0,
      unbilledPrincipal: 1_200_000,
      next: { number: 1, closingDate: "2026-03-15" },
    });
  });

  it("en cada corte (inclusive) se factura una cuota más", () => {
    expect(installmentStatusAt(schedule, PLAN, "2026-03-15")).toMatchObject({
      billedCount: 1,
      unbilledPrincipal: 800_000,
      next: { number: 2 },
    });
    expect(installmentStatusAt(schedule, PLAN, "2026-05-15")).toMatchObject({
      billedCount: 3,
      unbilledPrincipal: 0,
      next: null,
    });
  });

  it("pagada por anticipado: nada por facturar desde ese día", () => {
    const settled = { ...PLAN, settledOn: "2026-04-02" };
    const s = installmentSchedule(settled, CYCLE);
    expect(installmentStatusAt(s, settled, "2026-04-01")).toMatchObject({ unbilledPrincipal: 800_000 });
    expect(installmentStatusAt(s, settled, "2026-04-02")).toEqual({ billedCount: 1, unbilledPrincipal: 0, next: null });
  });
});

describe("intereses causados y cuota del extracto", () => {
  const schedule = installmentSchedule(PLAN, CYCLE);

  it("se causan los intereses de los cortes ya cerrados (desde el día siguiente al corte)", () => {
    expect(dueInterestCharges(schedule, "2026-03-15")).toEqual([]);
    expect(dueInterestCharges(schedule, "2026-03-16").map((r) => [r.number, r.interest])).toEqual([[1, 24_000]]);
    expect(dueInterestCharges(schedule, "2026-06-01").map((r) => r.interest)).toEqual([24_000, 16_000, 8_000]);
  });

  it("sin intereses o pagada por anticipado no se causa nada más", () => {
    const free = installmentSchedule({ ...PLAN, rateEa: 0 }, CYCLE);
    expect(dueInterestCharges(free, "2026-06-01")).toEqual([]);
    const settled = installmentSchedule({ ...PLAN, settledOn: "2026-04-02" }, CYCLE);
    expect(dueInterestCharges(settled, "2026-06-01").map((r) => r.number)).toEqual([1]);
  });

  it("la cuota del extracto es la de ese corte", () => {
    expect(installmentBilledOn(schedule, "2026-04-15")).toMatchObject({
      number: 2,
      principal: 400_000,
      payment: 416_000,
    });
    expect(installmentBilledOn(schedule, "2026-06-15")).toBeNull();
  });

  it("el saldo facturado descuenta el capital por facturar (nunca negativo)", () => {
    expect(billedBalance(1_224_000, 800_000)).toBe(424_000);
    expect(billedBalance(300_000, 800_000)).toBe(0);
  });
});
