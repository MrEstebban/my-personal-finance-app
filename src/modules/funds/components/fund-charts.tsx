"use client";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { formatMonthShort } from "@/lib/dates";

/** Saldo mensual del fondo (área). Una sola serie: sin leyenda. */
export function FundBalanceChart({ data }: { data: { label: string; balance: number }[] }) {
  return (
    <TimeSeriesChart
      data={data}
      series={[{ key: "balance", name: "Saldo" }]}
      kind="area"
      formatLabel={formatMonthShort}
    />
  );
}

/** Rentabilidad E.A. por mes (línea, en %). Gráfica aparte: nunca doble eje. */
export function FundRateChart({ data }: { data: { label: string; rateEa: number }[] }) {
  return (
    <TimeSeriesChart
      data={data}
      series={[{ key: "rateEa", name: "E.A." }]}
      kind="line"
      unit="percent"
      zeroLine={data.some((d) => d.rateEa < 0)}
      formatLabel={formatMonthShort}
    />
  );
}
