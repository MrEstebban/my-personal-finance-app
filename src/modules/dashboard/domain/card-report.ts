import type { IsoDate, MonthKey } from "@/lib/dates";
import { round2, type CurrencyCode } from "@/lib/money";
import { debtFromBalance } from "@/modules/cards/domain/statement";
import { conversionDate, rateAsOf, toCop, type Rate } from "@/modules/fx/domain/convert";

/**
 * Reporte de tarjetas para Tableros (paso 18.7). Puro: recibe filas ya agregadas.
 *
 * - Cada tarjeta tiene un lugar fijo (orden de creación): el color sigue a la tarjeta aunque cambie el rango. Las
 *   primeras `MAX_CARD_SERIES` van solas; el resto se agrupa en "Otras" (nunca se repite un color).
 * - Gasto por tarjeta = gastos (`EXPENSE`) hechos con cada tarjeta, por mes, en COP (USD con la TRM del cierre).
 * - Cargos = intereses, cuota de manejo y otros cargos del banco (`FEE` con tarjeta), aparte del gasto (D-9).
 * - Deuda = −saldo de la cuenta de cada tarjeta de crédito al cierre de cada mes.
 */

export const MAX_CARD_SERIES = 5;
export const OTHER_CARDS_KEY = "otras";

export type ReportCard = { id: string; name: string; kind: "CREDIT" | "DEBIT" };
export type CardSeries = { key: string; name: string; colorIndex: number | null };

export type CardMonthRow = { cardId: string; month: MonthKey; currency: CurrencyCode; total: number };

export type CardMonthPoint = { month: MonthKey; values: Record<string, number>; total: number };

/** Lugar de cada tarjeta en las gráficas: las primeras van con su color; las demás, en "Otras". */
export function cardSeries(
  cards: ReportCard[],
  max = MAX_CARD_SERIES,
): {
  series: CardSeries[];
  keyOf: Map<string, string>;
} {
  const keyOf = new Map<string, string>();
  const series: CardSeries[] = [];
  cards.forEach((card, i) => {
    if (i < max) {
      keyOf.set(card.id, card.id);
      series.push({ key: card.id, name: card.name, colorIndex: i });
    } else keyOf.set(card.id, OTHER_CARDS_KEY);
  });
  if (cards.length > max) series.push({ key: OTHER_CARDS_KEY, name: "Otras", colorIndex: null });
  return { series, keyOf };
}

/** Suma por mes y serie (en COP); avisa si hubo montos en USD sin TRM. */
export function monthlyByCard({
  rows,
  keyOf,
  months,
  rates,
  today,
}: {
  rows: CardMonthRow[];
  keyOf: Map<string, string>;
  months: MonthKey[];
  rates: Rate[];
  today: IsoDate;
}): { points: CardMonthPoint[]; missingRate: boolean } {
  let missingRate = false;
  const byMonth = new Map<MonthKey, Record<string, number>>(months.map((m) => [m, {}]));
  for (const row of rows) {
    const values = byMonth.get(row.month);
    const key = keyOf.get(row.cardId);
    if (!values || !key) continue;
    const cop = toCop(row.total, row.currency, rateAsOf(rates, conversionDate(row.month, today)));
    if (cop === null) {
      missingRate = true;
      continue;
    }
    values[key] = (values[key] ?? 0) + cop;
  }
  return {
    points: months.map((month) => {
      const values = byMonth.get(month)!;
      for (const key of Object.keys(values)) values[key] = round2(values[key]);
      return { month, values, total: round2(Object.values(values).reduce((s, v) => s + v, 0)) };
    }),
    missingRate,
  };
}

export type DebtAccount = { cardId: string; accountId: string; openingBalance: number; openingDate: IsoDate };

/**
 * Deuda de cada tarjeta de crédito al cierre de cada mes (el mes en curso, a hoy). El saldo acumula el saldo inicial
 * (si ya estaba abierta) y los movimientos hasta ese mes; un saldo a favor cuenta como deuda 0.
 */
export function monthlyDebt({
  accounts,
  monthlyDeltas,
  keyOf,
  months,
  today,
}: {
  accounts: DebtAccount[];
  monthlyDeltas: { accountId: string; month: MonthKey; delta: number }[];
  keyOf: Map<string, string>;
  months: MonthKey[];
  today: IsoDate;
}): CardMonthPoint[] {
  if (!months.length) return [];
  const first = months[0];
  const ids = new Set(accounts.map((a) => a.accountId));
  const base = new Map<string, number>();
  const inMonth = new Map<string, number>();
  for (const d of monthlyDeltas) {
    if (!ids.has(d.accountId)) continue;
    if (d.month < first) base.set(d.accountId, (base.get(d.accountId) ?? 0) + d.delta);
    else inMonth.set(`${d.accountId}|${d.month}`, (inMonth.get(`${d.accountId}|${d.month}`) ?? 0) + d.delta);
  }
  const running = new Map(accounts.map((a) => [a.accountId, base.get(a.accountId) ?? 0]));
  return months.map((month) => {
    const date = conversionDate(month, today);
    const values: Record<string, number> = {};
    for (const a of accounts) {
      const cumulative = (running.get(a.accountId) ?? 0) + (inMonth.get(`${a.accountId}|${month}`) ?? 0);
      running.set(a.accountId, cumulative);
      const balance = (a.openingDate <= date ? a.openingBalance : 0) + cumulative;
      const key = keyOf.get(a.cardId);
      if (!key) continue;
      values[key] = round2((values[key] ?? 0) + debtFromBalance(balance));
    }
    return { month, values, total: round2(Object.values(values).reduce((s, v) => s + v, 0)) };
  });
}
