"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartLegend, ChartTooltip } from "@/components/charts/chart-tooltip";
import {
  CHART_COLORS,
  CHART_GRID,
  CHART_OTHER,
} from "@/components/charts/palette";
import { formatMoney, formatMoneyCompact } from "@/lib/money";

const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 11 };

/**
 * Barras horizontales agrupadas: período actual (morado) vs anterior (gris,
 * atenuado para que resalte el actual). Un solo eje; leyenda + tooltip.
 * Recibe las filas ya recortadas (el resto se ve en la tabla).
 */
export function CategoryComparisonChart({
  rows,
  currentLabel,
  previousLabel,
}: {
  rows: { name: string; current: number; previous: number }[];
  currentLabel: string;
  previousLabel: string;
}) {
  const data = rows;
  const series = [
    { key: "current", name: currentLabel, color: CHART_COLORS[0] },
    { key: "previous", name: previousLabel, color: CHART_OTHER },
  ];
  return (
    <div className="grid gap-3">
      <ChartLegend
        items={series.map((s) => ({ name: s.name, color: s.color }))}
      />
      <div style={{ height: data.length * 44 + 32 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 0, right: 8, bottom: 0, left: 0 }}
            barGap={2}
            barCategoryGap="24%"
          >
            <CartesianGrid
              horizontal={false}
              stroke={CHART_GRID}
              strokeWidth={1}
            />
            <XAxis
              type="number"
              tickLine={false}
              axisLine={false}
              tick={AXIS_TICK}
              tickFormatter={(v: number) => formatMoneyCompact(v)}
            />
            <YAxis
              type="category"
              dataKey="name"
              tickLine={false}
              axisLine={{ stroke: CHART_GRID }}
              tick={AXIS_TICK}
              width={112}
              tickFormatter={(v: string) =>
                v.length > 16 ? `${v.slice(0, 15)}…` : v
              }
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={(props) => (
                <ChartTooltip
                  active={props.active}
                  label={props.label as string}
                  payload={props.payload}
                  formatValue={(v) => formatMoney(v)}
                />
              )}
            />
            {series.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.name}
                fill={s.color}
                maxBarSize={14}
                radius={[0, 4, 4, 0]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
