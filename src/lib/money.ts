/**
 * Utilidades de dinero.
 *
 * Los saldos se agregan en SQL con Decimal (exacto). En el dominio se usan
 * `number` y se redondea a 2 decimales en cada resultado: para montos de
 * finanzas personales (< 10^13) la precisión de double es más que suficiente.
 */

export type CurrencyCode = "COP" | "USD";

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Convierte Decimal de Prisma (o null) a number. */
export function toNumber(value: { toString(): string } | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return typeof value === "number" ? value : Number(value.toString());
}

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(currency: CurrencyCode, compact: boolean) {
  const key = `${currency}-${compact}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency,
      notation: compact ? "compact" : "standard",
      minimumFractionDigits: currency === "COP" && !compact ? 0 : undefined,
      maximumFractionDigits: compact ? 1 : currency === "COP" ? 0 : 2,
    });
    formatters.set(key, f);
  }
  return f;
}

/** $ 6.667.000 */
export function formatMoney(value: number, currency: CurrencyCode = "COP"): string {
  return formatter(currency, false).format(value).replace(/ /g, " ");
}

/** $ 6,7 M (para ejes de gráficas) */
export function formatMoneyCompact(value: number, currency: CurrencyCode = "COP"): string {
  // Los datos de es-CO escriben "8 K" pero "16 k": siempre "k" (miles), para que un eje no mezcle las dos.
  return formatter(currency, true)
    .format(value)
    .replace(/ /g, " ")
    .replace(/(\d)\s?K\b/g, "$1 k");
}

/** 9,25 % */
export function formatPct(value: number, digits = 2): string {
  return `${value.toLocaleString("es-CO", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} %`;
}

export function formatNumber(value: number, maxDigits = 2): string {
  return value.toLocaleString("es-CO", { maximumFractionDigits: maxDigits });
}

/**
 * Interpreta montos escritos por una persona en Colombia:
 * "25000", "25.000", "25,000", "$ 6.667.000", "25k", "25 mil", "1,5M",
 * "1.5 millones", "2 palos", "12.50" (USD con decimales).
 * Devuelve null si no es un monto válido.
 */
export function parseAmountText(input: string): number | null {
  let text = input
    .trim()
    .toLowerCase()
    .replace(/\$|cop|usd|\s+/g, "");
  if (!text) return null;

  let multiplier = 1;
  const suffix = text.match(/(k|mil|m|millon|millones|mill|palos?|lucas?)$/);
  if (suffix) {
    const s = suffix[1];
    multiplier = s === "k" || s === "mil" || s.startsWith("luca") ? 1_000 : 1_000_000;
    text = text.slice(0, -s.length);
  }
  if (!/^\d[\d.,]*$/.test(text)) return null;

  const dots = (text.match(/\./g) ?? []).length;
  const commas = (text.match(/,/g) ?? []).length;
  let normalized: string;

  if (dots && commas) {
    // El último separador es el decimal: 1.234,56 o 1,234.56
    const decimalSep = text.lastIndexOf(",") > text.lastIndexOf(".") ? "," : ".";
    const thousandSep = decimalSep === "," ? "." : ",";
    normalized = text.split(thousandSep).join("").replace(decimalSep, ".");
  } else if (dots + commas === 1) {
    const sep = dots ? "." : ",";
    const [, decimals] = text.split(sep);
    // "25.000" → miles; "1,5" o "12.50" → decimales
    normalized = decimals.length === 3 && multiplier === 1 ? text.replace(sep, "") : text.replace(sep, ".");
  } else if (dots + commas > 1) {
    // "6.667.000" → miles
    normalized = text.replace(/[.,]/g, "");
  } else {
    normalized = text;
  }

  const value = Number(normalized) * multiplier;
  return Number.isFinite(value) && value > 0 ? round2(value) : null;
}
