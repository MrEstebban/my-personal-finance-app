"use client";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { CHART_COLORS } from "@/components/charts/palette";
import { formatMonthShort } from "@/lib/dates";
import type { LoanInterestPoint, LoanOwedPoint } from "../domain/loan-report";

/** Intereses causados por mes: a mi favor (me deben) y a mi cargo (debo), en morado y naranja (como ingreso y gasto). */
export function LoanInterestChart({ points }: { points: LoanInterestPoint[] }) {
  return (
    <TimeSeriesChart
      kind="bar"
      height={220}
      data={points.map((p) => ({ label: p.month, earned: p.earned, paid: p.paid }))}
      series={[
        { key: "earned", name: "A tu favor (te deben)", color: CHART_COLORS[0] },
        { key: "paid", name: "A tu cargo (debes)", color: CHART_COLORS[2] },
      ]}
      formatLabel={formatMonthShort}
    />
  );
}

/** Lo que me deben y lo que debo al cierre de cada mes. */
export function LoanOwedByMonthChart({
  points,
  receivable,
  payable,
}: {
  points: LoanOwedPoint[];
  receivable: boolean;
  payable: boolean;
}) {
  const series = [
    ...(receivable ? [{ key: "receivable", name: "Te deben", color: CHART_COLORS[0] }] : []),
    ...(payable ? [{ key: "payable", name: "Debes", color: CHART_COLORS[2] }] : []),
  ];
  return (
    <TimeSeriesChart
      kind={series.length > 1 ? "line" : "area"}
      data={points.map((p) => ({ label: p.month, receivable: p.receivable, payable: p.payable }))}
      series={series}
      formatLabel={formatMonthShort}
    />
  );
}
