import { addDays, addMonths, monthKey, monthRange, type IsoDate, type MonthKey } from "@/lib/dates";

/**
 * Ciclo de facturación de una tarjeta de crédito (D-28). Puro: sin BD.
 *
 * - Día de corte 1–31; en meses más cortos el corte es el último día (corte 31 → 30/04, 28/02).
 * - Fecha límite de pago como **día fijo del mes** (el primero después del corte) o **N días después del corte**.
 * - Historial con "aplica desde": cada regla genera los cortes que caen desde su `effectiveFrom` hasta el inicio de
 *   la siguiente. En el mes del cambio puede haber dos cortes (el último con la regla vieja y el primero con la nueva).
 * - Un periodo va del día siguiente al corte anterior hasta su corte (inclusive): una compra hecha el día de corte
 *   entra en ese extracto.
 */

export type CycleRule = {
  effectiveFrom: IsoDate;
  closingDay: number;
  dueDay: number | null;
  dueDaysAfterClosing: number | null;
};

export type StatementPeriod = {
  /** Primer día del periodo (día siguiente al corte anterior). */
  periodStart: IsoDate;
  closingDate: IsoDate;
  dueDate: IsoDate;
};

/** Máximo de días entre el corte y la fecha límite (los bancos usan entre 10 y 25). */
export const MAX_DUE_DAYS_AFTER_CLOSING = 60;

/** Mensaje de error si la regla no es válida; null si está bien. */
export function validateCycleRule(rule: Omit<CycleRule, "effectiveFrom">): string | null {
  const isDay = (n: number) => Number.isInteger(n) && n >= 1 && n <= 31;
  if (!isDay(rule.closingDay)) return "El día de corte debe estar entre 1 y 31";
  const hasDay = rule.dueDay !== null;
  const hasDays = rule.dueDaysAfterClosing !== null;
  if (hasDay === hasDays) return "Indica la fecha límite como día del mes o como días después del corte (solo una)";
  if (hasDay && !isDay(rule.dueDay!)) return "El día de pago debe estar entre 1 y 31";
  if (
    hasDays &&
    !(
      Number.isInteger(rule.dueDaysAfterClosing) &&
      rule.dueDaysAfterClosing! >= 1 &&
      rule.dueDaysAfterClosing! <= MAX_DUE_DAYS_AFTER_CLOSING
    )
  ) {
    return `Los días después del corte deben estar entre 1 y ${MAX_DUE_DAYS_AFTER_CLOSING}`;
  }
  return null;
}

/** El día `day` de un mes, o el último día si el mes es más corto. */
export function dayInMonth(month: MonthKey, day: number): IsoDate {
  const last = monthRange(month).to;
  return Number(last.slice(8, 10)) < day ? last : `${month}-${String(day).padStart(2, "0")}`;
}

function sorted(cycles: readonly CycleRule[]): CycleRule[] {
  return [...cycles].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
}

/** Regla vigente en una fecha: la de mayor `effectiveFrom` ≤ fecha (null si ninguna). */
export function cycleOn(cycles: readonly CycleRule[], date: IsoDate): CycleRule | null {
  let best: CycleRule | null = null;
  for (const c of cycles) {
    if (c.effectiveFrom <= date && (!best || c.effectiveFrom > best.effectiveFrom)) best = c;
  }
  return best;
}

/** Todas las fechas de corte en [from, to], ordenadas. */
export function closingDatesBetween(cycles: readonly CycleRule[], from: IsoDate, to: IsoDate): IsoDate[] {
  if (from > to) return [];
  const rules = sorted(cycles);
  const out: IsoDate[] = [];
  rules.forEach((rule, i) => {
    const next = rules[i + 1];
    const start = rule.effectiveFrom > from ? rule.effectiveFrom : from;
    for (let m = monthKey(start); m <= monthKey(to); m = addMonths(m, 1)) {
      const closing = dayInMonth(m, rule.closingDay);
      if (closing < rule.effectiveFrom || closing < from || closing > to) continue;
      if (next && closing >= next.effectiveFrom) break;
      out.push(closing);
    }
  });
  return [...new Set(out)].sort();
}

/** Primer corte en o después de `date` (null si no hay reglas). */
export function nextClosingOnOrAfter(cycles: readonly CycleRule[], date: IsoDate): IsoDate | null {
  return closingDatesBetween(cycles, date, addDays(date, 93))[0] ?? null;
}

/** Último corte antes de `date` (null si no hay). */
export function previousClosingBefore(cycles: readonly CycleRule[], date: IsoDate): IsoDate | null {
  return closingDatesBetween(cycles, addDays(date, -93), addDays(date, -1)).at(-1) ?? null;
}

/** Fecha límite de pago de un corte con la regla que lo generó. */
export function dueDateFor(rule: Omit<CycleRule, "effectiveFrom">, closingDate: IsoDate): IsoDate {
  if (rule.dueDaysAfterClosing !== null) return addDays(closingDate, rule.dueDaysAfterClosing);
  const month = monthKey(closingDate);
  const sameMonth = dayInMonth(month, rule.dueDay!);
  return sameMonth > closingDate ? sameMonth : dayInMonth(addMonths(month, 1), rule.dueDay!);
}

/** Periodo (extracto) que termina en un corte dado. */
export function periodEndingOn(cycles: readonly CycleRule[], closingDate: IsoDate): StatementPeriod | null {
  const rule = cycleOn(cycles, closingDate);
  if (!rule) return null;
  const previous = previousClosingBefore(cycles, closingDate);
  const first = sorted(cycles)[0].effectiveFrom;
  return {
    periodStart: previous ? addDays(previous, 1) : first < closingDate ? first : closingDate,
    closingDate,
    dueDate: dueDateFor(rule, closingDate),
  };
}

/** Periodo al que pertenece un movimiento de esa fecha (el que cierra en el primer corte ≥ fecha). */
export function statementPeriodFor(cycles: readonly CycleRule[], date: IsoDate): StatementPeriod | null {
  const closing = nextClosingOnOrAfter(cycles, date);
  if (!closing) return null;
  const period = periodEndingOn(cycles, closing);
  // Un movimiento anterior al inicio de la tarjeta entra en su primer extracto.
  return period && date < period.periodStart ? { ...period, periodStart: date } : period;
}

/**
 * Periodos ya cerrados (corte antes de `today`) con corte desde `from`: los que el cron debe crear si faltan.
 * El día de corte el periodo sigue abierto; se cierra al día siguiente.
 */
export function closedPeriodsBetween(cycles: readonly CycleRule[], from: IsoDate, today: IsoDate): StatementPeriod[] {
  return closingDatesBetween(cycles, from, addDays(today, -1))
    .map((closing) => periodEndingOn(cycles, closing))
    .filter((p): p is StatementPeriod => p !== null);
}
