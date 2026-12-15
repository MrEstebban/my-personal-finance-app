"use client";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { formatMonthShort, type MonthKey } from "@/lib/dates";
import type { CurrencyCode } from "@/lib/money";

/** Saldo al cierre de cada mes (una serie: sin leyenda). */
export function PocketBalanceChart({
  data,
  currency,
}: {
  data: { month: MonthKey; balance: number }[];
  currency: CurrencyCode;
}) {
  return (
    <TimeSeriesChart
      kind="area"
      data={data.map((d) => ({ label: d.month, balance: d.balance }))}
      series={[{ key: "balance", name: "Saldo" }]}
      currency={currency}
      formatLabel={formatMonthShort}
    />
  );
}

/** Tasa E.A. vigente al cierre de cada mes. */
export function PocketRateChart({ data }: { data: { month: MonthKey; rateEa: number | null }[] }) {
  return (
    <TimeSeriesChart
      kind="line"
      unit="percent"
      height={200}
      data={data.map((d) => ({ label: d.month, rate: d.rateEa }))}
      series={[{ key: "rate", name: "Tasa E.A." }]}
      formatLabel={formatMonthShort}
    />
  );
}
