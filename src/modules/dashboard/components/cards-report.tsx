import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MonthlyTable } from "@/components/charts/monthly-table";
import { formatMoney } from "@/lib/money";
import type { CardsReport } from "../queries";
import { CardDebtByMonthChart, CardFeesChart, CardSpendChart } from "./card-report-charts";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular mt-0.5 text-lg font-semibold tracking-tight">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Gasto por tarjeta y mes, intereses y cuotas de manejo, y evolución de la deuda (cada gráfica con su tabla). */
export function CardsReportSection({ report, label }: { report: CardsReport; label: string }) {
  const { series, creditSeries, spend, fees, debt, totals } = report;
  const hasSpend = totals.spend > 0;
  const hasFees = totals.fees > 0;
  const hasDebt = debt.some((p) => p.total > 0);
  const byCardRows = (points: typeof spend, keys: typeof series) =>
    points.map((p) => ({ month: p.month, values: [...keys.map((s) => p.values[s.key] ?? 0), p.total] }));

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Tarjetas</CardTitle>
          <CardDescription>
            {label}. Las compras cuentan como gasto el día de la compra; pagar la tarjeta es una transferencia (no se
            cuenta dos veces). Intereses y cuota de manejo van aparte, como gasto financiero.
          </CardDescription>
        </div>
        <Button asChild size="sm" variant="ghost">
          <Link href="/tarjetas">Ver tarjetas</Link>
        </Button>
      </CardHeader>
      <CardContent className="grid gap-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Gastado con tarjetas" value={formatMoney(totals.spend)} hint="Crédito y débito" />
          <Stat
            label="Intereses y cuotas de manejo"
            value={formatMoney(totals.fees)}
            hint="Cargos del banco en las tarjetas"
          />
          {report.hasCreditCards ? (
            <Stat label="Deuda al final del rango" value={formatMoney(totals.debtNow)} hint="Tarjetas de crédito" />
          ) : null}
        </div>

        <div className="grid gap-3">
          <h3 className="text-sm font-medium">Gasto por tarjeta</h3>
          {hasSpend ? (
            <>
              <CardSpendChart points={spend} series={series} />
              <MonthlyTable
                caption="Gasto por tarjeta y mes"
                columns={[...series.map((s) => s.name), "Total"]}
                rows={byCardRows(spend, series)}
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              No hay gastos con tarjeta en este rango. Al registrar un gasto, elige la tarjeta en “Pagar con”.
            </p>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="grid content-start gap-3">
            <h3 className="text-sm font-medium">Intereses y cuotas de manejo</h3>
            {hasFees ? (
              <>
                <CardFeesChart points={fees} />
                <MonthlyTable
                  caption="Intereses, cuotas de manejo y otros cargos del banco por mes"
                  columns={["Cargos"]}
                  rows={fees.map((p) => ({ month: p.month, values: [p.total] }))}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Sin intereses ni cuotas de manejo en este rango.</p>
            )}
          </div>
          {report.hasCreditCards ? (
            <div className="grid content-start gap-3">
              <h3 className="text-sm font-medium">Deuda de las tarjetas de crédito</h3>
              {hasDebt ? (
                <>
                  <CardDebtByMonthChart points={debt} series={creditSeries} />
                  <MonthlyTable
                    caption="Deuda de cada tarjeta de crédito al cierre de cada mes"
                    columns={[...creditSeries.map((s) => s.name), "Total"]}
                    rows={byCardRows(debt, creditSeries)}
                  />
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Las tarjetas de crédito no tuvieron deuda en este rango.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
