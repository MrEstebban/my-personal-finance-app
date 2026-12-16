import { addDays, type IsoDate } from "@/lib/dates";
import { monthlyRateFromEa } from "@/lib/finance";
import { round2 } from "@/lib/money";
import { closingDatesBetween, type CycleRule } from "./cycle";

/**
 * Compras diferidas a cuotas (paso 18.13). Puro: sin BD.
 *
 * La compra entra completa a la deuda el día en que se hace; cada corte factura el capital de una cuota y sus
 * intereses. La cuota k se factura en el k-ésimo corte desde la compra (un corte el mismo día de la compra cuenta) y
 * sus intereses son el capital pendiente antes de la cuota × la tasa M.V. equivalente a la E.A. de la compra.
 */

export const INSTALLMENT_METHODS = ["FIXED_PRINCIPAL", "FIXED_PAYMENT"] as const;
export type InstallmentMethod = (typeof INSTALLMENT_METHODS)[number];

export const INSTALLMENT_METHOD_LABELS: Record<InstallmentMethod, string> = {
  FIXED_PRINCIPAL: "Abono fijo a capital",
  FIXED_PAYMENT: "Cuota fija",
};

export const MIN_INSTALLMENTS = 2;
export const MAX_INSTALLMENTS = 48;

export type InstallmentRow = {
  number: number;
  /** Capital de la cuota. */
  principal: number;
  interest: number;
  /** Capital + intereses. */
  payment: number;
  /** Capital que queda por pagar después de esta cuota. */
  balance: number;
};

export type AmortizationInput = {
  amount: number;
  installments: number;
  /** Tasa E.A. en porcentaje (0 = sin intereses). */
  rateEa: number;
  method: InstallmentMethod;
};

/**
 * Tabla de amortización:
 * - Abono fijo a capital: capital = monto / cuotas; la cuota baja a medida que bajan los intereses.
 * - Cuota fija (sistema francés): cuota = monto × i / (1 − (1 + i)^−n); al principio es casi toda intereses.
 * La última cuota salda el capital que quede (absorbe el redondeo a centavos).
 */
export function amortizationSchedule({ amount, installments, rateEa, method }: AmortizationInput): InstallmentRow[] {
  const n = Math.max(1, Math.floor(installments));
  const i = monthlyRateFromEa(rateEa);
  const total = round2(amount);
  const fixedPayment = i === 0 ? total / n : (total * i) / (1 - Math.pow(1 + i, -n));
  const rows: InstallmentRow[] = [];
  let balance = total;
  for (let k = 1; k <= n; k++) {
    const interest = round2(balance * i);
    const scheduled = method === "FIXED_PRINCIPAL" ? total / n : fixedPayment - interest;
    const principal = k === n ? balance : round2(Math.min(balance, Math.max(0, scheduled)));
    balance = round2(balance - principal);
    rows.push({ number: k, principal, interest, payment: round2(principal + interest), balance });
  }
  return rows;
}

export type InstallmentPlanInput = AmortizationInput & {
  purchaseDate: IsoDate;
  /** Día en que se pagó el saldo por anticipado (null si sigue vigente). */
  settledOn: IsoDate | null;
};

export type ScheduledInstallment = InstallmentRow & {
  /** Corte en el que se factura la cuota. */
  closingDate: IsoDate;
  /** No se factura: el saldo se pagó por anticipado antes de este corte. */
  cancelled: boolean;
};

/** Tabla de amortización con el corte de cada cuota. */
export function installmentSchedule(plan: InstallmentPlanInput, cycles: readonly CycleRule[]): ScheduledInstallment[] {
  const rows = amortizationSchedule(plan);
  const closings = closingDatesBetween(cycles, plan.purchaseDate, addDays(plan.purchaseDate, 31 * (rows.length + 1)));
  return rows.flatMap((row, idx) => {
    const closingDate = closings[idx];
    if (!closingDate) return [];
    return [{ ...row, closingDate, cancelled: plan.settledOn !== null && closingDate >= plan.settledOn }];
  });
}

export type InstallmentStatus = {
  /** Cuotas facturadas en cortes hasta la fecha (inclusive). */
  billedCount: number;
  /** Capital que aún no se factura: sigue en la deuda, pero no en el extracto. */
  unbilledPrincipal: number;
  /** Próxima cuota por facturar (null si ya terminó o se pagó por anticipado). */
  next: ScheduledInstallment | null;
};

/** Cómo va una compra diferida en una fecha. */
export function installmentStatusAt(
  schedule: readonly ScheduledInstallment[],
  plan: { amount: number; settledOn: IsoDate | null },
  date: IsoDate,
): InstallmentStatus {
  const active = schedule.filter((r) => !r.cancelled);
  const billed = active.filter((r) => r.closingDate <= date);
  if (plan.settledOn !== null && plan.settledOn <= date) {
    return { billedCount: billed.length, unbilledPrincipal: 0, next: null };
  }
  const billedPrincipal = billed.reduce((sum, r) => sum + r.principal, 0);
  return {
    billedCount: billed.length,
    unbilledPrincipal: round2(Math.max(0, plan.amount - billedPrincipal)),
    next: active.find((r) => r.closingDate > date) ?? null,
  };
}

/**
 * Cuotas cuyos intereses ya se causaron: su corte es anterior a `today` (el extracto ya cerró), no se canceló por un
 * pago anticipado y tiene intereses.
 */
export function dueInterestCharges(schedule: readonly ScheduledInstallment[], today: IsoDate): ScheduledInstallment[] {
  return schedule.filter((r) => !r.cancelled && r.closingDate < today && r.interest > 0);
}

/** Cuota (capital + intereses) que se factura en un corte, o null si ese corte no factura ninguna. */
export function installmentBilledOn(
  schedule: readonly ScheduledInstallment[],
  closingDate: IsoDate,
): ScheduledInstallment | null {
  return schedule.find((r) => !r.cancelled && r.closingDate === closingDate) ?? null;
}

/** Saldo facturado al corte: la deuda menos el capital diferido que aún no se factura (nunca negativo). */
export function billedBalance(debt: number, unbilledPrincipal: number): number {
  return round2(Math.max(0, debt - unbilledPrincipal));
}
