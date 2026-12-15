"use client";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { CHART_COLORS } from "@/components/charts/palette";
import { formatMonthShort, type MonthKey } from "@/lib/dates";

/** Ingresos vs gastos por mes. Morado vs naranja (D-17): seguros para daltonismo, no verde vs rojo. */
export function CashflowChart({
  data,
}: {
  data: { month: MonthKey; income: number; expense: number }[];
}) {
  return (
    <TimeSeriesChart
      kind="bar"
      data={data.map((d) => ({
        label: d.month,
        income: d.income,
        expense: d.expense,
      }))}
      series={[
        { key: "income", name: "Ingresos", color: CHART_COLORS[0] },
        { key: "expense", name: "Gastos", color: CHART_COLORS[2] },
      ]}
      formatLabel={formatMonthShort}
    />
  );
}

/** Patrimonio al cierre de cada mes (una serie: el título la nombra, sin leyenda). */
export function NetWorthChart({
  data,
}: {
  data: { month: MonthKey; total: number }[];
}) {
  return (
    <TimeSeriesChart
      kind="area"
      data={data.map((d) => ({ label: d.month, total: d.total }))}
      series={[{ key: "total", name: "Patrimonio" }]}
      formatLabel={formatMonthShort}
    />
  );
}
