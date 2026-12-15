import { addDays, diffDays, monthKey, type IsoDate, type MonthKey } from "@/lib/dates";
import { dailyRateFromEa } from "@/lib/finance";
import { round2 } from "@/lib/money";

/**
 * Estimación de rendimientos de una cajita con tasa E.A. variable.
 *
 * Nu (y similares) liquidan intereses a diario sobre el saldo y la tasa
 * cambia de un mes a otro. La app no recibe esos pagos automáticamente: el
 * usuario los registra cuando los ve (YIELD). Entre dos registros, esta
 * estimación muestra cuánto se ha causado "hasta hoy".
 */

export type RatePoint = { effectiveFrom: IsoDate; rateEa: number };
export type BalanceEvent = { date: IsoDate; delta: number };

/** Tasa E.A. vigente en `date`: la de mayor effectiveFrom <= date. Null si aún no hay tasa. */
export function rateOn(rates: readonly RatePoint[], date: IsoDate): number | null {
  let best: RatePoint | null = null;
  for (const r of rates) {
    if (r.effectiveFrom <= date && (!best || r.effectiveFrom > best.effectiveFrom)) best = r;
  }
  return best ? best.rateEa : null;
}

export type AccruedYieldEstimate = {
  /** Interés causado total (redondeado a 2 decimales). */
  accrued: number;
  /** Saldo al final del período: saldo inicial + eventos del período + interés causado. */
  endBalance: number;
  /** Días con causación (noches) del período. */
  days: number;
  /** Interés causado por mes (para gráficas). */
  byMonth: { month: MonthKey; accrued: number }[];
};

/**
 * Interés compuesto diario causado entre `fromDate` y `until`.
 *
 * Convención (días "noche"): cada día `d` en [fromDate, until) aporta
 * `saldo al cierre de d × tasa diaria vigente en d`, y ese interés se suma
 * al saldo (capitaliza a diario). Por eso:
 *  - `startBalance` es el saldo al cierre de `fromDate` (incluye lo de ese día);
 *    los eventos con fecha <= fromDate se ignoran (ya están en startBalance).
 *  - Un depósito con fecha `d` empieza a rendir desde la noche de `d`.
 *  - Los eventos con fecha >= until no generan interés en el período.
 *  - Saldos negativos no generan interés; días sin tasa vigente tampoco.
 * Con tasa constante, 365 días equivalen exactamente a la tasa E.A.
 */
export function estimateAccruedYield({
  fromDate,
  startBalance,
  events,
  rates,
  until,
}: {
  fromDate: IsoDate;
  startBalance: number;
  events: readonly BalanceEvent[];
  rates: readonly RatePoint[];
  until: IsoDate;
}): AccruedYieldEstimate {
  const days = Math.max(0, diffDays(fromDate, until));
  const eventsByDate = new Map<IsoDate, number>();
  for (const e of events) {
    if (e.date > fromDate && e.date < until) eventsByDate.set(e.date, (eventsByDate.get(e.date) ?? 0) + e.delta);
  }
  const sortedRates = [...rates].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1));

  let balance = startBalance;
  let accrued = 0;
  const byMonth = new Map<MonthKey, number>();
  let rateIdx = -1;

  for (let i = 0; i < days; i++) {
    const day = addDays(fromDate, i);
    if (i > 0) balance += eventsByDate.get(day) ?? 0;
    // Avanza el puntero de tasas (ordenadas) hasta la vigente en `day`.
    while (rateIdx + 1 < sortedRates.length && sortedRates[rateIdx + 1].effectiveFrom <= day) rateIdx++;
    const rate = rateIdx >= 0 ? sortedRates[rateIdx].rateEa : null;
    if (rate === null || balance <= 0) continue;
    const interest = balance * dailyRateFromEa(rate);
    balance += interest;
    accrued += interest;
    const key = monthKey(day);
    byMonth.set(key, (byMonth.get(key) ?? 0) + interest);
  }

  return {
    accrued: round2(accrued),
    endBalance: round2(balance),
    days,
    byMonth: [...byMonth.entries()].map(([month, value]) => ({ month, accrued: round2(value) })),
  };
}

export type PocketMovement = { date: IsoDate; delta: number; isYield: boolean };

/**
 * Prepara la estimación a partir del libro de la cajita:
 * la línea base es el último rendimiento registrado (YIELD) o, si no hay,
 * la fecha de apertura. Devuelve el saldo contable a `today` y la estimación.
 */
export function estimatePocket({
  openingDate,
  openingBalance,
  movements,
  rates,
  today,
}: {
  openingDate: IsoDate;
  openingBalance: number;
  movements: readonly PocketMovement[];
  rates: readonly RatePoint[];
  today: IsoDate;
}) {
  const upToToday = movements.filter((m) => m.date <= today);
  const opening = openingDate <= today ? openingBalance : 0;
  const balance = round2(opening + upToToday.reduce((s, m) => s + m.delta, 0));

  if (openingDate > today) {
    return { balance, baselineDate: openingDate, accruedYield: 0, estimatedBalance: balance, days: 0 };
  }
  const lastYield = upToToday
    .filter((m) => m.isYield)
    .reduce<IsoDate | null>((max, m) => (!max || m.date > max ? m.date : max), null);
  const baselineDate = lastYield && lastYield > openingDate ? lastYield : openingDate;
  const startBalance = opening + upToToday.filter((m) => m.date <= baselineDate).reduce((s, m) => s + m.delta, 0);
  const events = upToToday.filter((m) => m.date > baselineDate).map((m) => ({ date: m.date, delta: m.delta }));
  const estimate = estimateAccruedYield({ fromDate: baselineDate, startBalance, events, rates, until: today });

  return {
    balance,
    baselineDate,
    accruedYield: estimate.accrued,
    estimatedBalance: round2(balance + estimate.accrued),
    days: estimate.days,
  };
}
