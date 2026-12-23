import { amortize, type AmortizationRow } from "@/lib/amortization";
import { addMonths, dayInMonth, monthKey, type IsoDate } from "@/lib/dates";
import { round2 } from "@/lib/money";
import type { LoanTerms } from "./loan";

/**
 * Cuotas fijas de un préstamo (D-33). Puro: sin BD.
 *
 * - Interés sobre el saldo: cuota fija por el **sistema francés** (la misma tabla de las compras diferidas, 18.13).
 * - Interés sobre el monto prestado: capital / n + tasa × monto en todas las cuotas (`FLAT`).
 * La cuota k vence k − 1 meses después de la primera, el día de pago (en meses cortos, el último día). Con abonos a
 * tiempo, los intereses causados cada mes (`accrueInterest`) coinciden con los de la tabla.
 */

export type LoanInstallment = AmortizationRow & { dueDate: IsoDate };

type ScheduleTerms = Pick<
  LoanTerms,
  "monthlyRatePct" | "interestBase" | "interestDay" | "installments" | "firstDueDate"
>;

/** Calendario de cuotas para `amount` prestado (vacío si no son cuotas fijas). */
export function loanInstallmentSchedule(t: ScheduleTerms, amount: number): LoanInstallment[] {
  if (!t.installments || !t.firstDueDate || amount <= 0) return [];
  const rows = amortize({
    amount,
    installments: t.installments,
    monthlyRate: t.monthlyRatePct / 100,
    method: t.interestBase === "ORIGINAL" ? "FLAT" : "FIXED_PAYMENT",
  });
  const first = monthKey(t.firstDueDate);
  return rows.map((row, k) => ({ ...row, dueDate: dayInMonth(addMonths(first, k), t.interestDay) }));
}

export type InstallmentStatus = "PAID" | "PARTIAL" | "PENDING" | "OVERDUE";

export type LoanInstallmentState = LoanInstallment & {
  /** Lo abonado que cubre esta cuota. */
  paid: number;
  remaining: number;
  status: InstallmentStatus;
};

/**
 * Estado de cada cuota: lo abonado (`totalPaid`, sin importar la fecha) va cubriendo las cuotas en orden. Vencida si
 * pasó su fecha (desde el día siguiente) sin cubrirse completa.
 */
export function installmentStates(
  schedule: readonly LoanInstallment[],
  totalPaid: number,
  today: IsoDate,
): LoanInstallmentState[] {
  let left = round2(Math.max(0, totalPaid));
  return schedule.map((row) => {
    const paid = round2(Math.min(left, row.payment));
    left = round2(left - paid);
    const remaining = round2(row.payment - paid);
    let status: InstallmentStatus;
    if (remaining === 0) status = "PAID";
    else if (today > row.dueDate) status = "OVERDUE";
    else status = paid > 0 ? "PARTIAL" : "PENDING";
    return { ...row, paid, remaining, status };
  });
}

/** La próxima cuota sin cubrir (la más antigua), o null si ya se cubrieron todas. */
export function nextInstallment(states: readonly LoanInstallmentState[]): LoanInstallmentState | null {
  return states.find((s) => s.remaining > 0) ?? null;
}
