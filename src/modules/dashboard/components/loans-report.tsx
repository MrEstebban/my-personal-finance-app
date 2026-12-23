import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MonthlyTable } from "@/components/charts/monthly-table";
import { formatMoney } from "@/lib/money";
import type { LoansReport } from "../queries";
import { LoanInterestChart, LoanOwedByMonthChart } from "./loan-report-charts";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular mt-0.5 text-lg font-semibold tracking-tight">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Intereses de préstamos por mes (a favor y a cargo) y evolución de lo que me deben y lo que debo. */
export function LoansReportSection({ report, label }: { report: LoansReport; label: string }) {
  const { interest, owed, totals, hasReceivable, hasPayable } = report;
  const hasInterest = totals.earned > 0 || totals.paid > 0;
  const hasOwed = owed.some((p) => p.receivable > 0 || p.payable > 0);
  const owedColumns = [...(hasReceivable ? ["Te deben"] : []), ...(hasPayable ? ["Debes"] : [])];

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Préstamos</CardTitle>
          <CardDescription>
            {label}. Prestar y abonar son transferencias (no son ingreso ni gasto); los intereses van aparte: a tu favor
            como rendimiento, a tu cargo como gasto financiero.
          </CardDescription>
        </div>
        <Button asChild size="sm" variant="ghost">
          <Link href="/prestamos">Ver préstamos</Link>
        </Button>
      </CardHeader>
      <CardContent className="grid gap-6">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Intereses a tu favor" value={formatMoney(totals.earned)} hint="Causados en lo que te deben" />
          <Stat label="Intereses a tu cargo" value={formatMoney(totals.paid)} hint="Causados en lo que debes" />
          <Stat label="Te deben" value={formatMoney(totals.receivableNow)} hint="Al final del rango" />
          <Stat label="Debes" value={formatMoney(totals.payableNow)} hint="Al final del rango" />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="grid content-start gap-3">
            <h3 className="text-sm font-medium">Intereses por mes</h3>
            {hasInterest ? (
              <>
                <LoanInterestChart points={interest} />
                <MonthlyTable
                  caption="Intereses de préstamos causados por mes"
                  columns={["A tu favor", "A tu cargo"]}
                  rows={interest.map((p) => ({ month: p.month, values: [p.earned, p.paid] }))}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Sin intereses de préstamos en este rango.</p>
            )}
          </div>
          <div className="grid content-start gap-3">
            <h3 className="text-sm font-medium">Saldo al cierre de cada mes</h3>
            {hasOwed ? (
              <>
                <LoanOwedByMonthChart points={owed} receivable={hasReceivable} payable={hasPayable} />
                <MonthlyTable
                  caption="Lo que te deben y lo que debes en préstamos al cierre de cada mes"
                  columns={owedColumns}
                  rows={owed.map((p) => ({
                    month: p.month,
                    values: [...(hasReceivable ? [p.receivable] : []), ...(hasPayable ? [p.payable] : [])],
                  }))}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Ningún préstamo con saldo en este rango.</p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
