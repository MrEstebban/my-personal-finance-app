import {
  addDays,
  addMonths,
  dayInMonth,
  diffDays,
  monthKey,
  monthRange,
  type IsoDate,
  type MonthKey,
} from "@/lib/dates";
import { round2 } from "@/lib/money";
import { loanState, type LoanEvent, type LoanState, type LoanTerms } from "./loan";

/**
 * Intereses de un préstamo (D-32). Puro: sin BD.
 *
 * - Se causan cada mes el **día de pago** (`interestDay`; en meses cortos, el último día). Con cuotas fijas, la primera
 *   fecha es la de la primera cuota; si no, el primer día de pago que esté al menos `MIN_FIRST_PERIOD_DAYS` después del
 *   préstamo (prestar el 5 con día de pago 6 no cobra un mes entero al día siguiente).
 * - Cada periodo va del día de causación anterior (o del préstamo) a este, y se cobra como **un mes completo**:
 *   tasa mensual × base, con la base **al cierre del día en que empieza el periodo** (un abono o un nuevo préstamo
 *   cuenta desde el periodo siguiente).
 * - Base: el capital pendiente (`OUTSTANDING`, por defecto) o el monto prestado (`ORIGINAL`) mientras quede capital.
 *   Nunca los intereses atrasados.
 */

export const MIN_FIRST_PERIOD_DAYS = 15;

type InterestTerms = Pick<
  LoanTerms,
  "startDate" | "monthlyRatePct" | "interestBase" | "interestDay" | "repayment" | "firstDueDate"
>;

/** Primer día de causación de intereses. */
export function firstInterestDate(t: Omit<InterestTerms, "monthlyRatePct" | "interestBase">): IsoDate {
  if (t.repayment === "INSTALLMENTS" && t.firstDueDate) return t.firstDueDate;
  for (let month = monthKey(t.startDate); ; month = addMonths(month, 1)) {
    const date = dayInMonth(month, t.interestDay);
    if (date > t.startDate && diffDays(t.startDate, date) >= MIN_FIRST_PERIOD_DAYS) return date;
  }
}

/** Días de causación desde el primero hasta `until` inclusive. */
export function interestDates(t: Omit<InterestTerms, "monthlyRatePct" | "interestBase">, until: IsoDate): IsoDate[] {
  const first = firstInterestDate(t);
  const dates: IsoDate[] = [];
  for (let k = 0; ; k++) {
    const date = dayInMonth(addMonths(monthKey(first), k), t.interestDay);
    if (date > until) return dates;
    dates.push(date);
  }
}

/** Intereses de un mes: tasa mensual × base, si queda capital. */
export function monthlyInterest(
  t: Pick<LoanTerms, "monthlyRatePct" | "interestBase">,
  capital: { principal: number; disbursed: number },
): number {
  if (capital.principal <= 0 || t.monthlyRatePct <= 0) return 0;
  const base = t.interestBase === "ORIGINAL" ? capital.disbursed : capital.principal;
  return round2((base * t.monthlyRatePct) / 100);
}

export type InterestPeriod = {
  /** Día en que empieza el periodo (la base es el capital al cierre de ese día). */
  periodStart: IsoDate;
  /** Día de causación. */
  periodEnd: IsoDate;
  /** Capital o monto prestado sobre el que se calculó. */
  base: number;
  amount: number;
  /** El interés ya estaba registrado (se respeta su monto, también si se borró: 0). */
  recorded: boolean;
};

/**
 * Intereses de cada periodo cerrado hasta `until`, en orden. Cada periodo usa el capital que dejan los eventos
 * (desembolsos y abonos; los `INTEREST` que vengan se ignoran) y los intereses de los periodos anteriores, porque un
 * abono paga primero intereses. `recorded` trae los ya causados por fecha (0 si se borró su movimiento): se respetan
 * tal cual y los demás se calculan. El servicio crea los que no estén registrados y tengan monto.
 *
 * Si el préstamo queda en 0 antes del día de causación (saldado o cerrado a mitad del periodo), ese periodo ya no causa
 * intereses: lo pagado o cerrado era todo lo que se debía y el préstamo no se reabre. Un abono el mismo día de la
 * causación sí paga el interés de ese día (ya estaba incluido en lo que se debía).
 */
export function accrueInterest(
  t: InterestTerms,
  events: readonly LoanEvent[],
  until: IsoDate,
  recorded: ReadonlyMap<IsoDate, number> = new Map(),
): InterestPeriod[] {
  const base = events.filter((e) => e.kind !== "INTEREST");
  const periods: InterestPeriod[] = [];
  let periodStart = t.startDate;
  for (const periodEnd of interestDates(t, until)) {
    const accrued: LoanEvent[] = periods.map((p) => ({ kind: "INTEREST", date: p.periodEnd, amount: p.amount }));
    const capital = loanState([...base, ...accrued], periodStart);
    const settled = loanState([...base, ...accrued], addDays(periodEnd, -1)).principal <= 0;
    const isRecorded = recorded.has(periodEnd);
    periods.push({
      periodStart,
      periodEnd,
      base: settled ? 0 : t.interestBase === "ORIGINAL" ? capital.disbursed : capital.principal,
      amount: isRecorded ? round2(recorded.get(periodEnd)!) : settled ? 0 : monthlyInterest(t, capital),
      recorded: isRecorded,
    });
    periodStart = periodEnd;
  }
  return periods;
}

/** Los intereses de cada periodo como eventos de la línea de tiempo (los de monto 0 no cuentan). */
export function interestEvents(periods: readonly InterestPeriod[]): LoanEvent[] {
  return periods.filter((p) => p.amount > 0).map((p) => ({ kind: "INTEREST", date: p.periodEnd, amount: p.amount }));
}

export type LoanProjection = {
  periods: InterestPeriod[];
  /** Estado con todos los intereses causados hasta `today` (registrados o no). */
  state: LoanState;
  /** Intereses ya causados que la app aún no registró (los registra al causar: operaciones o cron diario). */
  unrecordedInterest: number;
};

/** Estado de un préstamo hoy: los eventos del libro más los intereses de cada periodo cerrado hasta `today`. */
export function projectLoan(
  t: InterestTerms,
  events: readonly LoanEvent[],
  recorded: ReadonlyMap<IsoDate, number>,
  today: IsoDate,
): LoanProjection {
  const periods = accrueInterest(t, events, today, recorded);
  const base = events.filter((e) => e.kind !== "INTEREST");
  return {
    periods,
    state: loanState([...base, ...interestEvents(periods)]),
    unrecordedInterest: round2(periods.filter((p) => !p.recorded).reduce((sum, p) => sum + p.amount, 0)),
  };
}

/** Lo que se debía al cierre de cada mes, desde el mes del préstamo hasta el de `today` (el actual, a hoy). */
export function owedByMonth(
  events: readonly LoanEvent[],
  periods: readonly InterestPeriod[],
  startDate: IsoDate,
  today: IsoDate,
): { month: MonthKey; owed: number }[] {
  const all = [...events.filter((e) => e.kind !== "INTEREST"), ...interestEvents(periods)];
  const series: { month: MonthKey; owed: number }[] = [];
  for (let month = monthKey(startDate); month <= monthKey(today); month = addMonths(month, 1)) {
    const end = monthRange(month).to;
    series.push({ month, owed: loanState(all, end < today ? end : today).owed });
  }
  return series;
}
