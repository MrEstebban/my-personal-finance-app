import type { Metadata } from "next";
import Link from "next/link";
import { PiggyBank, Scale, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Amount } from "@/components/amount";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { DonutChart } from "@/components/charts/donut-chart";
import { MonthlyTable } from "@/components/charts/monthly-table";
import { topWithOther } from "@/components/charts/palette";
import { addMonths, isMonthKey, monthKey, todayIso } from "@/lib/dates";
import { formatMoney, formatMoneyCompact, formatPct } from "@/lib/money";
import { requireUser } from "@/modules/auth/session";
import { getCardsOverview } from "@/modules/cards/queries";
import { getLoansOverview } from "@/modules/loans/queries";
import { listUpcomingMaturities } from "@/modules/cdts/queries";
import { getPocketsOverview } from "@/modules/pockets/queries";
import { listRecentTransactions } from "@/modules/transactions/queries";
import {
  getExpensesByCategory,
  getMonthlyCashflow,
  getNetWorth,
  getNetWorthHistory,
} from "@/modules/dashboard/queries";
import { CashflowChart, NetWorthChart } from "@/modules/dashboard/components/dashboard-charts";
import {
  CardsWidget,
  LoansWidget,
  MissingRateNote,
  MonthPicker,
  monthTitle,
  PocketGoalsList,
  RecentTransactionsList,
  UpcomingMaturitiesList,
  versus,
  versusPoints,
} from "@/modules/dashboard/components/summary-widgets";

export const metadata: Metadata = { title: "Resumen" };

export default async function SummaryPage({ searchParams }: PageProps<"/resumen">) {
  const user = await requireUser();
  const { mes } = await searchParams;
  const current = monthKey(todayIso());
  const month = typeof mes === "string" && isMonthKey(mes) && mes <= current ? mes : current;
  const previousMonth = addMonths(month, -1);

  const [cashflow, categories, netWorth, history, maturities, pockets, recent, cardsOverview, loansOverview] =
    await Promise.all([
      getMonthlyCashflow(user.id, { end: month, count: 12 }),
      getExpensesByCategory(user.id, month),
      getNetWorth(user.id),
      getNetWorthHistory(user.id, { end: month, count: 12 }),
      listUpcomingMaturities(user.id, 60),
      getPocketsOverview(user.id),
      listRecentTransactions(user.id, 8),
      getCardsOverview(user.id),
      getLoansOverview(user.id),
    ]);
  const hasCreditCards = cardsOverview.cards.length > 0;
  const hasLoans = loansOverview.receivable.count + loansOverview.payable.count > 0;
  // Tres widgets fijos más tarjetas y préstamos si los hay.
  const widgetCount = 3 + (hasCreditCards ? 1 : 0) + (hasLoans ? 1 : 0);
  const widgetGrid =
    widgetCount === 3
      ? "grid gap-6 lg:grid-cols-3"
      : widgetCount === 4
        ? "grid gap-6 md:grid-cols-2 xl:grid-cols-4"
        : "grid gap-6 md:grid-cols-2 xl:grid-cols-3";
  // Qué deudas hay (tarjetas, préstamos o las dos) para nombrarlas bien.
  const debtKinds = [
    netWorth.byType.some((t) => t.type === "CREDIT_CARD" && t.value < 0) ? "tarjetas de crédito" : null,
    netWorth.byType.some((t) => t.type === "LOAN_PAYABLE" && t.value < 0) ? "préstamos" : null,
  ]
    .filter(Boolean)
    .join(" y ");
  // Con deudas, la distribución reparte los activos (la deuda va aparte y resta del patrimonio).
  const distributionCenter =
    netWorth.liabilities > 0
      ? { label: "Activos", value: formatMoneyCompact(netWorth.assets) }
      : { label: "Total", value: formatMoneyCompact(netWorth.total) };
  const thisMonth = cashflow.months.at(-1)!;
  const lastMonth = cashflow.months.at(-2)!;
  const missingRate = cashflow.missingRate || categories.missingRate || netWorth.missingRate || history.missingRate;
  const hasCashflow = cashflow.months.some((m) => m.income || m.expense);
  const categorySlices = topWithOther(categories.items.map((c) => ({ name: c.name, value: c.total })));
  const byTypeSlices = topWithOther(
    netWorth.byType.filter((t) => t.value > 0).map((t) => ({ name: t.name, value: t.value })),
  );
  const byInstitutionSlices = topWithOther(
    netWorth.byInstitution.filter((i) => i.value > 0).map((i) => ({ name: i.name, value: i.value })),
  );

  return (
    <>
      <PageHeader
        title={`Hola, ${user.displayName}`}
        description={`Así van tus finanzas en ${monthTitle(month).toLowerCase()}.`}
        actions={<MonthPicker month={month} current={current} />}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Ingresos del mes"
          value={<Amount value={thisMonth.income} />}
          icon={TrendingUp}
          tone="income"
          hint={versus(thisMonth.income, lastMonth.income, previousMonth)}
        />
        <StatCard
          label="Gastos del mes"
          value={<Amount value={thisMonth.expense} />}
          icon={TrendingDown}
          tone="expense"
          hint={versus(thisMonth.expense, lastMonth.expense, previousMonth)}
        />
        <StatCard
          label="Ahorro neto"
          value={<Amount value={thisMonth.net} signed />}
          icon={Scale}
          tone={thisMonth.net < 0 ? "expense" : "income"}
          hint="Ingresos − gastos"
        />
        <StatCard
          label="Tasa de ahorro"
          value={thisMonth.savingsRate === null ? "—" : formatPct(thisMonth.savingsRate, 1)}
          icon={PiggyBank}
          tone="neutral"
          hint={versusPoints(thisMonth.savingsRate, lastMonth.savingsRate, previousMonth)}
        />
        <StatCard
          label="Patrimonio hoy"
          value={<Amount value={netWorth.total} />}
          icon={Wallet}
          hint={
            netWorth.liabilities > 0
              ? `Activos ${formatMoneyCompact(netWorth.assets)} − deudas ${formatMoneyCompact(netWorth.liabilities)}`
              : netWorth.cdtAccruedInterest > 0
                ? `Sin contar ${formatMoneyCompact(netWorth.cdtAccruedInterest)} causados en CDTs`
                : "Cuentas, cajitas, CDTs, fondos, inversiones y préstamos"
          }
        />
      </div>

      {missingRate ? <MissingRateNote /> : null}

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Ingresos vs gastos</CardTitle>
            <CardDescription>Últimos 12 meses (sin rendimientos, impuestos ni traslados).</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {hasCashflow ? (
              <>
                <CashflowChart data={cashflow.months} />
                <MonthlyTable
                  caption="Ingresos y gastos por mes"
                  columns={["Ingresos", "Gastos", "Neto"]}
                  rows={cashflow.months.map((m) => ({
                    month: m.month,
                    values: [m.income, m.expense, m.net],
                  }))}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Registra ingresos y gastos para ver cómo van mes a mes.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Gastos por categoría</CardTitle>
            <CardDescription>{monthTitle(month)}</CardDescription>
          </CardHeader>
          <CardContent>
            {categorySlices.length ? (
              <DonutChart
                data={categorySlices}
                centerLabel="Total"
                centerValue={formatMoneyCompact(categories.total)}
              />
            ) : (
              <p className="text-sm text-muted-foreground">No hay gastos registrados este mes.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Evolución del patrimonio</CardTitle>
            <CardDescription>
              {month === current
                ? "Al cierre de cada mes. El último punto es el de hoy (con lo estimado en cajitas)."
                : `Al cierre de cada mes, hasta ${monthTitle(month).toLowerCase()}.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {history.points.some((p) => p.total !== 0) ? (
              <>
                <NetWorthChart data={history.points} />
                <MonthlyTable
                  caption="Patrimonio al cierre de cada mes"
                  columns={["Patrimonio"]}
                  rows={history.points.map((p) => ({
                    month: p.month,
                    values: [p.total],
                  }))}
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Crea tus cuentas para ver cómo crece tu patrimonio.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Distribución del patrimonio</CardTitle>
            <CardDescription>Hoy, en pesos.</CardDescription>
          </CardHeader>
          <CardContent>
            {byTypeSlices.length ? (
              <Tabs defaultValue="type" className="gap-4">
                <TabsList>
                  <TabsTrigger value="type">Por tipo</TabsTrigger>
                  <TabsTrigger value="institution">Por entidad</TabsTrigger>
                </TabsList>
                <TabsContent value="type">
                  <DonutChart
                    data={byTypeSlices}
                    centerLabel={distributionCenter.label}
                    centerValue={distributionCenter.value}
                  />
                </TabsContent>
                <TabsContent value="institution">
                  <DonutChart
                    data={byInstitutionSlices}
                    centerLabel={distributionCenter.label}
                    centerValue={distributionCenter.value}
                  />
                </TabsContent>
                {netWorth.liabilities > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Deudas{debtKinds ? ` de ${debtKinds}` : ""}: <Amount value={-netWorth.liabilities} signed /> ·
                    Patrimonio: <Amount value={netWorth.total} className="font-medium text-foreground" />
                  </p>
                ) : null}
              </Tabs>
            ) : (
              <p className="text-sm text-muted-foreground">Aún no hay saldos para repartir.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className={widgetGrid}>
        {hasCreditCards ? (
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="space-y-1.5">
                <CardTitle>Tarjetas</CardTitle>
                <CardDescription>Deuda y próximo pago de tus tarjetas de crédito.</CardDescription>
              </div>
              <Button asChild size="sm" variant="ghost">
                <Link href="/tarjetas">Ver tarjetas</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <CardsWidget overview={cardsOverview} />
            </CardContent>
          </Card>
        ) : null}
        {hasLoans ? (
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="space-y-1.5">
                <CardTitle>Préstamos</CardTitle>
                <CardDescription>Lo que te deben y lo que debes a otras personas.</CardDescription>
              </div>
              <Button asChild size="sm" variant="ghost">
                <Link href="/prestamos">Ver préstamos</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <LoansWidget overview={loansOverview} />
            </CardContent>
          </Card>
        ) : null}
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="space-y-1.5">
              <CardTitle>Próximos vencimientos</CardTitle>
              <CardDescription>CDTs que vencen en 60 días o ya vencieron.</CardDescription>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link href="/cdts">Ver CDTs</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <UpcomingMaturitiesList items={maturities} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="space-y-1.5">
              <CardTitle>Metas de ahorro</CardTitle>
              <CardDescription>Avance de las cajitas con meta.</CardDescription>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link href="/cajitas">Ver cajitas</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <PocketGoalsList pockets={pockets.pockets} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="space-y-1.5">
              <CardTitle>Últimos movimientos</CardTitle>
              <CardDescription>
                {recent.length ? `Los ${recent.length} más recientes.` : "Registra uno con el botón Registrar."}
              </CardDescription>
            </div>
            <Button asChild size="sm" variant="ghost">
              <Link href="/movimientos">Ver todos</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <RecentTransactionsList rows={recent} />
          </CardContent>
        </Card>
      </div>

      <p className="mt-6 text-xs text-muted-foreground">
        Montos en pesos; lo que está en dólares se convierte con la TRM (
        {netWorth.usdRate ? formatMoney(netWorth.usdRate.rate) : "sin registrar"}
        ).
      </p>
    </>
  );
}
