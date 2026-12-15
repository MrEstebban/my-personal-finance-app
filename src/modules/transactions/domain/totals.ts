import type { TransactionType } from "@/generated/prisma/enums";
import { monthKey, type IsoDate } from "@/lib/dates";
import { round2, type CurrencyCode } from "@/lib/money";
import { conversionDate, rateAsOf, toCop, type Rate } from "@/modules/fx/domain/convert";

export const TOTAL_TYPES = ["INCOME", "EXPENSE", "YIELD"] as const satisfies TransactionType[];

export type TotalsRow = { type: TransactionType; currency: CurrencyCode; date: IsoDate; amount: number };

export type TransactionTotals = {
  income: number;
  expense: number;
  yield: number;
  /** Hubo montos en USD convertidos a COP. */
  convertedUsd: boolean;
  /** Hubo montos en USD sin TRM registrada: no se incluyeron. */
  missingRate: boolean;
};

/**
 * Totales del historial en COP. Los montos en USD se convierten con la TRM al
 * cierre de su mes (`conversionDate`), igual que en el tablero, para que ambos cuadren.
 */
export function totalsInCop(rows: TotalsRow[], rates: Rate[], today: IsoDate): TransactionTotals {
  const totals = { income: 0, expense: 0, yield: 0 };
  let convertedUsd = false;
  let missingRate = false;
  for (const row of rows) {
    const key =
      row.type === "INCOME" ? "income" : row.type === "EXPENSE" ? "expense" : row.type === "YIELD" ? "yield" : null;
    if (!key) continue;
    const cop = toCop(row.amount, row.currency, rateAsOf(rates, conversionDate(monthKey(row.date), today)));
    if (cop === null) {
      missingRate = true;
      continue;
    }
    if (row.currency !== "COP") convertedUsd = true;
    totals[key] += cop;
  }
  return {
    income: round2(totals.income),
    expense: round2(totals.expense),
    yield: round2(totals.yield),
    convertedUsd,
    missingRate,
  };
}
