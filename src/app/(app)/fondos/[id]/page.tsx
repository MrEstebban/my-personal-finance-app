import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  BadgePercent,
  FileText,
  HandCoins,
  Pencil,
  Percent,
  PiggyBank,
  Receipt,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { getFundDetail, suggestSnapshotDate } from "@/modules/funds/queries";
import { AccountTransactionsList } from "@/modules/transactions/components/account-transactions-list";
import { FundManageActions, FundSyncAlert } from "@/modules/funds/components/fund-admin";
import { FundBalanceChart, FundRateChart } from "@/modules/funds/components/fund-charts";
import { MonthlyTable } from "@/components/charts/monthly-table";
import { FundFormDialog } from "@/modules/funds/components/fund-form-dialog";
import { RiskBadge } from "@/modules/funds/components/risk-badge";
import { SnapshotDialog } from "@/modules/funds/components/snapshot-dialog";
import { SnapshotTable } from "@/modules/funds/components/snapshot-table";

export const metadata: Metadata = { title: "Detalle del fondo" };

export default async function FundDetailPage({ params }: PageProps<"/fondos/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const [fund, institutions, accounts] = await Promise.all([
    getFundDetail(user.id, id),
    listInstitutions(user.id),
    listAccountOptions(user.id),
  ]);
  if (!fund) notFound();

  const { account, latest } = fund;
  const fee = feeCostEstimate(account.balance, fund.annualFeePct);
  const fundRef = { id: account.id, name: account.name, balance: account.balance };
  const target = { id: account.id, name: account.name, currency: account.currency };
  const snapshotButton = (
    <SnapshotDialog
      fund={fundRef}
      defaultDate={suggestSnapshotDate(latest?.date ?? null)}
      trigger={
        <Button>
          <FileText /> Registrar extracto
        </Button>
      }
    />
  );

  return (
    <>
      <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2">
        <Link href="/fondos">
          <ArrowLeft /> Fondos
        </Link>
      </Button>
      <PageHeader
        title={account.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {account.institution?.name ?? "Sin entidad"}
            {fund.fundName ? ` · ${fund.fundName}` : ""}
            {account.archived ? " · Archivado" : ""}
            <RiskBadge profile={fund.riskProfile} />
          </span>
        }
        actions={
          <>
            {snapshotButton}
            <MoveMoneyDialog
              target={target}
              direction="in"
              accounts={accounts}
              title={`Aportar a ${account.name}`}
              trigger={
                <Button variant="outline">
                  <ArrowDownToLine /> Aportar
                </Button>
              }
            />
            <MoveMoneyDialog
              target={target}
              direction="out"
              accounts={accounts}
              title={`Retirar de ${account.name}`}
              trigger={
                <Button variant="outline">
                  <ArrowUpFromLine /> Retirar
                </Button>
              }
            />
            <FundFormDialog
              institutions={institutions.map((i) => ({ id: i.id, name: i.name, color: i.color }))}
              initial={{
                id: account.id,
                name: account.name,
                institutionId: account.institution?.id ?? null,
                fundName: fund.fundName,
                riskProfile: fund.riskProfile,
                annualFeePct: fund.annualFeePct,
                notes: account.notes,
              }}
              trigger={
                <Button variant="ghost" size="icon" aria-label="Editar fondo" title="Editar fondo">
                  <Pencil />
                </Button>
              }
            />
            <FundManageActions fund={{ id: account.id, name: account.name, archived: account.archived }} />
          </>
        }
      />

      <FundSyncAlert fundId={account.id} dates={fund.outOfSyncDates} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Saldo"
          value={<Amount value={account.balance} currency={account.currency} />}
          icon={Wallet}
          hint={latest ? `Último extracto: ${formatDate(latest.date)}` : "Sin extractos registrados"}
        />
        <StatCard
          label="Rentabilidad E.A."
          value={fund.rateEa === null ? "—" : formatPct(fund.rateEa)}
          icon={Percent}
          tone="neutral"
          hint={latest?.rateEa === null && fund.rateEa !== null ? "Implícita entre extractos" : "Según el extracto"}
        />
        <StatCard
          label="Rendimientos acumulados"
          value={
            latest?.accumulatedReturns != null ? (
              <Amount value={latest.accumulatedReturns} signed />
            ) : (
              <Amount value={fund.totalYield} signed />
            )
          }
          icon={PiggyBank}
          tone="income"
          hint={latest?.accumulatedReturns != null ? "Según el extracto" : "Registrados en la app"}
        />
        <StatCard
          label="Aportes históricos"
          value={latest?.totalContributions != null ? <Amount value={latest.totalContributions} /> : "—"}
          icon={HandCoins}
          tone="neutral"
          hint="Según el extracto"
        />
        <StatCard
          label="Retiros históricos"
          value={latest?.totalWithdrawals != null ? <Amount value={latest.totalWithdrawals} /> : "—"}
          icon={Receipt}
          tone="neutral"
          hint="Según el extracto"
        />
        <StatCard
          label="Comisión de administración"
          value={fund.annualFeePct === null ? "—" : `${formatPct(fund.annualFeePct)} anual`}
          icon={BadgePercent}
          tone="expense"
          hint={fee ? `≈ ${formatMoney(fee.yearly)} al año (${formatMoney(fee.monthly)}/mes)` : undefined}
        />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Saldo mes a mes</CardTitle>
            <CardDescription>Saldo al cierre de cada mes (el mes actual, a hoy).</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <FundBalanceChart data={fund.balanceSeries} currency={account.currency} />
            <MonthlyTable
              caption="Saldo del fondo al cierre de cada mes"
              columns={["Saldo"]}
              currency={account.currency}
              rows={fund.balanceSeries.map((p) => ({ month: p.label, values: [p.balance] }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Rentabilidad E.A.</CardTitle>
            <CardDescription>La del extracto o, si no la registraste, la implícita entre extractos.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {fund.rateSeries.length ? (
              <>
                <FundRateChart data={fund.rateSeries} />
                <MonthlyTable
                  caption="Rentabilidad E.A. del fondo por mes"
                  columns={["E.A."]}
                  unit="percent"
                  rows={fund.rateSeries.map((p) => ({ month: p.label, values: [p.rateEa] }))}
                />
              </>
            ) : (
              <p className="text-muted-foreground py-16 text-center text-sm">
                Registra extractos para ver la evolución de la rentabilidad.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader>
            <CardTitle>Extractos</CardTitle>
            <CardDescription>
              Al guardar un extracto se registra el rendimiento por la diferencia con el saldo de la app.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {fund.snapshots.length ? (
              <SnapshotTable fund={fundRef} snapshots={fund.snapshots} />
            ) : (
              <EmptyState
                icon={FileText}
                title="Sin extractos"
                description="Cada mes, copia del extracto el saldo total y la rentabilidad E.A."
                action={snapshotButton}
              />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Movimientos</CardTitle>
          </CardHeader>
          <CardContent>
            <AccountTransactionsList
              accountId={account.id}
              rows={fund.transactions}
              transferLabels={{ in: "Aporte desde", out: "Retiro hacia" }}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
