import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Eye,
  FileText,
  LineChart,
  PiggyBank,
  Plus,
  Sparkles,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { formatDate } from "@/lib/dates";
import { formatMoney, formatPct } from "@/lib/money";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listInstitutions } from "@/modules/institutions/service";
import { MoveMoneyDialog } from "@/modules/transactions/components/move-money-dialog";
import { feeCostEstimate } from "@/modules/funds/domain/fund-math";
import { listFunds, suggestSnapshotDate } from "@/modules/funds/queries";
import { FundFormDialog } from "@/modules/funds/components/fund-form-dialog";
import { RiskBadge } from "@/modules/funds/components/risk-badge";
import { SnapshotDialog } from "@/modules/funds/components/snapshot-dialog";

export const metadata: Metadata = { title: "Fondos" };

export default async function FundsPage() {
  const user = await requireUser();
  const [allFunds, institutions, accounts] = await Promise.all([
    listFunds(user.id, { includeArchived: true }),
    listInstitutions(user.id),
    listAccountOptions(user.id),
  ]);
  const funds = allFunds.filter((f) => !f.archived);
  const archived = allFunds.filter((f) => f.archived);
  const institutionChoices = institutions.map((i) => ({ id: i.id, name: i.name, color: i.color }));
  const totalBalance = funds.reduce((s, f) => s + f.balance, 0);
  const yieldLastMonth = funds.reduce((s, f) => s + f.yieldLast30d, 0);
  const totalYield = funds.reduce((s, f) => s + f.totalYield, 0);

  const newButton = (
    <FundFormDialog
      institutions={institutionChoices}
      accounts={accounts}
      trigger={
        <Button>
          <Plus /> Nuevo fondo
        </Button>
      }
    />
  );

  return (
    <>
      <PageHeader
        title="Fondos de inversión"
        description="Fondos de inversión colectiva (FIC). Registra el extracto cada mes para ver cuánto rinden de verdad."
        actions={newButton}
      />

      {funds.length === 0 ? (
        <Card>
          <EmptyState
            icon={LineChart}
            title="Aún no tienes fondos"
            description="Crea tu fondo con el saldo de hoy o fondéalo desde una cuenta. Luego, cada mes, registra el extracto: la app calcula el rendimiento por ti."
            action={newButton}
          />
        </Card>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard label="Total en fondos" value={<Amount value={totalBalance} />} icon={Wallet} />
            <StatCard
              label="Rendimiento último mes"
              value={<Amount value={yieldLastMonth} signed />}
              icon={Sparkles}
              tone={yieldLastMonth < 0 ? "expense" : "income"}
              hint="Últimos 30 días, según extractos"
            />
            <StatCard
              label="Rendimiento acumulado registrado"
              value={<Amount value={totalYield} signed />}
              icon={PiggyBank}
              tone={totalYield < 0 ? "expense" : "income"}
              hint="Desde que los registras en la app"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {funds.map((fund) => {
              const fee = feeCostEstimate(fund.balance, fund.annualFeePct);
              const target = { id: fund.id, name: fund.name, currency: fund.currency };
              return (
                <Card key={fund.id}>
                  <CardHeader className="gap-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <CardTitle className="truncate">{fund.name}</CardTitle>
                        <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: fund.institution?.color ?? "#a29aa8" }}
                          />
                          {fund.institution?.name ?? "Sin entidad"}
                          {fund.fundName ? ` · ${fund.fundName}` : ""}
                        </p>
                      </div>
                      <RiskBadge profile={fund.riskProfile} />
                    </div>
                    <Amount
                      value={fund.balance}
                      currency={fund.currency}
                      className="text-2xl font-semibold tracking-tight"
                    />
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <div>
                        <dt className="text-xs text-muted-foreground">Último extracto</dt>
                        <dd className="tabular">
                          {fund.lastSnapshot ? formatDate(fund.lastSnapshot.date) : "Sin registrar"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Rentabilidad E.A.</dt>
                        <dd className="tabular">{fund.rateEa === null ? "—" : formatPct(fund.rateEa)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Rendimiento 30 días</dt>
                        <dd>
                          <Amount value={fund.yieldLast30d} signed />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">Comisión anual</dt>
                        <dd className="tabular" title={fee ? `≈ ${formatMoney(fee.yearly)} al año` : undefined}>
                          {fund.annualFeePct === null ? "—" : formatPct(fund.annualFeePct)}
                          {fee ? (
                            <span className="text-xs text-muted-foreground"> · ≈ {formatMoney(fee.monthly)}/mes</span>
                          ) : null}
                        </dd>
                      </div>
                    </dl>
                    {fund.outOfSync ? (
                      <p className="flex items-start gap-2 rounded-lg bg-accent px-3 py-2 text-xs text-accent-foreground">
                        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        <span>
                          El saldo no cuadra con un extracto.{" "}
                          <Link href={`/fondos/${fund.id}`} className="font-medium underline">
                            Abre el detalle para recalcular
                          </Link>
                          .
                        </span>
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <SnapshotDialog
                        fund={{ id: fund.id, name: fund.name, balance: fund.balance }}
                        defaultDate={suggestSnapshotDate(fund.lastSnapshot?.date ?? null)}
                        trigger={
                          <Button size="sm">
                            <FileText /> Registrar extracto
                          </Button>
                        }
                      />
                      <MoveMoneyDialog
                        target={target}
                        direction="in"
                        accounts={accounts}
                        title={`Aportar a ${fund.name}`}
                        trigger={
                          <Button size="sm" variant="outline">
                            <ArrowDownToLine /> Aportar
                          </Button>
                        }
                      />
                      <MoveMoneyDialog
                        target={target}
                        direction="out"
                        accounts={accounts}
                        title={`Retirar de ${fund.name}`}
                        trigger={
                          <Button size="sm" variant="outline">
                            <ArrowUpFromLine /> Retirar
                          </Button>
                        }
                      />
                      <Button size="sm" variant="ghost" asChild>
                        <Link href={`/fondos/${fund.id}`}>
                          <Eye /> Ver detalle
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {archived.length ? (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">Archivados</h2>
          <Card>
            <CardContent className="divide-y">
              {archived.map((fund) => (
                <div
                  key={fund.id}
                  className="flex items-center justify-between gap-3 py-3 opacity-70 first:pt-0 last:pb-0"
                >
                  <Link href={`/fondos/${fund.id}`} className="truncate hover:underline">
                    {fund.name}
                    <span className="text-muted-foreground"> · {fund.institution?.name ?? "Sin entidad"}</span>
                  </Link>
                  <Amount value={fund.balance} currency={fund.currency} />
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      ) : null}
    </>
  );
}
