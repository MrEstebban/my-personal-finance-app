import type { Metadata } from "next";
import { CalendarClock, CreditCard, Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate, todayIso } from "@/lib/dates";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listInstitutions } from "@/modules/institutions/service";
import { listCards } from "@/modules/cards/queries";
import { CardFormDialog } from "@/modules/cards/components/card-form-dialog";
import { CreditCardTile, CardRow } from "@/modules/cards/components/card-tiles";
import { paymentPreview } from "@/modules/cards/components/card-view";

export const metadata: Metadata = { title: "Tarjetas" };

export default async function CardsPage() {
  const user = await requireUser();
  const [cards, institutions, accounts] = await Promise.all([
    listCards(user.id, { includeArchived: true }),
    listInstitutions(user.id),
    listAccountOptions(user.id),
  ]);
  const today = todayIso();
  const institutionChoices = institutions.map((i) => ({ id: i.id, name: i.name, color: i.color }));
  const active = cards.filter((c) => !c.archived);
  const credit = active.filter((c) => c.kind === "CREDIT");
  const debit = active.filter((c) => c.kind === "DEBIT");
  const archived = cards.filter((c) => c.archived);

  const totalDebt = credit.reduce((s, c) => s + c.credit!.debt, 0);
  const withLimit = credit.filter((c) => c.credit!.available !== null);
  const totalAvailable = withLimit.reduce((s, c) => s + c.credit!.available!, 0);
  // Próximo pago: el extracto con algo pendiente y la fecha límite más cercana.
  const nextPayment = credit
    .map((c) => ({ card: c, statement: paymentPreview(c.credit!, today).statement }))
    .filter((p) => p.statement && p.statement.state.remaining > 0 && p.statement.state.status !== "MINIMUM_COVERED")
    .sort((a, b) => a.statement!.dueDate.localeCompare(b.statement!.dueDate))[0];

  const newButton = (
    <CardFormDialog
      institutions={institutionChoices}
      accounts={accounts}
      trigger={
        <Button>
          <Plus /> Nueva tarjeta
        </Button>
      }
    />
  );

  return (
    <>
      <PageHeader
        title="Tarjetas"
        description={
          credit.length ? (
            <>
              Debes <Amount value={totalDebt} className="font-semibold" /> en tarjetas de crédito
            </>
          ) : (
            "Tus tarjetas de crédito y débito"
          )
        }
        actions={newButton}
      />

      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon={CreditCard}
            title="Aún no tienes tarjetas"
            description="Registra tus tarjetas de crédito para ver cuánto debes, el cupo disponible, la fecha de corte y la fecha límite, y pagarlas con el mínimo, el total o un abono. Las de débito te dicen cuánto gastaste con cada una."
            action={newButton}
          />
        </Card>
      ) : (
        <>
          {credit.length ? (
            <>
              <div className="mb-6 grid gap-4 sm:grid-cols-3">
                <StatCard label="Deuda total" value={<Amount value={totalDebt} />} icon={CreditCard} tone="expense" />
                <StatCard
                  label="Cupo disponible"
                  value={withLimit.length ? <Amount value={totalAvailable} /> : "—"}
                  hint={withLimit.length < credit.length ? "Solo tarjetas con cupo registrado" : undefined}
                  icon={Wallet}
                  tone="neutral"
                />
                <StatCard
                  label="Próximo pago"
                  value={
                    nextPayment ? (
                      <Amount
                        value={nextPayment.statement!.state.minimumRemaining ?? nextPayment.statement!.state.remaining}
                      />
                    ) : (
                      "Al día"
                    )
                  }
                  hint={
                    nextPayment
                      ? `${nextPayment.card.name} · ${
                          nextPayment.statement!.state.minimumRemaining !== null ? "mínimo" : "total"
                        } antes del ${formatDate(nextPayment.statement!.dueDate)}`
                      : "Sin pagos pendientes"
                  }
                  icon={CalendarClock}
                />
              </div>
              <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {credit.map((card) => (
                  <CreditCardTile
                    key={card.id}
                    card={card}
                    accounts={accounts}
                    institutions={institutionChoices}
                    today={today}
                  />
                ))}
              </div>
            </>
          ) : null}

          {debit.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Tarjetas de débito</CardTitle>
              </CardHeader>
              <CardContent className="divide-y">
                {debit.map((card) => (
                  <CardRow key={card.id} card={card} accounts={accounts} institutions={institutionChoices} />
                ))}
              </CardContent>
            </Card>
          ) : null}
        </>
      )}

      {archived.length ? (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">Archivadas</h2>
          <Card>
            <CardContent className="divide-y">
              {archived.map((card) => (
                <CardRow key={card.id} card={card} accounts={accounts} institutions={institutionChoices} />
              ))}
            </CardContent>
          </Card>
        </section>
      ) : null}
    </>
  );
}
