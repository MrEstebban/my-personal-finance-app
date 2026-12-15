"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartLegend, ChartTooltip } from "@/components/charts/chart-tooltip";
import { CHART_COLORS, CHART_GRID } from "@/components/charts/palette";
import { formatPct } from "@/lib/money";

const AXIS_TICK = { fill: "var(--muted-foreground)", fontSize: 11 };

/** Color por tipo de producto, en el orden fijo de la paleta (nunca por rango). */
const KIND_COLOR = {
  POCKET: CHART_COLORS[0],
  CDT: CHART_COLORS[1],
  FUND: CHART_COLORS[2],
} as const;
const KIND_LABEL = { POCKET: "Cajitas", CDT: "CDTs", FUND: "Fondos" } as const;

/** E.A. de cada producto activo (barras horizontales, de mayor a menor), coloreada por tipo. */
export function ProductRatesChart({
  rows,
}: {
  rows: { name: string; kind: keyof typeof KIND_COLOR; rateEa: number }[];
}) {
  const kinds = (Object.keys(KIND_COLOR) as (keyof typeof KIND_COLOR)[]).filter(
    (k) => rows.some((r) => r.kind === k),
  );
  return (
    <div className="grid gap-3">
      {kinds.length > 1 ? (
        <ChartLegend
          items={kinds.map((k) => ({
            name: KIND_LABEL[k],
            color: KIND_COLOR[k],
          }))}
        />
      ) : null}
      <div style={{ height: rows.length * 32 + 32 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 0, right: 8, bottom: 0, left: 0 }}
            barCategoryGap="28%"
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
              tickFormatter={(v: number) => `${v.toLocaleString("es-CO")} %`}
            />
            <YAxis
              type="category"
              dataKey="name"
              tickLine={false}
              axisLine={{ stroke: CHART_GRID }}
              tick={AXIS_TICK}
              width={128}
              tickFormatter={(v: string) =>
                v.length > 18 ? `${v.slice(0, 17)}…` : v
              }
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={(props) => (
                <ChartTooltip
                  active={props.active}
                  label={props.label as string}
                  payload={props.payload?.map((p) => ({
                    ...p,
                    name: KIND_LABEL[
                      (p.payload as { kind: keyof typeof KIND_COLOR }).kind
                    ],
                    color:
                      KIND_COLOR[
                        (p.payload as { kind: keyof typeof KIND_COLOR }).kind
                      ],
                  }))}
                  formatValue={(v) => `${formatPct(v)} E.A.`}
                />
              )}
            />
            <Bar dataKey="rateEa" maxBarSize={16} radius={[0, 4, 4, 0]}>
              {rows.map((r, i) => (
                <Cell key={i} fill={KIND_COLOR[r.kind]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
