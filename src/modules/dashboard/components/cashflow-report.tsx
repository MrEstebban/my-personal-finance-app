import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { formatDate, formatMonth, type MonthKey } from "@/lib/dates";
import { formatMoney, formatPct } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { MonthRangePreset } from "../domain/cashflow-range";
import type { CashflowReport } from "../queries";
import { NetFlowChart } from "./net-flow-chart";

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

export function rangeQuery(from: MonthKey, to: MonthKey) {
  return `desde=${from}&hasta=${to}`;
}

export function rangeLabel(from: MonthKey, to: MonthKey) {
  return from === to
    ? capitalize(formatMonth(from))
    : `${capitalize(formatMonth(from))} – ${formatMonth(to)}`;
}

/**
 * Filtro de rango (va primero, en una fila): atajos + "Desde / Hasta" por mes.
 * Es un formulario GET sin JavaScript; `keepQuery` conserva los parámetros de
 * otras secciones (la comparación por categoría).
 */
export function RangeFilter({
  from,
  to,
  presets,
  keepQuery,
}: {
  from: MonthKey;
  to: MonthKey;
  presets: MonthRangePreset[];
  keepQuery: string;
}) {
  const hidden = [...new URLSearchParams(keepQuery).entries()];
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label="Rangos rápidos"
      >
        {presets.map((p) => {
          const active = p.from === from && p.to === to;
          return (
            <Button
              key={p.key}
              asChild
              size="sm"
              variant={active ? "default" : "outline"}
            >
              <Link
                href={`/tableros?${keepQuery}&${rangeQuery(p.from, p.to)}`}
                scroll={false}
                aria-current={active ? "true" : undefined}
              >
                {p.label}
              </Link>
            </Button>
          );
        })}
      </div>
      <form
        method="get"
        action="/tableros"
        className="flex flex-wrap items-end gap-1.5 sm:ml-auto"
      >
        {hidden.map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <label className="grid gap-0.5 text-xs">
          <span className="text-muted-foreground">Desde</span>
          <input
            type="month"
            name="desde"
            defaultValue={from}
            pattern="\d{4}-\d{2}"
            placeholder="AAAA-MM"
            className={cn(
              "border-input bg-background h-8 rounded-lg border px-2 text-sm",
              "dark:bg-input/30",
            )}
          />
        </label>
        <label className="grid gap-0.5 text-xs">
          <span className="text-muted-foreground">Hasta</span>
          <input
            type="month"
            name="hasta"
            defaultValue={to}
            pattern="\d{4}-\d{2}"
            placeholder="AAAA-MM"
            className={cn(
              "border-input bg-background h-8 rounded-lg border px-2 text-sm",
              "dark:bg-input/30",
            )}
          />
        </label>
        <Button type="submit" size="sm" variant="outline">
          Aplicar
        </Button>
      </form>
    </div>
  );
}

function Stat({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border p-3">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="mt-1 text-lg font-semibold tracking-tight">{children}</p>
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </div>
  );
}

/** Flujo de caja mensual del rango: totales, barras de ahorro neto y tabla con acumulado. */
export function CashflowSection({
  report,
  label,
}: {
  report: CashflowReport;
  label: string;
}) {
  const { rows, totals, average, deficitMonths } = report;
  const hasData = rows.some((r) => r.income || r.expense);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Flujo de caja</CardTitle>
        <CardDescription>
          {label}. Ingresos menos gastos de cada mes (sin rendimientos,
          impuestos ni traslados).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {!hasData ? (
          <p className="text-muted-foreground text-sm">
            No hay ingresos ni gastos registrados en este rango.
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Stat
                label="Ingresos"
                hint={`≈ ${formatMoney(average.income)} al mes`}
              >
                {formatMoney(totals.income)}
              </Stat>
              <Stat
                label="Gastos"
                hint={`≈ ${formatMoney(average.expense)} al mes`}
              >
                {formatMoney(totals.expense)}
              </Stat>
              <Stat
                label="Ahorro neto"
                hint={
                  totals.savingsRate === null
                    ? "Sin ingresos"
                    : `Tasa de ahorro ${formatPct(totals.savingsRate, 1)}`
                }
              >
                <Amount value={totals.net} signed />
              </Stat>
              <Stat
                label="Meses en déficit"
                hint={
                  deficitMonths
                    ? "Meses en que se gastó más de lo que entró"
                    : "Todos los meses sobró dinero"
                }
              >
                {deficitMonths} de {rows.length}
              </Stat>
            </div>
            <NetFlowChart
              data={rows.map((r) => ({ month: r.month, net: r.net }))}
            />
            <details className="text-sm" open={rows.length <= 6}>
              <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-xs">
                Detalle por mes
              </summary>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[36rem]">
                  <caption className="sr-only">
                    Flujo de caja por mes con el acumulado
                  </caption>
                  <thead className="text-muted-foreground text-xs">
                    <tr className="border-b">
                      {[
                        "Mes",
                        "Ingresos",
                        "Gastos",
                        "Neto",
                        "Tasa de ahorro",
                        "Acumulado",
                      ].map((h, i) => (
                        <th
                          key={h}
                          scope="col"
                          className={cn(
                            "py-1.5 font-medium",
                            i ? "text-right" : "text-left",
                          )}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.map((r) => (
                      <tr key={r.month}>
                        <th
                          scope="row"
                          className="py-1.5 text-left font-normal"
                        >
                          {capitalize(formatMonth(r.month))}
                        </th>
                        <td className="tabular py-1.5 text-right">
                          {formatMoney(r.income)}
                        </td>
                        <td className="tabular py-1.5 text-right">
                          {formatMoney(r.expense)}
                        </td>
                        <td className="py-1.5 text-right">
                          <Amount value={r.net} signed />
                        </td>
                        <td className="tabular text-muted-foreground py-1.5 text-right">
                          {r.savingsRate === null
                            ? "—"
                            : formatPct(r.savingsRate, 1)}
                        </td>
                        <td className="py-1.5 text-right">
                          <Amount value={r.cumulative} signed />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Los gastos individuales más grandes del rango. */
export function TopExpensesSection({
  report,
  label,
}: {
  report: CashflowReport;
  label: string;
}) {
  const items = report.topExpenses;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Top de gastos</CardTitle>
        <CardDescription>
          Los {items.length || 10} gastos más grandes · {label}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {items.length ? (
          <ol className="divide-y">
            {items.map((t, i) => (
              <li
                key={t.id}
                className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <span className="text-muted-foreground w-5 shrink-0 text-right text-xs tabular-nums">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {t.note || t.category || "Gasto"}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {formatDate(t.date)} · {t.category ?? "Sin categoría"} ·{" "}
                    {t.account}
                    {t.currency !== "COP"
                      ? ` · ${formatMoney(t.amount, t.currency)}`
                      : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tabular text-sm font-medium">
                    {formatMoney(t.amountCop)}
                  </p>
                  {t.share !== null ? (
                    <p className="text-muted-foreground text-xs">
                      {formatPct(t.share, 1)} del total
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted-foreground text-sm">
            No hay gastos registrados en este rango.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
