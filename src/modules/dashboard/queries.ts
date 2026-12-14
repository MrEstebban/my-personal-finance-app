import "server-only";
import { db } from "@/lib/db";
import {
  lastMonths,
  monthKey,
  monthRange,
  todayIso,
  toDbDate,
  type MonthKey,
} from "@/lib/dates";
import { listRates } from "@/modules/fx/queries";
import { rateAsOf } from "@/modules/fx/domain/convert";
import {
  buildCashflow,
  conversionDate,
  rankCategoryExpenses,
  type CategoryExpense,
  type CategoryRow,
  type FlowRow,
  type MonthlyFlow,
} from "./domain/cashflow";

/** Ingresos y gastos por mes y moneda (la moneda es la de la cuenta). */
async function flowRows(
  userId: string,
  from: MonthKey,
  to: MonthKey,
): Promise<FlowRow[]> {
  return db.$queryRaw<FlowRow[]>`
    SELECT to_char(t.date, 'YYYY-MM') AS month, t.type::text AS type, a.currency::text AS currency,
           SUM(t.amount)::float8 AS total
    FROM "Transaction" t
    JOIN "Account" a ON a.id = t."accountId"
    WHERE t."userId" = ${userId}
      AND t.type IN ('INCOME', 'EXPENSE')
      AND t.date BETWEEN ${toDbDate(monthRange(from).from)}::date AND ${toDbDate(monthRange(to).to)}::date
    GROUP BY 1, 2, 3`;
}

/**
 * Ingresos, gastos, neto y tasa de ahorro de los `count` meses que terminan en
 * `end` (incluido), del más antiguo al más reciente. Meses sin movimientos en 0.
 */
export async function getMonthlyCashflow(
  userId: string,
  {
    end = monthKey(todayIso()),
    count = 12,
  }: { end?: MonthKey; count?: number } = {},
): Promise<{ months: MonthlyFlow[]; missingRate: boolean }> {
  const months = lastMonths(end, count);
  const [rows, rates] = await Promise.all([
    flowRows(userId, months[0], months[months.length - 1]),
    listRates(userId, "USD"),
  ]);
  return buildCashflow(rows, months, rates, todayIso());
}

/** Resumen de un mes y del anterior (para comparar en los KPIs). */
export async function getMonthSummary(
  userId: string,
  month: MonthKey = monthKey(todayIso()),
): Promise<{
  current: MonthlyFlow;
  previous: MonthlyFlow;
  missingRate: boolean;
}> {
  const { months, missingRate } = await getMonthlyCashflow(userId, {
    end: month,
    count: 2,
  });
  return { previous: months[0], current: months[1], missingRate };
}

/** Gastos del mes por categoría en COP, de mayor a menor (para la dona del tablero). */
export async function getExpensesByCategory(
  userId: string,
  month: MonthKey = monthKey(todayIso()),
): Promise<{ items: CategoryExpense[]; total: number; missingRate: boolean }> {
  const { from, to } = monthRange(month);
  const [rows, categories, rates] = await Promise.all([
    db.$queryRaw<CategoryRow[]>`
      SELECT t."categoryId" AS "categoryId", a.currency::text AS currency, SUM(t.amount)::float8 AS total
      FROM "Transaction" t
      JOIN "Account" a ON a.id = t."accountId"
      WHERE t."userId" = ${userId}
        AND t.type = 'EXPENSE'
        AND t.date BETWEEN ${toDbDate(from)}::date AND ${toDbDate(to)}::date
      GROUP BY 1, 2`,
    // Incluye archivadas: sus gastos pasados siguen contando con su nombre.
    db.category.findMany({
      where: { userId },
      select: { id: true, name: true, color: true, icon: true },
    }),
    listRates(userId, "USD"),
  ]);
  const info = new Map(
    categories.map((c) => [
      c.id,
      { name: c.name, color: c.color, icon: c.icon },
    ]),
  );
  return rankCategoryExpenses(
    rows,
    info,
    rateAsOf(rates, conversionDate(month, todayIso())),
  );
}
