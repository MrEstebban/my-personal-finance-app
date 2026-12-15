"use client";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { formatMonthShort, type MonthKey } from "@/lib/dates";

/** Deuda de la tarjeta al cierre de cada mes (una serie: sin leyenda). */
export function CardDebtChart({ data }: { data: { month: MonthKey; debt: number }[] }) {
  return (
    <TimeSeriesChart
      kind="area"
      data={data.map((d) => ({ label: d.month, debt: d.debt }))}
      series={[{ key: "debt", name: "Deuda" }]}
      formatLabel={formatMonthShort}
    />
  );
}
