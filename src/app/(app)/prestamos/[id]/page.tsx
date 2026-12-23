import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, HandCoins, Landmark, Percent, PlusCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Amount } from "@/components/amount";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { MonthlyTable } from "@/components/charts/monthly-table";
import { formatDate } from "@/lib/dates";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { AccountTransactionsList } from "@/modules/transactions/components/account-transactions-list";
import { describeLoanRate, describeLoanRepayment, LOAN_DIRECTION_LABELS } from "@/modules/loans/domain/labels";
import { getLoanDetail, type LoanDetail } from "@/modules/loans/queries";
import { LoanActions } from "@/modules/loans/components/loan-actions";
import { LendMoreDialog, LoanPaymentDialog } from "@/modules/loans/components/loan-dialogs";
import { LoanOwedChart } from "@/modules/loans/components/loan-owed-chart";
import { InstallmentStatusBadge, LoanStatusBadge } from "@/modules/loans/components/loan-status";

export const metadata: Metadata = { title: "Préstamo" };

export default async function LoanDetailPage({ params }: PageProps<"/prestamos/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const [loan, accounts] = await Promise.all([getLoanDetail(user.id, id), listAccountOptions(user.id)]);
  if (!loan) notFound();

  const receivable = loan.direction === "RECEIVABLE";
  const open = !loan.archived && loan.writtenOffAt === null;
  const owedLabel = receivable ? `${loan.counterparty} te debe` : `Le debes a ${loan.counterparty}`;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/prestamos">
          <ArrowLeft /> Préstamos
        </Link>
      </Button>
      <PageHeader
        title={loan.name}
        description={
          <>
            {LOAN_DIRECTION_LABELS[loan.direction]} · {loan.counterparty} · desde el {formatDate(loan.terms.startDate)}
            {loan.archived ? " · Archivado" : null}
          </>
        }
        actions={
          <>
            <LoanStatusBadge status={loan.status} direction={loan.direction} />
            <LoanActions loan={loan} accounts={accounts} inDetail />
          </>
        }
      />

      {open ? (
        <div className="mb-6 flex flex-wrap gap-2">
          {loan.owed > 0 ? (
            <LoanPaymentDialog
              loan={loan}
              accounts={accounts}
              trigger={
                <Button size="sm">
                  <HandCoins /> Registrar abono
                </Button>
              }
            />
          ) : null}
          <LendMoreDialog
            loan={loan}
            accounts={accounts}
            trigger={
              <Button size="sm" variant="outline">
                <PlusCircle /> {receivable ? "Prestar más" : "Recibir más"}
              </Button>
            }
          />
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label={owedLabel}
          value={<Amount value={loan.owed} />}
          hint={
            <>
              Capital <Amount value={loan.principal} /> · intereses <Amount value={loan.pendingInterest} />
            </>
          }
          icon={HandCoins}
          tone={receivable ? "income" : "expense"}
        />
        <StatCard
          label="Prestado"
          value={<Amount value={loan.disbursed} />}
          hint={
            <>
              Abonado <Amount value={loan.paid} /> · intereses causados <Amount value={loan.interestAccrued} />
            </>
          }
          icon={Landmark}
          tone="neutral"
        />
        <StatCard
          label="Condiciones"
          value={describeLoanRate(loan.terms)}
          hint={
            <>
              {describeLoanRepayment(loan.terms)}
              {loan.nextDue ? (
                <>
                  {" "}
                  · próximo: <Amount value={loan.nextDue.amount} /> el {formatDate(loan.nextDue.date)}
                </>
              ) : null}
            </>
          }
          icon={Percent}
        />
      </div>
      {loan.unrecordedInterest > 0 ? (
        <p className="mb-6 text-sm text-muted-foreground">
          Incluye <Amount value={loan.unrecordedInterest} /> de intereses ya causados que aún no aparecen en
          Movimientos: se registran con el próximo movimiento del préstamo o la tarea diaria.
        </p>
      ) : null}
      {loan.notes ? <p className="mb-6 text-sm text-muted-foreground">{loan.notes}</p> : null}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>
            {receivable ? "Lo que te debía al cierre de cada mes" : "Lo que debías al cierre de cada mes"}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <LoanOwedChart data={loan.owedSeries} label={receivable ? "Me debe" : "Debo"} />
          <MonthlyTable
            caption="Saldo del préstamo al cierre de cada mes"
            columns={["Saldo"]}
            rows={loan.owedSeries.map((p) => ({ month: p.month, values: [p.owed] }))}
          />
        </CardContent>
      </Card>

      {loan.installments.length ? <InstallmentsCard loan={loan} /> : null}

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <InterestCard loan={loan} />
        <PaymentsCard loan={loan} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos</CardTitle>
        </CardHeader>
        <CardContent>
          <AccountTransactionsList
            accountId={loan.id}
            rows={loan.transactions}
            transferLabels={
              receivable ? { in: "Prestado desde", out: "Abono a" } : { in: "Abono desde", out: "Recibido en" }
            }
            emptyText="Aún no hay movimientos."
          />
        </CardContent>
      </Card>
    </>
  );
}

function InstallmentsCard({ loan }: { loan: LoanDetail }) {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Cuotas</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>#</TableHead>
              <TableHead>Fecha</TableHead>
              <TableHead className="text-right">Cuota</TableHead>
              <TableHead className="text-right">Intereses</TableHead>
              <TableHead className="text-right">Capital</TableHead>
              <TableHead className="text-right">Abonado</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loan.installments.map((row) => (
              <TableRow key={row.number}>
                <TableCell>{row.number}</TableCell>
                <TableCell className="whitespace-nowrap">{formatDate(row.dueDate)}</TableCell>
                <TableCell className="text-right font-medium">
                  <Amount value={row.payment} />
                </TableCell>
                <TableCell className="text-right">
                  <Amount value={row.interest} />
                </TableCell>
                <TableCell className="text-right">
                  <Amount value={row.principal} />
                </TableCell>
                <TableCell className="text-right">
                  <Amount value={row.paid} />
                </TableCell>
                <TableCell>
                  <InstallmentStatusBadge status={row.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function InterestCard({ loan }: { loan: LoanDetail }) {
  const periods = [...loan.interestPeriods].reverse();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Intereses causados</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {loan.terms.monthlyRatePct <= 0 ? (
          <p className="text-sm text-muted-foreground">Préstamo sin interés.</p>
        ) : periods.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún no se cierra el primer periodo.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Periodo</TableHead>
                <TableHead className="text-right">Base</TableHead>
                <TableHead className="text-right">Interés</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {periods.map((p) => (
                <TableRow key={p.periodEnd}>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(p.periodStart)} – {formatDate(p.periodEnd)}
                    {!p.recorded && p.amount > 0 ? (
                      <Badge variant="outline" className="ml-2">
                        Por registrar
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount value={p.base} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount value={p.amount} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function PaymentsCard({ loan }: { loan: LoanDetail }) {
  const payments = [...loan.payments].reverse();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Abonos</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        {payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún no hay abonos.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead className="text-right">Monto</TableHead>
                <TableHead className="text-right">A intereses</TableHead>
                <TableHead className="text-right">A capital</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((p, i) => (
                <TableRow key={p.id ?? `${p.date}-${i}`}>
                  <TableCell className="whitespace-nowrap">
                    {formatDate(p.date)}
                    {p.kind === "WRITE_OFF" ? (
                      <span className="block text-xs text-muted-foreground">
                        {loan.direction === "RECEIVABLE" ? "Dado por perdido" : "Perdonada"}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    <Amount value={p.amount} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount value={p.toInterest} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Amount value={p.toPrincipal} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
