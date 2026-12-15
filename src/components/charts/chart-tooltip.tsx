"use client";

import type { ReactNode } from "react";

type Row = { name?: ReactNode; value?: unknown; color?: string; dataKey?: unknown };

/**
 * Tooltip de gráficas: el valor es lo protagonista y el nombre de la serie
 * secundario; cada fila lleva una línea corta del color de la serie.
 */
export function ChartTooltip({
  active,
  label,
  payload,
  formatValue,
  formatLabel,
}: {
  active?: boolean;
  label?: ReactNode;
  payload?: readonly Row[];
  formatValue: (value: number) => string;
  formatLabel?: (label: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-36 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      {label !== undefined && label !== "" ? (
        <p className="mb-1.5 text-muted-foreground">{formatLabel ? formatLabel(String(label)) : label}</p>
      ) : null}
      <div className="grid gap-1">
        {payload.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: row.color }} />
            <span className="tabular font-semibold">{formatValue(Number(row.value ?? 0))}</span>
            <span className="truncate text-muted-foreground">{row.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Leyenda (siempre presente con 2+ series): clave + texto en color de texto, no de serie. */
export function ChartLegend({ items }: { items: { name: string; color: string; shape?: "line" | "rect" }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((item) => (
        <li key={item.name} className="flex items-center gap-1.5">
          <span
            className={item.shape === "line" ? "h-0.5 w-3.5 rounded-full" : "size-2.5 rounded-sm"}
            style={{ backgroundColor: item.color }}
          />
          {item.name}
        </li>
      ))}
    </ul>
  );
}
