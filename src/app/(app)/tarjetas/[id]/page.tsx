import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, CreditCard, Layers, Receipt, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { MonthlyTable } from "@/components/charts/monthly-table";
import { formatDate, todayIso } from "@/lib/dates";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listInstitutions } from "@/modules/institutions/service";
import { AccountTransactionsList } from "@/modules/transactions/components/account-transactions-list";
import { getCardDetail, listDeferrablePurchases } from "@/modules/cards/queries";
import { CardActions } from "@/modules/cards/components/card-actions";
import { CardChargeDialog } from "@/modules/cards/components/card-charge-dialog";
import { CardCycleDialog, CycleHistoryTable } from "@/modules/cards/components/card-cycle-dialog";
import { CardDebtChart } from "@/modules/cards/components/card-debt-chart";
import { cardLabel, describeCycle } from "@/modules/cards/components/card-status";
import { CreditCardQuickActions, CreditLimitBar, NextPaymentInfo } from "@/modules/cards/components/card-tiles";
import { InstallmentPlanDialog } from "@/modules/cards/components/installment-plan-dialog";
import { InstallmentPlansTable } from "@/modules/cards/components/installment-plans";
import { StatementsTable } from "@/modules/cards/components/statements-table";

export const metadata: Metadata = { title: "Tarjeta" };

export default async function CardDetailPage({ params }: PageProps<"/tarjetas/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const [card, institutions, accounts, purchases] = await Promise.all([
    getCardDetail(user.id, id),
    listInstitutions(user.id),
    listAccountOptions(user.id),
    listDeferrablePurchases(user.id, id),
  ]);
  if (!card) notFound();

  const today = todayIso();
  const institutionChoices = institutions.map((i) => ({ id: i.id, name: i.name, color: i.color }));
  const credit = card.credit;
  const subtitle = [cardLabel(card), card.institution?.name, credit ? "Crédito" : `Débito de ${card.account.name}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/tarjetas">
          <ArrowLeft /> Tarjetas
        </Link>
      </Button>
      <PageHeader
        title={card.name}
        description={
          <>
            {subtitle}
            {card.archived ? " · Archivada" : null}
          </>
        }
        actions={
          <>
            {credit?.cycle ? <Badge variant="secondary">{describeCycle(credit.cycle)}</Badge> : null}
            <CardActions card={card} institutions={institutionChoices} accounts={accounts} inDetail />
          </>
        }
      />

      {credit ? (
        <>
          {!card.archived ? (
            <div className="mb-6 flex flex-wrap gap-2">
              <CreditCardQuickActions card={card} accounts={accounts} today={today} statements={card.statements} />
              <CardChargeDialog
                card={card}
                trigger={
                  <Button size="sm" variant="ghost">
                    <Receipt /> Cargo del banco
                  </Button>
                }
              />
            </div>
          ) : null}

          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard
              label={credit.creditInFavor > 0 ? "Saldo a favor" : "Debes"}
              value={<Amount value={credit.creditInFavor > 0 ? credit.creditInFavor : credit.debt} />}
              hint={
                credit.deferred > 0 ? (
                  <>
                    Incluye <Amount value={credit.deferred} /> diferido a cuotas, aún sin facturar
                  </>
                ) : undefined
              }
              icon={CreditCard}
              tone={credit.creditInFavor > 0 ? "income" : "expense"}
            />
            <StatCard
              label="Cupo disponible"
              value={credit.available !== null ? <Amount value={credit.available} /> : "Sin cupo"}
              hint={
                credit.creditLimit !== null ? (
                  <>
                    Cupo: <Amount value={credit.creditLimit} />
                  </>
                ) : undefined
              }
              icon={Wallet}
              tone="neutral"
            />
            <StatCard
              label="Próximo corte"
              value={credit.currentPeriod ? formatDate(credit.currentPeriod.closingDate) : "—"}
              hint={
                credit.currentPeriod
                  ? `Periodo desde el ${formatDate(credit.currentPeriod.periodStart)} · paga antes del ${formatDate(credit.currentPeriod.dueDate)}`
                  : undefined
              }
              icon={CalendarClock}
            />
          </div>

          <div className="mb-6 grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Deuda al cierre de cada mes</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                {card.debtSeries.length ? (
                  <>
                    <CardDebtChart data={card.debtSeries} />
                    <MonthlyTable
                      caption="Deuda de la tarjeta al cierre de cada mes"
                      columns={["Deuda"]}
                      rows={card.debtSeries.map((p) => ({ month: p.month, values: [p.debt] }))}
                    />
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">Aún no hay movimientos para graficar.</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Próximo pago</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <NextPaymentInfo card={card} today={today} />
                <CreditLimitBar credit={credit} />
              </CardContent>
            </Card>
          </div>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Compras a cuotas</CardTitle>
              {!card.archived ? (
                <CardAction>
                  <InstallmentPlanDialog
                    card={card}
                    purchases={purchases}
                    trigger={
                      <Button size="sm" variant="outline">
                        <Layers /> Diferir una compra
                      </Button>
                    }
                  />
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              <InstallmentPlansTable card={card} plans={card.installmentPlans} today={today} />
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Extractos</CardTitle>
            </CardHeader>
            <CardContent>
              <StatementsTable statements={card.statements} accountId={card.account.id} />
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Fechas de corte</CardTitle>
              {!card.archived ? (
                <CardAction>
                  <CardCycleDialog
                    card={{ id: card.id, name: card.name, cycle: credit.cycle }}
                    trigger={
                      <Button size="sm" variant="outline">
                        <CalendarClock /> Cambiar fechas
                      </Button>
                    }
                  />
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              <CycleHistoryTable cardId={card.id} cycles={card.cycles} today={today} />
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="mb-6 grid gap-4 sm:grid-cols-2">
          <StatCard
            label="Gastado este mes con la tarjeta"
            value={<Amount value={card.debit?.spentThisMonth ?? 0} />}
            icon={CreditCard}
            tone="expense"
          />
          <StatCard
            label="Cuenta que debita"
            value={card.account.name}
            hint={card.account.archived ? "Archivada" : undefined}
            icon={Wallet}
            tone="neutral"
          />
        </div>
      )}

      <PeriodTransactions card={card} />
    </>
  );
}

/** Movimientos del periodo abierto (crédito) o los hechos con la tarjeta (débito). */
function PeriodTransactions({ card }: { card: NonNullable<Awaited<ReturnType<typeof getCardDetail>>> }) {
  const period = card.credit?.currentPeriod;
  const rows = period ? card.transactions.filter((t) => t.date >= period.periodStart) : card.transactions;
  const title = period
    ? `Movimientos del periodo (${formatDate(period.periodStart)} – ${formatDate(period.closingDate)})`
    : "Movimientos con la tarjeta";
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {card.credit ? (
          <CardAction>
            <Button asChild variant="ghost" size="sm">
              <Link href={`/movimientos?accounts=${card.account.id}`}>Ver todos</Link>
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        <AccountTransactionsList
          accountId={card.account.id}
          rows={rows}
          transferLabels={card.credit ? { in: "Pago desde", out: "Hacia" } : undefined}
          emptyText={
            card.credit ? "Aún no hay movimientos en este periodo." : "Aún no hay movimientos con esta tarjeta."
          }
        />
      </CardContent>
    </Card>
  );
}
