import {
  addMonths,
  addMonthsToDate,
  formatDate,
  formatMonth,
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
import type { CategoryInfo } from "./cashflow";

/**
 * Comparación por categoría entre dos períodos (mes vs mes, año vs año).
 * Si el período elegido está en curso, ambos se cortan en el mismo día (del 1
 * hasta hoy, y lo mismo en el anterior) para no comparar un mes a medias contra
 * uno completo.
 */

export type CompareMode = "month" | "year";

export type Period = {
  from: IsoDate;
  to: IsoDate;
  label: string;
  partial: boolean;
};

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** `period`: "AAAA-MM" en modo mes, "AAAA" en modo año. Debe ser ≤ hoy (lo valida quien llama). */
export function comparisonPeriods(
  mode: CompareMode,
  period: string,
  today: IsoDate,
): { current: Period; previous: Period } {
  if (mode === "month") {
    const month = period as MonthKey;
    const prev = addMonths(month, -1);
    const partial = month === monthKey(today);
    const to = partial ? today : monthRange(month).to;
    // Mismo día del mes anterior (acotado al último día de ese mes).
    const prevTo = partial
      ? minDate(addMonthsToDate(today, -1), monthRange(prev).to)
      : monthRange(prev).to;
    const suffix = (date: IsoDate) =>
      partial ? ` · hasta el ${Number(date.slice(8, 10))}` : "";
    return {
      current: {
        from: `${month}-01`,
        to,
        label: capitalize(formatMonth(month)) + suffix(to),
        partial,
      },
      previous: {
        from: `${prev}-01`,
        to: prevTo,
        label: capitalize(formatMonth(prev)) + suffix(prevTo),
        partial,
      },
    };
  }
  const year = Number(period);
  const partial = year === Number(today.slice(0, 4));
  const to = partial ? today : `${year}-12-31`;
  const prevTo = partial ? addMonthsToDate(today, -12) : `${year - 1}-12-31`;
  const suffix = (date: IsoDate) =>
    partial ? ` · hasta el ${formatDate(date).slice(0, 5)}` : "";
  return {
    current: {
      from: `${year}-01-01`,
      to,
      label: `${year}${suffix(to)}`,
      partial,
    },
    previous: {
      from: `${year - 1}-01-01`,
      to: prevTo,
      label: `${year - 1}${suffix(prevTo)}`,
      partial,
    },
  };
}

export type CategoryMonthRow = {
  categoryId: string | null;
  month: MonthKey;
  currency: CurrencyCode;
  total: number;
};

/** Total por categoría en COP; lo de USD con la TRM al cierre de su mes (sin TRM se omite y se avisa). */
export function categoryTotalsInCop(
  rows: CategoryMonthRow[],
  rates: Rate[],
  today: IsoDate,
): { totals: Map<string | null, number>; missingRate: boolean } {
  const totals = new Map<string | null, number>();
  let missingRate = false;
  for (const row of rows) {
    const cop = toCop(
      row.total,
      row.currency,
      rateAsOf(rates, conversionDate(row.month, today)),
    );
    if (cop === null) {
      missingRate = true;
      continue;
    }
    totals.set(row.categoryId, (totals.get(row.categoryId) ?? 0) + cop);
  }
  return { totals, missingRate };
}

export type CategoryComparisonRow = CategoryInfo & {
  /** null = movimientos sin categoría (o de una categoría borrada). */
  categoryId: string | null;
  current: number;
  previous: number;
  diff: number;
  /** Cambio en % contra el período anterior; null si antes era 0. */
  diffPct: number | null;
};

const change = (current: number, previous: number) =>
  previous > 0
    ? Math.round(((current - previous) / previous) * 1000) / 10
    : null;

export function compareCategories(
  current: Map<string | null, number>,
  previous: Map<string | null, number>,
  categories: Map<string, CategoryInfo>,
): {
  rows: CategoryComparisonRow[];
  totals: {
    current: number;
    previous: number;
    diff: number;
    diffPct: number | null;
  };
} {
  const keyOf = (id: string | null) => (id && categories.has(id) ? id : null);
  const merged = new Map<
    string | null,
    { current: number; previous: number }
  >();
  const add = (
    source: Map<string | null, number>,
    field: "current" | "previous",
  ) => {
    for (const [id, value] of source) {
      const key = keyOf(id);
      const entry = merged.get(key) ?? { current: 0, previous: 0 };
      entry[field] += value;
      merged.set(key, entry);
    }
  };
  add(current, "current");
  add(previous, "previous");

  const rows = [...merged.entries()]
    .filter(([, v]) => v.current !== 0 || v.previous !== 0)
    .map(([categoryId, v]): CategoryComparisonRow => {
      const info = categoryId
        ? categories.get(categoryId)!
        : { name: "Sin categoría", color: null, icon: null };
      return {
        categoryId,
        ...info,
        current: round2(v.current),
        previous: round2(v.previous),
        diff: round2(v.current - v.previous),
        diffPct: change(v.current, v.previous),
      };
    })
    .sort(
      (a, b) =>
        Math.max(b.current, b.previous) - Math.max(a.current, a.previous),
    );

  const totalCurrent = round2(rows.reduce((s, r) => s + r.current, 0));
  const totalPrevious = round2(rows.reduce((s, r) => s + r.previous, 0));
  return {
    rows,
    totals: {
      current: totalCurrent,
      previous: totalPrevious,
      diff: round2(totalCurrent - totalPrevious),
      diffPct: change(totalCurrent, totalPrevious),
    },
  };
}
