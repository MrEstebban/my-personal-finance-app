import type { Metadata } from "next";
import { PiggyBank, Plus, Sparkles, TrendingUp, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { formatPct } from "@/lib/money";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listInstitutions } from "@/modules/institutions/service";
import { listPockets } from "@/modules/pockets/queries";
import { PocketActions } from "@/modules/pockets/components/pocket-actions";
import { PocketCard } from "@/modules/pockets/components/pocket-card";
import { PocketFormDialog } from "@/modules/pockets/components/pocket-form-dialog";

export const metadata: Metadata = { title: "Cajitas" };

export default async function PocketsPage() {
  const user = await requireUser();
  const [pockets, institutions, accounts] = await Promise.all([
    listPockets(user.id, { includeArchived: true }),
    listInstitutions(user.id),
    listAccountOptions(user.id),
  ]);
  const active = pockets.filter((p) => !p.archived);
  const archived = pockets.filter((p) => p.archived);
  const institutionChoices = institutions.map((i) => ({ id: i.id, name: i.name, color: i.color }));

  const totalBalance = active.reduce((s, p) => s + p.balance, 0);
  const totalEstimated = active.reduce((s, p) => s + p.estimatedBalance, 0);
  const totalAccrued = active.reduce((s, p) => s + p.accruedYield, 0);
  // Tasa promedio ponderada por saldo (solo cajitas con tasa y saldo positivo).
  const weighted = active.filter((p) => p.rateEa !== null && p.balance > 0);
  const weightBase = weighted.reduce((s, p) => s + p.balance, 0);
  const avgRate = weightBase ? weighted.reduce((s, p) => s + p.balance * (p.rateEa ?? 0), 0) / weightBase : null;

  const newButton = (
    <PocketFormDialog
      institutions={institutionChoices}
      accounts={accounts}
      trigger={
        <Button>
          <Plus /> Nueva cajita
        </Button>
      }
    />
  );

  return (
    <>
      <PageHeader
        title="Cajitas"
        description={
          <>
            Ahorrado: <Amount value={totalBalance} className="font-semibold" /> · Estimado hoy:{" "}
            <Amount value={totalEstimated} className="font-semibold" />
          </>
        }
        actions={newButton}
      />

      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon={PiggyBank}
            title="Aún no tienes cajitas"
            description="Las cajitas (como las de Nu) generan intereses todos los días con una tasa E.A. que puede cambiar cada mes. Regístralas para ver cuánto llevas ganado aunque el banco aún no te lo muestre, y ponles una meta."
            action={newButton}
          />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard label="Ahorrado (registrado)" value={<Amount value={totalBalance} />} icon={Wallet} />
            <StatCard
              label="Estimado hoy"
              value={<Amount value={totalEstimated} />}
              hint={
                <>
                  <Amount value={totalAccrued} signed /> causados sin registrar
                </>
              }
              icon={Sparkles}
              tone="income"
            />
            <StatCard
              label="Tasa promedio ponderada"
              value={avgRate !== null ? `${formatPct(avgRate)} E.A.` : "—"}
              hint="Según el saldo de cada cajita"
              icon={TrendingUp}
              tone="neutral"
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {active.map((pocket) => (
              <PocketCard key={pocket.id} pocket={pocket} accounts={accounts} institutions={institutionChoices} />
            ))}
          </div>
        </>
      )}

      {archived.length ? (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">Archivadas</h2>
          <Card>
            <CardContent className="divide-y">
              {archived.map((pocket) => (
                <div
                  key={pocket.id}
                  className="flex items-center justify-between gap-3 py-3 opacity-70 first:pt-0 last:pb-0"
                >
                  <p className="truncate">
                    {pocket.name}
                    <span className="text-muted-foreground"> · {pocket.institution?.name ?? "Sin entidad"}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <Amount value={pocket.balance} currency={pocket.currency} />
                    <PocketActions pocket={pocket} institutions={institutionChoices} accounts={accounts} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      ) : null}
    </>
  );
}
