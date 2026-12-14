import {
  ArrowDownToLine,
  ArrowUpFromLine,
  LineChart,
  Pencil,
  Plus,
  Tag,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import type { AccountChoice } from "@/components/forms/entity-selects";
import type { InstitutionChoice } from "@/components/forms/institution-select";
import { formatDate } from "@/lib/dates";
import {
  formatMoney,
  formatNumber,
  formatPct,
  type CurrencyCode,
} from "@/lib/money";
import { cn } from "@/lib/utils";
import { MoveMoneyDialog } from "@/modules/transactions/components/move-money-dialog";
import type { PositionDetail } from "../domain/portfolio";
import type { PortfolioAccount } from "../queries";
import { BrokerageAccountActions } from "./brokerage-account-actions";
import { BrokerageAccountDialog } from "./brokerage-account-dialog";
import { PriceDialog, type PricedInstrument } from "./price-dialog";
import { TradeDialog, type BrokerChoice } from "./trade-dialog";

type Shared = {
  brokers: BrokerChoice[];
  instruments: PricedInstrument[];
};

/** Una cuenta de inversión: efectivo, posiciones (tabla en escritorio, lista en celular) y acciones. */
export function PortfolioAccountCard({
  account: a,
  brokers,
  instruments,
  moneyAccounts,
  institutions,
}: Shared & {
  account: PortfolioAccount;
  moneyAccounts: AccountChoice[];
  institutions: InstitutionChoice[];
}) {
  const target = { id: a.id, name: a.name, currency: a.currency };
  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <span className="truncate">{a.name}</span>
              {a.archived ? <Badge variant="secondary">Archivada</Badge> : null}
            </CardTitle>
            <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: a.institution?.color ?? "#a29aa8" }}
              />
              {a.institution?.name ?? "Sin entidad"} · {a.currency}
            </p>
          </div>
          <div className="text-right">
            <Amount
              value={a.totalValue}
              currency={a.currency}
              className="text-xl font-semibold tracking-tight"
            />
            {a.currency !== "COP" ? (
              <p className="text-muted-foreground text-xs">
                {a.totalValueCop !== null ? (
                  <>≈ {formatMoney(a.totalValueCop)}</>
                ) : (
                  "Sin TRM para pasar a pesos"
                )}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!a.archived ? (
            <>
              <TradeDialog
                accounts={brokers}
                instruments={instruments}
                defaults={{ accountId: a.id }}
                trigger={
                  <Button size="sm">
                    <Plus /> Registrar operación
                  </Button>
                }
              />
              <MoveMoneyDialog
                target={target}
                direction="in"
                accounts={moneyAccounts}
                title={`Agregar dinero a ${a.name}`}
                trigger={
                  <Button size="sm" variant="outline">
                    <ArrowDownToLine /> Agregar dinero
                  </Button>
                }
              />
              <MoveMoneyDialog
                target={target}
                direction="out"
                accounts={moneyAccounts}
                title={`Retirar de ${a.name}`}
                trigger={
                  <Button size="sm" variant="outline">
                    <ArrowUpFromLine /> Retirar
                  </Button>
                }
              />
            </>
          ) : null}
          <BrokerageAccountDialog
            institutions={institutions}
            initial={{
              id: a.id,
              name: a.name,
              institutionId: a.institution?.id ?? null,
              currency: a.currency,
              notes: a.notes,
            }}
            trigger={
              <Button
                size="sm"
                variant="ghost"
                className="text-muted-foreground"
              >
                <Pencil /> Editar
              </Button>
            }
          />
          <BrokerageAccountActions
            id={a.id}
            name={a.name}
            archived={a.archived}
            hasPositions={a.open.length > 0}
          />
        </div>
      </CardHeader>

      <CardContent className="grid gap-4">
        <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
          <span className="text-muted-foreground">Efectivo disponible</span>
          <Amount
            value={a.cash}
            currency={a.currency}
            className={cn("font-medium", a.cash < 0 && "text-expense")}
          />
        </div>

        {a.open.length ? (
          <PositionsTable
            account={a}
            brokers={brokers}
            instruments={instruments}
          />
        ) : (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <LineChart className="size-4" aria-hidden /> Sin posiciones
            abiertas. Registra una compra para empezar.
          </p>
        )}

        {a.open.length || a.closed.length ? (
          <dl className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <div className="flex gap-1">
              <dt>Costo:</dt>
              <dd>{formatMoney(a.totals.costBasis, a.currency)}</dd>
            </div>
            <div className="flex gap-1">
              <dt>G/P no realizada:</dt>
              <dd>
                <Amount
                  value={a.totals.unrealizedPnl}
                  currency={a.currency}
                  signed
                />
              </dd>
            </div>
            <div className="flex gap-1">
              <dt>Realizada:</dt>
              <dd>
                <Amount
                  value={a.totals.realizedPnl}
                  currency={a.currency}
                  signed
                />
              </dd>
            </div>
            <div className="flex gap-1">
              <dt>Dividendos:</dt>
              <dd>{formatMoney(a.totals.dividends, a.currency)}</dd>
            </div>
          </dl>
        ) : null}

        {a.closed.length ? (
          <details className="rounded-lg border">
            <summary className="hover:bg-muted cursor-pointer rounded-lg px-3 py-2 text-sm font-medium">
              Posiciones cerradas ({a.closed.length})
            </summary>
            <ul className="divide-y border-t px-3 text-sm">
              {a.closed.map((p) => (
                <li
                  key={p.instrumentId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span>
                    <span className="font-medium">{p.ticker}</span>{" "}
                    <span className="text-muted-foreground text-xs">
                      {p.name}
                    </span>
                  </span>
                  <span className="text-xs">
                    Ganancia realizada{" "}
                    <Amount
                      value={p.realizedPnl}
                      currency={a.currency}
                      signed
                    />
                    {p.dividends ? (
                      <> · dividendos {formatMoney(p.dividends, a.currency)}</>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </CardContent>
    </Card>
  );
}

function PriceCell({
  p,
  currency,
}: {
  p: PositionDetail;
  currency: CurrencyCode;
}) {
  if (p.price === null) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="grid">
      <span className="tabular">{formatMoney(p.price, currency)}</span>
      <span className="text-muted-foreground text-xs">
        {p.priceSource === "TRADE"
          ? "de la última operación"
          : `al ${formatDate(p.priceDate!)}`}
      </span>
    </span>
  );
}

function PnlCell({
  p,
  currency,
}: {
  p: PositionDetail;
  currency: CurrencyCode;
}) {
  return (
    <span className="grid justify-items-end">
      <Amount value={p.unrealizedPnl} currency={currency} signed />
      {p.unrealizedPct !== null ? (
        <span className="text-muted-foreground text-xs">
          {p.unrealizedPct > 0 ? "+" : p.unrealizedPct < 0 ? "−" : ""}
          {formatPct(Math.abs(p.unrealizedPct), 1)}
        </span>
      ) : null}
    </span>
  );
}

function RowActions({
  p,
  account,
  ...shared
}: Shared & { p: PositionDetail; account: PortfolioAccount }) {
  return (
    <span className="flex justify-end gap-1">
      <PriceDialog
        instruments={shared.instruments}
        instrumentId={p.instrumentId}
        trigger={
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Actualizar precio de ${p.ticker}`}
            title="Actualizar precio"
          >
            <Tag />
          </Button>
        }
      />
      {!account.archived ? (
        <TradeDialog
          accounts={shared.brokers}
          instruments={shared.instruments}
          defaults={{
            type: "SELL",
            accountId: account.id,
            instrumentId: p.instrumentId,
          }}
          trigger={
            <Button size="sm" variant="outline">
              Vender
            </Button>
          }
        />
      ) : null}
    </span>
  );
}

function PositionsTable({
  account,
  ...shared
}: Shared & { account: PortfolioAccount }) {
  const c = account.currency;
  return (
    <>
      {/* Escritorio: tabla. */}
      <div className="hidden md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Posiciones abiertas de {account.name}
          </caption>
          <thead className="text-muted-foreground text-xs">
            <tr className="border-b">
              <th scope="col" className="py-2 text-left font-medium">
                Instrumento
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Cantidad
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Costo prom.
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Precio
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Valor
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                G/P no realizada
              </th>
              <th scope="col" className="py-2">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {account.open.map((p) => (
              <tr key={p.instrumentId} className="align-top">
                <td className="py-2 pr-2">
                  <span className="font-medium">{p.ticker}</span>
                  <span className="text-muted-foreground block max-w-48 truncate text-xs">
                    {p.name}
                  </span>
                </td>
                <td className="tabular py-2 text-right">
                  {formatNumber(p.quantity, 8)}
                </td>
                <td className="tabular py-2 text-right">
                  {formatMoney(p.avgCost, c)}
                </td>
                <td className="py-2 text-right">
                  <PriceCell p={p} currency={c} />
                </td>
                <td className="py-2 text-right font-medium">
                  <Amount value={p.marketValue} currency={c} />
                </td>
                <td className="py-2 text-right">
                  <PnlCell p={p} currency={c} />
                </td>
                <td className="py-2 pl-2">
                  <RowActions p={p} account={account} {...shared} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular: lista compacta. */}
      <ul className="divide-y md:hidden">
        {account.open.map((p) => (
          <li
            key={p.instrumentId}
            className="grid gap-1 py-3 first:pt-0 last:pb-0"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="font-medium">{p.ticker}</span>
                <span className="text-muted-foreground block truncate text-xs">
                  {p.name}
                </span>
              </span>
              <Amount
                value={p.marketValue}
                currency={c}
                className="font-medium"
              />
            </div>
            <div className="text-muted-foreground flex items-center justify-between gap-3 text-xs">
              <span>
                {formatNumber(p.quantity, 8)} ×{" "}
                {p.price !== null ? formatMoney(p.price, c) : "—"} · costo prom.{" "}
                {formatMoney(p.avgCost, c)}
              </span>
              <PnlCell p={p} currency={c} />
            </div>
            <RowActions p={p} account={account} {...shared} />
          </li>
        ))}
      </ul>
    </>
  );
}
