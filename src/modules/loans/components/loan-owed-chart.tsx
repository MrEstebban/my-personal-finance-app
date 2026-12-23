"use client";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { formatMonthShort, type MonthKey } from "@/lib/dates";

/** Lo que se debía al cierre de cada mes (una serie: sin leyenda). */
export function LoanOwedChart({ data, label }: { data: { month: MonthKey; owed: number }[]; label: string }) {
  return (
    <TimeSeriesChart
      kind="area"
      data={data.map((d) => ({ label: d.month, owed: d.owed }))}
      series={[{ key: "owed", name: label }]}
      formatLabel={formatMonthShort}
    />
  );
}
