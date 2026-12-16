"use client";

import { TimeSeriesChart, type Series } from "@/components/charts/time-series-chart";
import { CHART_COLORS, CHART_OTHER } from "@/components/charts/palette";
import { formatMonthShort, type MonthKey } from "@/lib/dates";
import type { CardMonthPoint, CardSeries } from "../domain/card-report";

/** El color sigue a la tarjeta (su lugar fijo), nunca a su posición en el rango. */
function toSeries(series: CardSeries[]): Series[] {
  return series.map((s) => ({
    key: s.key,
    name: s.name,
    color: s.colorIndex === null ? CHART_OTHER : CHART_COLORS[s.colorIndex],
  }));
}

const toData = (points: CardMonthPoint[]) => points.map((p) => ({ label: p.month, ...p.values }));

/** Gasto de cada mes con cada tarjeta (barras agrupadas por mes). */
export function CardSpendChart({ points, series }: { points: CardMonthPoint[]; series: CardSeries[] }) {
  return <TimeSeriesChart kind="bar" data={toData(points)} series={toSeries(series)} formatLabel={formatMonthShort} />;
}

/** Intereses, cuota de manejo y otros cargos del banco de cada mes (una serie). */
export function CardFeesChart({ points }: { points: { month: MonthKey; total: number }[] }) {
  return (
    <TimeSeriesChart
      kind="bar"
      height={200}
      data={points.map((p) => ({ label: p.month, fees: p.total }))}
      series={[{ key: "fees", name: "Intereses y cuotas de manejo" }]}
      formatLabel={formatMonthShort}
    />
  );
}

/** Deuda de cada tarjeta de crédito al cierre de cada mes. */
export function CardDebtByMonthChart({ points, series }: { points: CardMonthPoint[]; series: CardSeries[] }) {
  return (
    <TimeSeriesChart
      kind={series.length > 1 ? "line" : "area"}
      data={toData(points)}
      series={toSeries(series)}
      formatLabel={formatMonthShort}
    />
  );
}
