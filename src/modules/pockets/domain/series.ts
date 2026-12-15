import { addMonths, monthKey, monthRange, type IsoDate, type MonthKey } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { rateOn, type RatePoint } from "./estimate";

/**
 * Saldo al cierre de cada mes, desde el primer mes con actividad hasta
 * `endMonth`, a partir del saldo inicial y del movimiento neto mensual.
 */
export function monthlyBalanceSeries({
  openingDate,
  openingBalance,
  monthlyDeltas,
  endMonth,
}: {
  openingDate: IsoDate;
  openingBalance: number;
  monthlyDeltas: readonly { month: MonthKey; delta: number }[];
  endMonth: MonthKey;
}): { month: MonthKey; balance: number }[] {
  const openingMonth = monthKey(openingDate);
  const deltas = new Map<MonthKey, number>();
  for (const d of monthlyDeltas) deltas.set(d.month, (deltas.get(d.month) ?? 0) + d.delta);
  const first = [openingMonth, ...deltas.keys()].reduce((min, m) => (m < min ? m : min));
  if (first > endMonth) return [];

  const series: { month: MonthKey; balance: number }[] = [];
  let balance = 0;
  for (let m = first; m <= endMonth; m = addMonths(m, 1)) {
    if (m === openingMonth) balance += openingBalance;
    balance += deltas.get(m) ?? 0;
    series.push({ month: m, balance: round2(balance) });
  }
  return series;
}

/** Tasa vigente al cierre de cada mes (o en `today` para el mes en curso). */
export function monthlyRateSeries(
  rates: readonly RatePoint[],
  endMonth: MonthKey,
  today: IsoDate,
): { month: MonthKey; rateEa: number | null }[] {
  if (!rates.length) return [];
  const first = monthKey(
    rates.reduce((min, r) => (r.effectiveFrom < min ? r.effectiveFrom : min), rates[0].effectiveFrom),
  );
  const series: { month: MonthKey; rateEa: number | null }[] = [];
  for (let m = first; m <= endMonth; m = addMonths(m, 1)) {
    const end = monthRange(m).to;
    series.push({ month: m, rateEa: rateOn(rates, end < today ? end : today) });
  }
  return series;
}
