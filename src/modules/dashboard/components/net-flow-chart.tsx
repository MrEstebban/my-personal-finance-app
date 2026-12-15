"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartLegend, ChartTooltip } from "@/components/charts/chart-tooltip";
import { CHART_COLORS, CHART_GRID } from "@/components/charts/palette";
import { formatMonthShort, type MonthKey } from "@/lib/dates";
import { formatMoney, formatMoneyCompact } from "@/lib/money";

const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 11 };
const SURPLUS = CHART_COLORS[0];
const DEFICIT = CHART_COLORS[2];

/** Ahorro neto por mes: barras sobre/bajo cero (morado = sobró, naranja = faltó). */
export function NetFlowChart({
  data,
}: {
  data: { month: MonthKey; net: number }[];
}) {
  return (
    <div className="grid gap-3">
      <ChartLegend
        items={[
          { name: "Sobró (ingresos > gastos)", color: SURPLUS },
          { name: "Faltó (gastos > ingresos)", color: DEFICIT },
        ]}
      />
      <div style={{ height: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            barCategoryGap="24%"
          >
            <CartesianGrid
              vertical={false}
              stroke={CHART_GRID}
              strokeWidth={1}
            />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tick={AXIS_TICK}
              tickFormatter={formatMonthShort}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={AXIS_TICK}
              tickFormatter={(v: number) => formatMoneyCompact(v)}
              width={64}
            />
            <ReferenceLine
              y={0}
              stroke="var(--muted-foreground)"
              strokeWidth={1}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={(props) => (
                <ChartTooltip
                  active={props.active}
                  label={props.label as string}
                  formatLabel={formatMonthShort}
                  payload={props.payload?.map((p) => ({
                    ...p,
                    name: "Ahorro neto",
                    color: Number(p.value) < 0 ? DEFICIT : SURPLUS,
                  }))}
                  formatValue={(v) =>
                    `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatMoney(Math.abs(v))}`
                  }
                />
              )}
            />
            <Bar dataKey="net" maxBarSize={24} radius={4}>
              {data.map((d) => (
                <Cell key={d.month} fill={d.net < 0 ? DEFICIT : SURPLUS} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
