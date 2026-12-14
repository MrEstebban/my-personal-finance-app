import type { Metadata } from "next";
import {
  CircleDollarSign,
  HandCoins,
  Landmark,
  Plus,
  TrendingUp,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { EmptyState } from "@/components/empty-state";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { DonutChart } from "@/components/charts/donut-chart";
import { topWithOther } from "@/components/charts/palette";
import { formatDate } from "@/lib/dates";
import { formatMoney, formatMoneyCompact } from "@/lib/money";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listInstitutions } from "@/modules/institutions/service";
import { ExchangeRateDialog } from "@/modules/fx/components/exchange-rate-dialog";
import {
  getPortfolio,
  listInstruments,
  type Portfolio,
} from "@/modules/investments/queries";
import { BrokerageAccountDialog } from "@/modules/investments/components/brokerage-account-dialog";
import {
  EtfExplainerCard,
  InstrumentsCard,
  RecentTradesCard,
} from "@/modules/investments/components/investment-lists";
import { PortfolioAccountCard } from "@/modules/investments/components/portfolio-account-card";
import {
  TradeDialog,
  type BrokerChoice,
} from "@/modules/investments/components/trade-dialog";

export const metadata: Metadata = { title: "Inversiones" };

/** Distribución del portafolio en COP: cada instrumento (sumado entre cuentas) + el efectivo. */
function distribution(portfolio: Portfolio) {
  const rate = portfolio.usdRate?.rate ?? null;
  const byTicker = new Map<string, number>();
  let cash = 0;
  for (const a of portfolio.accounts) {
    const toCop = a.currency === "COP" ? 1 : rate;
    if (toCop === null) continue;
    for (const p of a.open)
      byTicker.set(
        p.ticker,
        (byTicker.get(p.ticker) ?? 0) + p.marketValue * toCop,
      );
    cash += Math.max(0, a.cash) * toCop;
  }
  const items = [...byTicker.entries()].map(([name, value]) => ({
    name,
    value,
  }));
  if (cash > 0) items.push({ name: "Efectivo", value: cash });
  return topWithOther(items.filter((i) => i.value > 0));
}

export default async function InvestmentsPage() {
  const user = await requireUser();
  const [portfolio, instruments, institutions, moneyAccounts] =
    await Promise.all([
      getPortfolio(user.id),
      listInstruments(user.id),
      listInstitutions(user.id),
      listAccountOptions(user.id),
    ]);
  const institutionChoices = institutions.map((i) => ({
    id: i.id,
    name: i.name,
    color: i.color,
  }));
  const brokers: BrokerChoice[] = portfolio.accounts
    .filter((a) => !a.archived)
    .map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency,
      cash: a.cash,
      holdings: Object.fromEntries(
        a.open.map((p) => [p.instrumentId, p.quantity]),
      ),
    }));
  const t = portfolio.totalsCop;
  const slices = distribution(portfolio);
  const usd = portfolio.usdRate;

  const newAccountButton = (
    <BrokerageAccountDialog
      institutions={institutionChoices}
      trigger={
        <Button variant={portfolio.accounts.length ? "outline" : "default"}>
          <Landmark /> Nueva cuenta de inversión
        </Button>
      }
    />
  );

  return (
    <>
      <PageHeader
        title="Inversiones"
        description="ETFs, acciones y bonos en tus cuentas de inversión. Los precios y la TRM los registras tú."
        actions={
          <div className="flex flex-wrap gap-2">
            {newAccountButton}
            {brokers.length ? (
              <TradeDialog
                accounts={brokers}
                instruments={instruments}
                trigger={
                  <Button>
                    <Plus /> Registrar operación
                  </Button>
                }
              />
            ) : null}
          </div>
        }
      />

      {portfolio.accounts.length === 0 ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <EmptyState
              icon={TrendingUp}
              title="Aún no tienes cuentas de inversión"
              description="Crea tu cuenta del broker (por ejemplo, en dólares), deposítale dinero desde una cuenta en pesos, crea el instrumento (p. ej. VOO) y registra tu primera compra."
              action={newAccountButton}
            />
          </Card>
          <EtfExplainerCard />
        </div>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Valor total"
              value={<Amount value={t.value} />}
              icon={Wallet}
              hint={
                <>
                  Posiciones {formatMoneyCompact(t.positions)} · efectivo{" "}
                  {formatMoneyCompact(t.cash)}
                </>
              }
            />
            <StatCard
              label="Ganancia no realizada"
              value={<Amount value={t.unrealizedPnl} signed />}
              icon={TrendingUp}
              tone={t.unrealizedPnl < 0 ? "expense" : "income"}
              hint="Si vendieras hoy (antes de impuestos)"
            />
            <StatCard
              label="Ganancia realizada"
              value={<Amount value={t.realizedPnl} signed />}
              icon={CircleDollarSign}
              tone={t.realizedPnl < 0 ? "expense" : "neutral"}
              hint="De lo que ya vendiste"
            />
            <StatCard
              label="Dividendos recibidos"
              value={<Amount value={t.dividends} />}
              icon={HandCoins}
              tone="neutral"
              hint="Netos de retención"
            />
          </div>

          {portfolio.missingRate ? (
            <div
              role="status"
              className="bg-accent text-accent-foreground mb-6 flex flex-col gap-3 rounded-xl border p-4 text-sm sm:flex-row sm:items-center"
            >
              <TriangleAlert className="size-5 shrink-0" aria-hidden />
              <p className="flex-1">
                Tienes cuentas en dólares y no hay TRM registrada: los totales
                en pesos no las incluyen.
              </p>
              <ExchangeRateDialog
                currentRate={null}
                trigger={
                  <Button size="sm" variant="outline">
                    Registrar TRM
                  </Button>
                }
              />
            </div>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="grid content-start gap-6 lg:col-span-2">
              {portfolio.accounts.map((account) => (
                <PortfolioAccountCard
                  key={account.id}
                  account={account}
                  brokers={brokers}
                  instruments={instruments}
                  moneyAccounts={moneyAccounts}
                  institutions={institutionChoices}
                />
              ))}
              <RecentTradesCard
                trades={portfolio.recentTrades}
                brokers={brokers}
                instruments={instruments}
              />
            </div>

            <div className="grid content-start gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>TRM (dólar)</CardTitle>
                  <CardDescription>
                    Con ella se pasan a pesos las cuentas en USD.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold tracking-tight">
                      {usd ? formatMoney(usd.rate) : "Sin registrar"}
                    </p>
                    {usd ? (
                      <p className="text-muted-foreground text-xs">
                        Vigente desde el {formatDate(usd.date)}
                      </p>
                    ) : null}
                  </div>
                  <ExchangeRateDialog
                    currentRate={usd?.rate ?? null}
                    trigger={
                      <Button size="sm" variant="outline">
                        Actualizar
                      </Button>
                    }
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Distribución</CardTitle>
                  <CardDescription>
                    En pesos, por instrumento y efectivo.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {slices.length ? (
                    <DonutChart
                      data={slices}
                      centerLabel="Total"
                      centerValue={formatMoneyCompact(t.value)}
                    />
                  ) : (
                    <p className="text-muted-foreground text-sm">
                      Cuando tengas posiciones o efectivo, aquí verás cómo se
                      reparte.
                    </p>
                  )}
                </CardContent>
              </Card>

              <InstrumentsCard instruments={instruments} />
              <EtfExplainerCard />
            </div>
          </div>
        </>
      )}
    </>
  );
}
