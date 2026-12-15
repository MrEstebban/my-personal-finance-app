"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatMoney, formatPct } from "@/lib/money";
import { ChartTooltip } from "./chart-tooltip";

/**
 * Parte-de-un-todo (≤ 6 segmentos + "Otros"). La lista lateral muestra nombre,
 * monto y porcentaje: es la vía de lectura principal (algunos colores claros
 * no llegan a 3:1 de contraste, así que el valor nunca depende solo del color).
 */
export function DonutChart({
  data,
  centerLabel,
  centerValue,
  height = 220,
}: {
  data: { name: string; value: number; color: string }[];
  centerLabel?: string;
  centerValue?: string;
  height?: number;
}) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  return (
    <div className="grid items-center gap-6 sm:grid-cols-[minmax(0,220px)_1fr]">
      <div className="relative mx-auto w-full max-w-[220px]" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="64%"
              outerRadius="100%"
              paddingAngle={data.length > 1 ? 1.5 : 0}
              stroke="var(--card)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {data.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
            <Tooltip
              content={(props) => (
                <ChartTooltip
                  active={props.active}
                  payload={props.payload?.map((p) => ({ ...p, color: (p.payload as { color: string }).color }))}
                  formatValue={(v) => formatMoney(v)}
                />
              )}
            />
          </PieChart>
        </ResponsiveContainer>
        {centerValue ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            {centerLabel ? <span className="text-xs text-muted-foreground">{centerLabel}</span> : null}
            <span className="text-base font-semibold">{centerValue}</span>
          </div>
        ) : null}
      </div>
      <ul className="grid gap-2 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: d.color }} />
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            <span className="tabular font-medium">{formatMoney(d.value)}</span>
            <span className="tabular w-14 text-right text-xs text-muted-foreground">
              {total ? formatPct((d.value / total) * 100, 1) : "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
