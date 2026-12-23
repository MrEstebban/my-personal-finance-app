/**
 * Matemática financiera básica. Ver docs/FINANCIAL_CALCULATIONS.md.
 * Las tasas se reciben en porcentaje E.A. (9.25 = 9,25 % efectivo anual).
 */

export const DAYS_PER_YEAR = 365;

/** Tasa diaria equivalente: (1 + EA)^(1/365) − 1 */
export function dailyRateFromEa(eaPct: number): number {
  return Math.pow(1 + eaPct / 100, 1 / DAYS_PER_YEAR) - 1;
}

/** Tasa E.A. equivalente a una tasa diaria compuesta. */
export function eaFromDailyRate(daily: number): number {
  return (Math.pow(1 + daily, DAYS_PER_YEAR) - 1) * 100;
}

/** Tasa mensual vencida (M.V.) equivalente: (1 + EA)^(1/12) − 1 */
export function monthlyRateFromEa(eaPct: number): number {
  return Math.pow(1 + eaPct / 100, 1 / 12) - 1;
}

/** Tasa E.A. (en %) equivalente a una tasa mensual en %: (1 + m)^12 − 1. 2 % M.V. ≈ 26,82 % E.A. */
export function eaFromMonthlyPct(monthlyPct: number): number {
  return (Math.pow(1 + monthlyPct / 100, 12) - 1) * 100;
}

/** Factor de crecimiento en `days` días: (1 + EA)^(days/365) */
export function growthFactor(eaPct: number, days: number): number {
  return Math.pow(1 + eaPct / 100, days / DAYS_PER_YEAR);
}

/** Interés compuesto ganado por `principal` en `days` días a una tasa E.A. */
export function compoundInterest(principal: number, eaPct: number, days: number): number {
  return principal * (growthFactor(eaPct, days) - 1);
}

/**
 * Rentabilidad E.A. implícita de pasar de `start` a `end` en `days` días
 * (útil para comparar fondos con snapshots mensuales).
 */
export function impliedEa(start: number, end: number, days: number): number | null {
  if (start <= 0 || end <= 0 || days <= 0) return null;
  return (Math.pow(end / start, DAYS_PER_YEAR / days) - 1) * 100;
}
