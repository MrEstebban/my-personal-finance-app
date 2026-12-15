"use client";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { formatMonthShort } from "@/lib/dates";
import type { CurrencyCode } from "@/lib/money";

/** Saldo mensual del fondo (área). Una sola serie: sin leyenda. */
export function FundBalanceChart({
  data,
  currency,
}: {
  data: { label: string; balance: number }[];
  currency: CurrencyCode;
}) {
  return (
    <TimeSeriesChart
      data={data}
      series={[{ key: "balance", name: "Saldo" }]}
      kind="area"
      currency={currency}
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
