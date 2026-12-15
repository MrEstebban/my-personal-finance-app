"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney, formatMoneyCompact, formatPct, type CurrencyCode } from "@/lib/money";
import { ChartLegend, ChartTooltip } from "./chart-tooltip";
import { CHART_COLORS, CHART_GRID } from "./palette";

export type Series = { key: string; name: string; color?: string };
export type Datum = { label: string } & Record<string, number | string | null>;

const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 11 };

/**
 * Serie temporal (meses, días) con un solo eje Y.
 * - kind "area": evolución de un saldo (relleno al 10 %).
 * - kind "line": tendencias comparables (tasas, varias series).
 * - kind "bar": montos por período (barras ≤ 24px, punta redondeada).
 * Nunca dos ejes Y: si las medidas son distintas, usa dos gráficas.
 */
export function TimeSeriesChart({
  data,
  series,
  kind = "area",
  height = 260,
  unit = "money",
  currency = "COP",
  formatLabel,
  zeroLine = false,
}: {
  data: Datum[];
  series: Series[];
  kind?: "area" | "line" | "bar";
  height?: number;
  unit?: "money" | "percent";
  currency?: CurrencyCode;
  formatLabel?: (label: string) => string;
  zeroLine?: boolean;
}) {
  const colored = series.map((s, i) => ({ ...s, color: s.color ?? CHART_COLORS[i % CHART_COLORS.length] }));
  const formatValue = unit === "percent" ? (v: number) => formatPct(v) : (v: number) => formatMoney(v, currency);
  const formatTick =
    unit === "percent"
      ? (v: number) => `${v.toLocaleString("es-CO")} %`
      : (v: number) => formatMoneyCompact(v, currency);

  const common = {
    data,
    margin: { top: 8, right: 8, bottom: 0, left: 0 },
  };
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke={CHART_GRID} strokeWidth={1} />
      <XAxis
        dataKey="label"
        tickLine={false}
        axisLine={{ stroke: CHART_GRID }}
        tick={AXIS_TICK}
        tickFormatter={formatLabel}
        interval="preserveStartEnd"
        minTickGap={16}
      />
      <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} tickFormatter={formatTick} width={64} />
      {zeroLine ? <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeWidth={1} /> : null}
      <Tooltip
        cursor={
          kind === "bar"
            ? { fill: "var(--muted)", opacity: 0.6 }
            : { stroke: "var(--muted-foreground)", strokeWidth: 1 }
        }
        content={(props) => (
          <ChartTooltip
            active={props.active}
            label={props.label as string}
            payload={props.payload}
            formatValue={formatValue}
            formatLabel={formatLabel}
          />
        )}
      />
    </>
  );

  return (
    <div className="grid gap-3">
      {colored.length > 1 ? (
        <ChartLegend
          items={colored.map((s) => ({ name: s.name, color: s.color, shape: kind === "line" ? "line" : "rect" }))}
        />
      ) : null}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          {kind === "bar" ? (
            <BarChart {...common} barGap={2} barCategoryGap="24%">
              {axes}
              {colored.map((s) => (
                <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} maxBarSize={24} radius={[4, 4, 0, 0]} />
              ))}
            </BarChart>
          ) : kind === "line" ? (
            <LineChart {...common}>
              {axes}
              {colored.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
                  connectNulls
                />
              ))}
            </LineChart>
          ) : (
            <AreaChart {...common}>
              {axes}
              {colored.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color}
                  strokeWidth={2}
                  fill={s.color}
                  fillOpacity={0.1}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
                />
              ))}
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
