import type { IsoDate } from "@/lib/dates";
import { round2, type CurrencyCode } from "@/lib/money";

/**
 * Conversión de monedas con la TRM registrada por el usuario.
 * `rate` = cuántos COP vale 1 unidad de la moneda (ej. 1 USD = 4.000 COP).
 */

/** Monto en COP. Si la moneda ya es COP la tasa se ignora; sin tasa → null. */
export function toCop(amount: number, currency: CurrencyCode, rate: number | null | undefined): number | null {
  if (currency === "COP") return amount;
  if (!rate || rate <= 0) return null;
  return round2(amount * rate);
}

/** Tasa vigente en `date`: la de mayor fecha ≤ date. `rates` puede venir en cualquier orden. */
export function rateAsOf(rates: { date: IsoDate; rate: number }[], date: IsoDate): number | null {
  let best: { date: IsoDate; rate: number } | null = null;
  for (const r of rates) {
    if (r.date <= date && (!best || r.date > best.date)) best = r;
  }
  return best?.rate ?? null;
}
