import { formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/money";
import type { InstallmentStatus } from "./installments";
import type { LoanDirection } from "./ledger-events";
import { LOAN_INTEREST_BASE_LABELS, type LoanStatus, type LoanTerms } from "./loan";

/** Textos de préstamos para la UI y el bot. Puro. */

export const LOAN_DIRECTION_LABELS: Record<LoanDirection, string> = {
  RECEIVABLE: "Me deben",
  PAYABLE: "Debo",
};

/** Estado del préstamo; el cierre sin pagar depende de quién debía. */
export function loanStatusLabel(status: LoanStatus, direction: LoanDirection): string {
  if (status === "WRITTEN_OFF") return direction === "RECEIVABLE" ? "Dado por perdido" : "Perdonada";
  return { CURRENT: "Al día", OVERDUE: "Atrasado", SETTLED: "Saldado" }[status];
}

export const INSTALLMENT_STATUS_LABELS: Record<InstallmentStatus, string> = {
  PAID: "Pagada",
  PARTIAL: "Parcial",
  PENDING: "Pendiente",
  OVERDUE: "Vencida",
};

/** "2 % mensual sobre el saldo" o "Sin interés". */
export function describeLoanRate(t: Pick<LoanTerms, "monthlyRatePct" | "interestBase">): string {
  if (t.monthlyRatePct <= 0) return "Sin interés";
  return `${formatNumber(t.monthlyRatePct, 4)} % mensual ${LOAN_INTEREST_BASE_LABELS[t.interestBase].toLowerCase()}`;
}

/** "4 cuotas fijas, el día 1" o "Cuando se pueda" (con la fecha esperada, si hay). */
export function describeLoanRepayment(
  t: Pick<LoanTerms, "repayment" | "installments" | "interestDay" | "expectedPayoffDate">,
): string {
  if (t.repayment === "INSTALLMENTS") {
    const n = t.installments ?? 0;
    return `${n} ${n === 1 ? "cuota fija" : "cuotas fijas"}, el día ${t.interestDay}`;
  }
  return t.expectedPayoffDate
    ? `Cuando se pueda (se espera el ${formatDate(t.expectedPayoffDate)})`
    : "Cuando se pueda";
}
