import { addDays, type IsoDate } from "@/lib/dates";
import { round2 } from "@/lib/money";
import type { LoanInstallmentState } from "./installments";
import type { LoanTerms } from "./loan";

/**
 * Recordatorios de cobro (me deben) y de pago (debo) de los préstamos (paso 19.8, D-34). Puro: sin BD ni Telegram.
 *
 * Se avisa antes de cada fecha de cobro o pago (una cuota o, si se paga cuando se pueda, la fecha esperada): unos días
 * antes, el mismo día y una vez cuando ya pasó sin cubrirse. `lastReminderOn` (el último día en que se avisó, uno por
 * préstamo) evita repetir y permite recuperar un aviso si el cron no corrió ese día.
 */

export type LoanReminderKind = "SOON" | "TODAY" | "OVERDUE";

/** Opciones de "días antes" en Preferencias (null = sin recordatorios). */
export const LOAN_REMINDER_DAY_OPTIONS = [1, 2, 3, 5, 7] as const;
export const DEFAULT_LOAN_REMINDER_DAYS = 3;

export type LoanDueDates = {
  /** La próxima fecha de cobro o pago que aún no pasa, con lo que falta de ella. */
  upcoming: { date: IsoDate; amount: number; installment: number | null } | null;
  /** Lo vencido sin cubrir: la fecha más reciente, cuánto suma y cuántas cuotas (0 si es la fecha esperada). */
  overdue: { lastDate: IsoDate; amount: number; installments: number } | null;
};

/** Fechas de cobro o pago de un préstamo con saldo (`owed`); sin saldo, ninguna. */
export function loanDueDates(
  terms: Pick<LoanTerms, "repayment" | "expectedPayoffDate">,
  installments: readonly LoanInstallmentState[],
  owed: number,
  today: IsoDate,
): LoanDueDates {
  if (owed <= 0) return { upcoming: null, overdue: null };
  if (terms.repayment === "INSTALLMENTS") {
    const late = installments.filter((i) => i.status === "OVERDUE");
    const next = installments.find((i) => i.remaining > 0 && i.dueDate >= today);
    return {
      upcoming: next ? { date: next.dueDate, amount: next.remaining, installment: next.number } : null,
      overdue: late.length
        ? {
            lastDate: late[late.length - 1].dueDate,
            amount: round2(late.reduce((sum, i) => sum + i.remaining, 0)),
            installments: late.length,
          }
        : null,
    };
  }
  const expected = terms.expectedPayoffDate;
  if (!expected) return { upcoming: null, overdue: null };
  return today > expected
    ? { upcoming: null, overdue: { lastDate: expected, amount: owed, installments: 0 } }
    : { upcoming: { date: expected, amount: owed, installment: null }, overdue: null };
}

/**
 * El aviso que toca hoy, o null. La próxima fecha manda (pronto u hoy); si no toca, un aviso de atraso por cada fecha
 * vencida nueva (desde el día siguiente, una sola vez aunque el cron no haya corrido ese día).
 */
export function loanReminderKind({
  due,
  lastReminderOn,
  daysBefore,
  today,
}: {
  due: LoanDueDates;
  lastReminderOn: IsoDate | null;
  daysBefore: number;
  today: IsoDate;
}): LoanReminderKind | null {
  const notSince = (date: IsoDate) => lastReminderOn === null || lastReminderOn < date;
  if (due.upcoming) {
    const date = due.upcoming.date;
    if (today === date && notSince(today)) return "TODAY";
    const windowStart = addDays(date, -daysBefore);
    if (today < date && today >= windowStart && notSince(windowStart)) return "SOON";
  }
  if (due.overdue && notSince(addDays(due.overdue.lastDate, 1))) return "OVERDUE";
  return null;
}
