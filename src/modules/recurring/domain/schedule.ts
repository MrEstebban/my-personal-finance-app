import {
  addDays,
  addMonths,
  monthKey,
  monthRange,
  type IsoDate,
} from "@/lib/dates";

/**
 * Calendario de reglas recurrentes (salario, arriendo, suscripciones).
 * Puro: sin BD. Las fechas son ISO `YYYY-MM-DD`.
 */

export type Frequency = "DAILY" | "WEEKLY" | "BIWEEKLY" | "MONTHLY";

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  DAILY: "Diario",
  WEEKLY: "Semanal",
  BIWEEKLY: "Quincenal (cada 14 días)",
  MONTHLY: "Mensual",
};

/** Máximo de ocurrencias que se ponen al día en una sola corrida. */
export const MAX_CATCH_UP = 60;

function lastDayOfMonth(iso: IsoDate): number {
  return Number(monthRange(monthKey(iso)).to.slice(8, 10));
}

/**
 * Siguiente fecha después de `date`. En MONTHLY se conserva el día
 * (`anchorDay`, por defecto el de `date`) ajustado al último día del mes:
 * 31/01 → 28/02 → 31/03 si el ancla es 31.
 */
export function nextOccurrence(
  date: IsoDate,
  frequency: Frequency,
  anchorDay?: number,
): IsoDate {
  switch (frequency) {
    case "DAILY":
      return addDays(date, 1);
    case "WEEKLY":
      return addDays(date, 7);
    case "BIWEEKLY":
      return addDays(date, 14);
    case "MONTHLY": {
      const day = anchorDay ?? Number(date.slice(8, 10));
      const key = addMonths(monthKey(date), 1);
      const last = lastDayOfMonth(`${key}-01`);
      return `${key}-${String(Math.min(day, last)).padStart(2, "0")}`;
    }
  }
}

/**
 * Día ancla de una regla mensual. Si `nextDate` cae en el último día del mes
 * (posible recorte de un 29/30/31) y hay una referencia mayor (día de su
 * primer movimiento), se usa esa; si no, el día de `nextDate`.
 */
export function resolveAnchorDay(
  nextDate: IsoDate,
  referenceDay: number | null,
): number {
  const day = Number(nextDate.slice(8, 10));
  if (referenceDay && referenceDay > day && day === lastDayOfMonth(nextDate))
    return referenceDay;
  return day;
}

export type ScheduleRule = {
  nextDate: IsoDate;
  endDate: IsoDate | null;
  frequency: Frequency;
  anchorDay?: number;
};

/**
 * Ocurrencias pendientes (≤ hoy y ≤ endDate) y la nueva `nextDate`.
 * `finished` indica que la regla ya pasó su fecha final.
 */
export function dueOccurrences(
  rule: ScheduleRule,
  today: IsoDate,
  cap = MAX_CATCH_UP,
): { dates: IsoDate[]; nextDate: IsoDate; finished: boolean } {
  const anchor =
    rule.frequency === "MONTHLY"
      ? (rule.anchorDay ?? Number(rule.nextDate.slice(8, 10)))
      : undefined;
  const dates: IsoDate[] = [];
  let cursor = rule.nextDate;
  while (
    cursor <= today &&
    (!rule.endDate || cursor <= rule.endDate) &&
    dates.length < cap
  ) {
    dates.push(cursor);
    cursor = nextOccurrence(cursor, rule.frequency, anchor);
  }
  return {
    dates,
    nextDate: cursor,
    finished: Boolean(rule.endDate && cursor > rule.endDate),
  };
}

/** Próximas `count` fechas desde `nextDate` (para mostrar en la UI). */
export function upcomingDates(rule: ScheduleRule, count: number): IsoDate[] {
  const anchor =
    rule.frequency === "MONTHLY"
      ? (rule.anchorDay ?? Number(rule.nextDate.slice(8, 10)))
      : undefined;
  const out: IsoDate[] = [];
  let cursor = rule.nextDate;
  while (out.length < count && (!rule.endDate || cursor <= rule.endDate)) {
    out.push(cursor);
    cursor = nextOccurrence(cursor, rule.frequency, anchor);
  }
  return out;
}

/**
 * Qué hacer con una regla en una corrida: fechas a crear (las pendientes menos
 * las que ya tienen movimiento: idempotencia), la nueva `nextDate` y si termina.
 * `referenceDay` = día del primer movimiento generado (recupera el ancla 29/30/31).
 */
export function planRun(
  rule: Omit<ScheduleRule, "anchorDay">,
  today: IsoDate,
  existingDates: ReadonlySet<IsoDate>,
  referenceDay: number | null,
): {
  create: IsoDate[];
  skipped: IsoDate[];
  nextDate: IsoDate;
  finished: boolean;
} {
  const anchorDay =
    rule.frequency === "MONTHLY"
      ? resolveAnchorDay(rule.nextDate, referenceDay)
      : undefined;
  const due = dueOccurrences({ ...rule, anchorDay }, today);
  return {
    create: due.dates.filter((d) => !existingDates.has(d)),
    skipped: due.dates.filter((d) => existingDates.has(d)),
    nextDate: due.nextDate,
    finished: due.finished,
  };
}
