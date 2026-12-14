import { minDate, monthRange, type IsoDate, type MonthKey } from "@/lib/dates";
import { round2, type CurrencyCode } from "@/lib/money";
import { rateAsOf, toCop } from "@/modules/fx/domain/convert";

/**
 * Flujo de caja del tablero: solo INCOME y EXPENSE (D-9: rendimientos,
 * impuestos y comisiones van aparte). Montos en COP; lo que está en USD se
 * convierte con la TRM vigente al cierre del mes (o hoy, si el mes no ha
 * terminado). Sin TRM registrada, el monto en USD se omite y se avisa.
 */

export type Rate = { date: IsoDate; rate: number };

export type FlowRow = {
  month: MonthKey;
  type: "INCOME" | "EXPENSE";
  currency: CurrencyCode;
  total: number;
};

export type MonthlyFlow = {
  month: MonthKey;
  income: number;
  expense: number;
  net: number;
  /** % del ingreso que no se gastó; null si no hubo ingresos. */
  savingsRate: number | null;
};

/** % de ahorro con un decimal. Puede ser negativo (se gastó más de lo que entró). */
export function savingsRate(income: number, expense: number): number | null {
  if (income <= 0) return null;
  return Math.round(((income - expense) / income) * 1000) / 10;
}

/** Fecha con la que se convierte un mes: su último día, sin pasar de hoy. */
export function conversionDate(month: MonthKey, today: IsoDate): IsoDate {
  return minDate(monthRange(month).to, today);
}

export function buildCashflow(
  rows: FlowRow[],
  months: MonthKey[],
  rates: Rate[],
  today: IsoDate,
): { months: MonthlyFlow[]; missingRate: boolean } {
  let missingRate = false;
  const byMonth = new Map(months.map((m) => [m, { income: 0, expense: 0 }]));
  for (const row of rows) {
    const acc = byMonth.get(row.month);
    if (!acc) continue;
    const cop = toCop(
      row.total,
      row.currency,
      rateAsOf(rates, conversionDate(row.month, today)),
    );
    if (cop === null) {
      missingRate = true;
      continue;
    }
    if (row.type === "INCOME") acc.income += cop;
    else acc.expense += cop;
  }
  return {
    missingRate,
    months: months.map((month) => {
      const { income, expense } = byMonth.get(month)!;
      return {
        month,
        income: round2(income),
        expense: round2(expense),
        net: round2(income - expense),
        savingsRate: savingsRate(income, expense),
      };
    }),
  };
}

export type CategoryRow = {
  categoryId: string | null;
  currency: CurrencyCode;
  total: number;
};
export type CategoryInfo = {
  name: string;
  color: string | null;
  icon: string | null;
};

export type CategoryExpense = CategoryInfo & {
  /** null = movimientos sin categoría. */
  categoryId: string | null;
  total: number;
  /** % del gasto total del mes, con un decimal. */
  pct: number;
};

/** Gastos por categoría en COP, de mayor a menor. */
export function rankCategoryExpenses(
  rows: CategoryRow[],
  categories: Map<string, CategoryInfo>,
  usdRate: number | null,
): { items: CategoryExpense[]; total: number; missingRate: boolean } {
  let missingRate = false;
  const totals = new Map<string | null, number>();
  for (const row of rows) {
    const cop = toCop(row.total, row.currency, usdRate);
    if (cop === null) {
      missingRate = true;
      continue;
    }
    // Una categoría borrada deja categoryId en null (SetNull): cae en "Sin categoría".
    const key =
      row.categoryId && categories.has(row.categoryId) ? row.categoryId : null;
    totals.set(key, (totals.get(key) ?? 0) + cop);
  }
  const total = round2([...totals.values()].reduce((s, v) => s + v, 0));
  const items = [...totals.entries()]
    .filter(([, value]) => value > 0)
    .map(([categoryId, value]): CategoryExpense => {
      const info = categoryId
        ? categories.get(categoryId)!
        : { name: "Sin categoría", color: null, icon: null };
      return {
        categoryId,
        ...info,
        total: round2(value),
        pct: total > 0 ? Math.round((value / total) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.total - a.total);
  return { items, total, missingRate };
}
