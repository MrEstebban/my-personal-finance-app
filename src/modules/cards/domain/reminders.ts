import { addDays, type IsoDate } from "@/lib/dates";
import type { StatementStatus } from "./statement";

/**
 * Recordatorios de pago de tarjetas (paso 18.9). Puro: sin BD ni Telegram.
 *
 * Por extracto se envían, como mucho, tres avisos y solo si falta cubrir el mínimo (o el total, si no se conoce el
 * mínimo): unos días antes de la fecha límite, el mismo día y uno cuando ya venció. `lastReminderOn` (el último día
 * en que se avisó) evita repetir y permite recuperar un aviso si el cron no corrió ese día.
 */

export type CardReminderKind = "SOON" | "TODAY" | "OVERDUE";

/** Opciones de "días antes" en Preferencias (null = sin recordatorios). */
export const CARD_REMINDER_DAY_OPTIONS = [1, 2, 3, 5, 7] as const;
export const DEFAULT_CARD_REMINDER_DAYS = 3;

/** Estados en los que todavía hay que pagar para quedar al día. */
const NEEDS_PAYMENT: ReadonlySet<StatementStatus> = new Set(["PENDING", "PARTIAL", "OVERDUE"]);

export function cardReminderKind({
  status,
  dueDate,
  lastReminderOn,
  daysBefore,
  today,
}: {
  status: StatementStatus;
  dueDate: IsoDate;
  lastReminderOn: IsoDate | null;
  /** Días antes de la fecha límite para el primer aviso (null = sin ese aviso). */
  daysBefore: number | null;
  today: IsoDate;
}): CardReminderKind | null {
  if (!NEEDS_PAYMENT.has(status)) return null;
  const notSince = (date: IsoDate) => lastReminderOn === null || lastReminderOn < date;
  if (today > dueDate) {
    // Una sola vez después de vencer (aunque el cron no haya corrido el día siguiente).
    return status === "OVERDUE" && notSince(addDays(dueDate, 1)) ? "OVERDUE" : null;
  }
  if (today === dueDate) return notSince(today) ? "TODAY" : null;
  if (daysBefore === null) return null;
  const windowStart = addDays(dueDate, -daysBefore);
  return today >= windowStart && notSince(windowStart) ? "SOON" : null;
}
