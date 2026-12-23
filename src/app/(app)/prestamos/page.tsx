import type { Metadata } from "next";
import { CalendarClock, HandCoins, Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate } from "@/lib/dates";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listLoans, summarizeLoans } from "@/modules/loans/queries";
import { LoanFormDialog } from "@/modules/loans/components/loan-form-dialog";
import { LoansTable } from "@/modules/loans/components/loans-table";

export const metadata: Metadata = { title: "Préstamos" };

export default async function LoansPage() {
  const user = await requireUser();
  const [loans, accounts] = await Promise.all([
    listLoans(user.id, { includeArchived: true }),
    listAccountOptions(user.id),
  ]);
  const active = loans.filter((l) => !l.archived);
  const receivable = active.filter((l) => l.direction === "RECEIVABLE");
  const payable = active.filter((l) => l.direction === "PAYABLE");
  const archived = loans.filter((l) => l.archived);
  const overview = summarizeLoans(loans);
  // El vencimiento más cercano entre lo que me deben y lo que debo.
  const next = [
    overview.nextCollection && { ...overview.nextCollection, verb: "Cobrar" },
    overview.nextPayment && { ...overview.nextPayment, verb: "Pagar" },
  ]
    .filter((n) => n !== null)
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  const newButton = (
    <LoanFormDialog
      accounts={accounts}
      trigger={
        <Button>
          <Plus /> Nuevo préstamo
        </Button>
      }
    />
  );

  return (
    <>
      <PageHeader title="Préstamos" description="Lo que te deben y lo que debes a otras personas" actions={newButton} />

      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon={HandCoins}
            title="Aún no tienes préstamos"
            description="Registra el dinero que prestas y el que te prestan, con o sin interés mensual, pagado cuando se pueda o en cuotas fijas. Los intereses se registran solos y cada abono te dice cuánto fue a intereses y cuánto a capital."
            action={newButton}
          />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Me deben"
              value={<Amount value={overview.receivable.total} />}
              hint={`${overview.receivable.count} ${overview.receivable.count === 1 ? "préstamo" : "préstamos"} con saldo`}
              icon={HandCoins}
              tone="income"
            />
            <StatCard
              label="Debo"
              value={<Amount value={overview.payable.total} />}
              hint={`${overview.payable.count} ${overview.payable.count === 1 ? "deuda" : "deudas"} con saldo`}
              icon={Wallet}
              tone="expense"
            />
            <StatCard
              label="Próximo cobro / pago"
              value={next ? <Amount value={next.amount} /> : "Sin fechas"}
              hint={
                next ? `${next.verb} · ${next.name} · ${formatDate(next.date)}` : "Ninguno con cuotas o fecha esperada"
              }
              icon={CalendarClock}
              tone={overview.overdueCount ? "expense" : "neutral"}
            />
          </div>
          {overview.overdueCount ? (
            <p role="status" className="mb-6 text-sm text-expense">
              {overview.overdueCount === 1 ? "1 préstamo atrasado" : `${overview.overdueCount} préstamos atrasados`}.
            </p>
          ) : null}

          {receivable.length ? (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Me deben</CardTitle>
              </CardHeader>
              <CardContent>
                <LoansTable loans={receivable} accounts={accounts} />
              </CardContent>
            </Card>
          ) : null}
          {payable.length ? (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Debo</CardTitle>
              </CardHeader>
              <CardContent>
                <LoansTable loans={payable} accounts={accounts} />
              </CardContent>
            </Card>
          ) : null}
        </>
      )}

      {archived.length ? (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">Archivados</h2>
          <Card>
            <CardContent>
              <LoansTable loans={archived} accounts={accounts} />
            </CardContent>
          </Card>
        </section>
      ) : null}
    </>
  );
}
