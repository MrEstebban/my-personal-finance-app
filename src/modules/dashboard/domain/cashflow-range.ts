import {
  addMonths,
  lastMonths,
  minDate,
  monthKey,
  monthRange,
  type IsoDate,
  type MonthKey,
} from "@/lib/dates";
import { round2, type CurrencyCode } from "@/lib/money";
import {
  conversionDate,
  rateAsOf,
  toCop,
  type Rate,
} from "@/modules/fx/domain/convert";
import { savingsRate, type MonthlyFlow } from "./cashflow";

/** Rango de meses de los tableros de flujo de caja y top de gastos. */

export type MonthRangePreset = {
  key: string;
  label: string;
  from: MonthKey;
  to: MonthKey;
};

export const MAX_RANGE_MONTHS = 60;

export function rangePresets(currentMonth: MonthKey): MonthRangePreset[] {
  const year = currentMonth.slice(0, 4);
  const lastYear = String(Number(year) - 1);
  return [
    {
      key: "3m",
      label: "Últimos 3 meses",
      from: addMonths(currentMonth, -2),
      to: currentMonth,
    },
    {
      key: "6m",
      label: "Últimos 6 meses",
      from: addMonths(currentMonth, -5),
      to: currentMonth,
    },
    {
      key: "12m",
      label: "Últimos 12 meses",
      from: addMonths(currentMonth, -11),
      to: currentMonth,
    },
    { key: "ytd", label: "Este año", from: `${year}-01`, to: currentMonth },
    {
      key: "ly",
      label: "Año anterior",
      from: `${lastYear}-01`,
      to: `${lastYear}-12`,
    },
  ];
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Lee `desde` / `hasta` (AAAA-MM). Por defecto, los últimos 12 meses. Si vienen
 * invertidos se ordenan; nada pasa del mes actual y el rango se limita a 60 meses.
 */
export function parseMonthRange(
  desde: string | undefined,
  hasta: string | undefined,
  currentMonth: MonthKey,
): { from: MonthKey; to: MonthKey; months: MonthKey[] } {
  const valid = (m: string | undefined) =>
    m && MONTH_RE.test(m) && m >= "2000-01" ? m : undefined;
  let from = valid(desde) ?? addMonths(currentMonth, -11);
  let to = valid(hasta) ?? currentMonth;
  if (from > to) [from, to] = [to, from];
  if (to > currentMonth) to = currentMonth;
  if (from > to) from = to;
  const count = monthsBetween(from, to) + 1;
  if (count > MAX_RANGE_MONTHS) from = addMonths(to, -(MAX_RANGE_MONTHS - 1));
  return { from, to, months: lastMonths(to, monthsBetween(from, to) + 1) };
}

export function monthsBetween(from: MonthKey, to: MonthKey): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/** Primer y último día del rango (el último, sin pasar de hoy). */
export function rangeDates(
  from: MonthKey,
  to: MonthKey,
  today: IsoDate,
): { from: IsoDate; to: IsoDate } {
  return { from: `${from}-01`, to: minDate(monthRange(to).to, today) };
}

export type CashflowRow = MonthlyFlow & { cumulative: number };

/** Flujo de caja del rango: acumulado mes a mes, totales y promedios. */
export function summarizeCashflow(months: MonthlyFlow[]): {
  rows: CashflowRow[];
  totals: {
    income: number;
    expense: number;
    net: number;
    savingsRate: number | null;
  };
  average: { income: number; expense: number; net: number };
  /** Meses con ahorro negativo (se gastó más de lo que entró). */
  deficitMonths: number;
} {
  let cumulative = 0;
  const rows = months.map((m) => {
    cumulative += m.net;
    return { ...m, cumulative: round2(cumulative) };
  });
  const income = round2(months.reduce((s, m) => s + m.income, 0));
  const expense = round2(months.reduce((s, m) => s + m.expense, 0));
  const n = Math.max(1, months.length);
  return {
    rows,
    totals: {
      income,
      expense,
      net: round2(income - expense),
      savingsRate: savingsRate(income, expense),
    },
    average: {
      income: round2(income / n),
      expense: round2(expense / n),
      net: round2((income - expense) / n),
    },
    deficitMonths: months.filter((m) => m.net < 0).length,
  };
}

export type ExpenseRow = {
  id: string;
  date: IsoDate;
  amount: number;
  currency: CurrencyCode;
  note: string | null;
  category: string | null;
  account: string;
};

export type TopExpense = ExpenseRow & {
  /** Monto en COP (USD con la TRM al cierre de su mes). */
  amountCop: number;
  /** % del gasto total del rango. */
  share: number | null;
};

/** Los gastos individuales más grandes en COP. Los USD sin TRM se omiten y se avisa. */
export function rankTopExpenses(
  rows: ExpenseRow[],
  rates: Rate[],
  today: IsoDate,
  totalExpense: number,
  limit = 10,
): { items: TopExpense[]; missingRate: boolean } {
  let missingRate = false;
  const converted: TopExpense[] = [];
  for (const r of rows) {
    const cop = toCop(
      r.amount,
      r.currency,
      rateAsOf(rates, conversionDate(monthKey(r.date), today)),
    );
    if (cop === null) {
      missingRate = true;
      continue;
    }
    converted.push({
      ...r,
      amountCop: cop,
      share:
        totalExpense > 0 ? Math.round((cop / totalExpense) * 1000) / 10 : null,
    });
  }
  converted.sort(
    (a, b) => b.amountCop - a.amountCop || (a.date < b.date ? 1 : -1),
  );
  return { items: converted.slice(0, limit), missingRate };
}
