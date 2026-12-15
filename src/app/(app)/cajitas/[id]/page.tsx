import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Coins, Percent, Sparkles, Target, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate, todayIso } from "@/lib/dates";
import { formatPct } from "@/lib/money";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listInstitutions } from "@/modules/institutions/service";
import { listAccountTransactions } from "@/modules/transactions/queries";
import { AccountTransactionsList } from "@/modules/transactions/components/account-transactions-list";
import { getPocketDetail } from "@/modules/pockets/queries";
import { GoalBar } from "@/modules/pockets/components/goal-bar";
import { PocketActions } from "@/modules/pockets/components/pocket-actions";
import { PocketQuickActions } from "@/modules/pockets/components/pocket-card";
import { PocketBalanceChart, PocketRateChart } from "@/modules/pockets/components/pocket-charts";
import { MonthlyTable } from "@/components/charts/monthly-table";
import { PocketRateDialog } from "@/modules/pockets/components/pocket-rate-dialog";
import { RateHistoryTable } from "@/modules/pockets/components/rate-history-table";

export const metadata: Metadata = { title: "Cajita" };

export default async function PocketDetailPage({ params }: PageProps<"/cajitas/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const [detail, institutions, accounts, transactions] = await Promise.all([
    getPocketDetail(user.id, id),
    listInstitutions(user.id),
    listAccountOptions(user.id),
    listAccountTransactions(user.id, id),
  ]);
  if (!detail) notFound();

  const { pocket } = detail;
  const today = todayIso();
  const institutionChoices = institutions.map((i) => ({ id: i.id, name: i.name, color: i.color }));
  const subtitle = [pocket.institution?.name, pocket.parentAccount ? `en ${pocket.parentAccount.name}` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/cajitas">
          <ArrowLeft /> Cajitas
        </Link>
      </Button>
      <PageHeader
        title={pocket.name}
        description={
          <>
            {subtitle || "Cajita"}
            {pocket.archived ? " · Archivada" : null} · Abierta el {formatDate(pocket.openingDate)}
          </>
        }
        actions={
          <>
            {pocket.rateEa !== null ? <Badge variant="secondary">{formatPct(pocket.rateEa)} E.A.</Badge> : null}
            <PocketActions pocket={pocket} institutions={institutionChoices} accounts={accounts} inDetail />
          </>
        }
      />

      {!pocket.archived ? (
        <div className="mb-6">
          <PocketQuickActions pocket={pocket} accounts={accounts} />
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Saldo registrado"
          value={<Amount value={pocket.balance} currency={pocket.currency} />}
          icon={Wallet}
        />
        <StatCard
          label="Estimado hoy"
          value={<Amount value={pocket.estimatedBalance} currency={pocket.currency} />}
          hint={
            <>
              <Amount value={pocket.accruedYield} signed /> desde el {formatDate(pocket.baselineDate)}
            </>
          }
          icon={Sparkles}
          tone="income"
        />
        <StatCard
          label="Tasa vigente"
          value={pocket.rateEa !== null ? `${formatPct(pocket.rateEa)} E.A.` : "Sin tasa"}
          hint={pocket.rates.length > 1 ? `${pocket.rates.length} tasas en el historial` : undefined}
          icon={Percent}
          tone="neutral"
        />
        <StatCard
          label="Rendimientos registrados"
          value={<Amount value={detail.yieldTotal} currency={pocket.currency} />}
          hint={
            <>
              Este año: <Amount value={detail.yieldThisYear} currency={pocket.currency} />
            </>
          }
          icon={Coins}
          tone="income"
        />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Saldo mensual</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {detail.balanceSeries.length ? (
              <>
                <PocketBalanceChart data={detail.balanceSeries} currency={pocket.currency} />
                <MonthlyTable
                  caption="Saldo de la cajita al cierre de cada mes"
                  columns={["Saldo"]}
                  currency={pocket.currency}
                  rows={detail.balanceSeries.map((p) => ({ month: p.month, values: [p.balance] }))}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Aún no hay movimientos para graficar.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="size-4" /> Meta
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pocket.goal && pocket.goalAmount ? (
              <GoalBar goal={pocket.goal} goalAmount={pocket.goalAmount} goalDate={pocket.goalDate} />
            ) : (
              <p className="text-sm text-muted-foreground">
                Esta cajita no tiene meta. Edítala para ponerle un monto y una fecha y ver cuánto te falta.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Historial de tasas</CardTitle>
            <CardAction>
              <PocketRateDialog
                pocket={pocket}
                trigger={
                  <Button size="sm" variant="outline">
                    <Percent /> Nueva tasa
                  </Button>
                }
              />
            </CardAction>
          </CardHeader>
          <CardContent>
            <RateHistoryTable rates={pocket.rates} today={today} />
          </CardContent>
        </Card>
        {pocket.rates.length >= 2 ? (
          <Card>
            <CardHeader>
              <CardTitle>Tasa E.A. por mes</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <PocketRateChart data={detail.rateSeries} />
              <MonthlyTable
                caption="Tasa E.A. vigente al cierre de cada mes"
                columns={["Tasa E.A."]}
                unit="percent"
                rows={detail.rateSeries.map((p) => ({ month: p.month, values: [p.rateEa] }))}
              />
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos</CardTitle>
          <CardAction>
            <Button asChild variant="ghost" size="sm">
              <Link href={`/movimientos?accounts=${pocket.id}`}>Ver todos</Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <AccountTransactionsList
            accountId={pocket.id}
            rows={transactions}
            emptyText="Esta cajita aún no tiene movimientos."
          />
        </CardContent>
      </Card>
    </>
  );
}
