import type { IsoDate, MonthKey } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { conversionDate } from "@/modules/fx/domain/convert";
import { owedFromBalance, type LoanDirection } from "@/modules/loans/domain/ledger-events";

/**
 * Reporte de préstamos para Tableros (paso 19.6). Puro: recibe filas ya agregadas. Los préstamos son en pesos (D-31).
 *
 * - Intereses por mes: los causados en los préstamos que me deben (a mi favor, `YIELD`) y en los que debo (a mi cargo,
 *   `FEE`). Van aparte de ingresos y gastos (D-9, D-32).
 * - Saldo por mes: lo que me deben y lo que debo al cierre de cada mes (el mes en curso, a hoy), según el libro (un
 *   pago de más cuenta como 0).
 */

export type LoanInterestRow = { month: MonthKey; direction: LoanDirection; total: number };

export type LoanInterestPoint = { month: MonthKey; earned: number; paid: number };

export function monthlyLoanInterest(
  rows: readonly LoanInterestRow[],
  months: readonly MonthKey[],
): LoanInterestPoint[] {
  const byMonth = new Map(months.map((m) => [m, { earned: 0, paid: 0 }]));
  for (const row of rows) {
    const point = byMonth.get(row.month);
    if (!point) continue;
    if (row.direction === "RECEIVABLE") point.earned += row.total;
    else point.paid += row.total;
  }
  return months.map((month) => {
    const p = byMonth.get(month)!;
    return { month, earned: round2(p.earned), paid: round2(p.paid) };
  });
}

export type LoanBalanceAccount = {
  accountId: string;
  direction: LoanDirection;
  openingBalance: number;
  openingDate: IsoDate;
};

export type LoanOwedPoint = { month: MonthKey; receivable: number; payable: number };

/** Lo que me deben y lo que debo al cierre de cada mes, sumando los préstamos de cada lado. */
export function monthlyLoanOwed({
  accounts,
  monthlyDeltas,
  months,
  today,
}: {
  accounts: readonly LoanBalanceAccount[];
  monthlyDeltas: readonly { accountId: string; month: MonthKey; delta: number }[];
  months: readonly MonthKey[];
  today: IsoDate;
}): LoanOwedPoint[] {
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
    const point = { month, receivable: 0, payable: 0 };
    for (const a of accounts) {
      const cumulative = (running.get(a.accountId) ?? 0) + (inMonth.get(`${a.accountId}|${month}`) ?? 0);
      running.set(a.accountId, cumulative);
      const balance = (a.openingDate <= date ? a.openingBalance : 0) + cumulative;
      const owed = Math.max(0, owedFromBalance(a.direction, balance));
      if (a.direction === "RECEIVABLE") point.receivable += owed;
      else point.payable += owed;
    }
    return { month, receivable: round2(point.receivable), payable: round2(point.payable) };
  });
}
