import { Pencil, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { formatDate } from "@/lib/dates";
import { formatMoney, formatNumber } from "@/lib/money";
import type { InstrumentSummary, RecentTrade } from "../queries";
import { INSTRUMENT_KIND_LABELS, TRADE_TYPE_LABELS } from "../schemas";
import { DeleteInstrumentButton, InstrumentDialog } from "./instrument-dialog";
import { PriceDialog, type PricedInstrument } from "./price-dialog";
import {
  DeleteTradeButton,
  TradeDialog,
  type BrokerChoice,
} from "./trade-dialog";

/** Últimas operaciones, con editar y eliminar. */
export function RecentTradesCard({
  trades,
  brokers,
  instruments,
}: {
  trades: RecentTrade[];
  brokers: BrokerChoice[];
  instruments: PricedInstrument[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Operaciones recientes</CardTitle>
        <CardDescription>
          Cada una tiene su movimiento de efectivo en Movimientos.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {trades.length ? (
          <ul className="divide-y">
            {trades.map((t) => {
              const label = `${TRADE_TYPE_LABELS[t.type]} ${t.ticker} del ${formatDate(t.date)}`;
              const editable = brokers.some((b) => b.id === t.account.id);
              return (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {TRADE_TYPE_LABELS[t.type]} {t.ticker}
                      <span className="text-muted-foreground font-normal">
                        {" "}
                        · {t.account.name}
                      </span>
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {formatDate(t.date)}
                      {t.type === "DIVIDEND"
                        ? ` · bruto ${formatMoney(t.price, t.account.currency)}`
                        : ` · ${formatNumber(t.quantity, 8)} × ${formatMoney(t.price, t.account.currency)}`}
                      {t.fees
                        ? ` · ${t.type === "DIVIDEND" ? "retención" : "comisión"} ${formatMoney(t.fees, t.account.currency)}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Amount
                      value={t.cashAmount}
                      currency={t.account.currency}
                      signed
                      className="text-sm"
                    />
                    {editable ? (
                      <TradeDialog
                        accounts={brokers}
                        instruments={instruments}
                        initial={{
                          id: t.id,
                          type: t.type,
                          accountId: t.account.id,
                          instrumentId: t.instrumentId,
                          ticker: t.ticker,
                          date: t.date,
                          quantity: t.quantity,
                          price: t.price,
                          fees: t.fees,
                          note: t.note,
                        }}
                        trigger={
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Editar ${label}`}
                            title="Editar"
                          >
                            <Pencil />
                          </Button>
                        }
                      />
                    ) : null}
                    <DeleteTradeButton id={t.id} label={label} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">
            Aún no hay operaciones.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Instrumentos creados, con su último precio (también los que aún no se han comprado). */
export function InstrumentsCard({
  instruments,
}: {
  instruments: InstrumentSummary[];
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="space-y-1.5">
          <CardTitle>Instrumentos y precios</CardTitle>
          <CardDescription>
            Actualiza el precio de vez en cuando para ver el valor real de tus
            posiciones.
          </CardDescription>
        </div>
        <InstrumentDialog
          trigger={
            <Button size="sm" variant="outline">
              Nuevo instrumento
            </Button>
          }
        />
      </CardHeader>
      <CardContent>
        {instruments.length ? (
          <ul className="divide-y">
            {instruments.map((i) => (
              <li
                key={i.id}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {i.ticker}
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      · {i.name} · {INSTRUMENT_KIND_LABELS[i.kind]} ·{" "}
                      {i.currency}
                    </span>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {i.lastQuote
                      ? `${formatMoney(i.lastQuote.price, i.currency)} al ${formatDate(i.lastQuote.date)}`
                      : "Sin precio registrado"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <PriceDialog
                    instruments={instruments}
                    instrumentId={i.id}
                    trigger={
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Actualizar precio de ${i.ticker}`}
                        title="Actualizar precio"
                      >
                        <Tag />
                      </Button>
                    }
                  />
                  <InstrumentDialog
                    initial={{
                      id: i.id,
                      ticker: i.ticker,
                      name: i.name,
                      kind: i.kind,
                      currency: i.currency,
                      exchange: i.exchange,
                      tradeCount: i.tradeCount,
                    }}
                    trigger={
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Editar ${i.ticker}`}
                        title="Editar"
                      >
                        <Pencil />
                      </Button>
                    }
                  />
                  {i.tradeCount === 0 ? (
                    <DeleteInstrumentButton id={i.id} ticker={i.ticker} />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">
            Crea el instrumento que vas a comprar (p. ej. VOO) antes de
            registrar la operación.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** Explicación corta para quien empieza a invertir. */
export function EtfExplainerCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>¿Qué es un ETF?</CardTitle>
      </CardHeader>
      <CardContent className="text-muted-foreground grid gap-2 text-sm">
        <p>
          Un ETF es un fondo que compra muchas acciones a la vez y se negocia en
          bolsa como una sola. Con una unidad de
          <strong className="text-foreground"> VOO</strong>, por ejemplo, tienes
          un pedacito de las 500 empresas más grandes de EE. UU.
        </p>
        <ul className="list-inside list-disc space-y-1">
          <li>Diversifica: no dependes de una sola empresa.</li>
          <li>Costos bajos: la comisión anual suele ser menor a 0,2 %.</li>
          <li>Su precio sube y baja: piensa a largo plazo (5+ años).</li>
          <li>
            Desde Colombia puedes comprarlos en apps como Trii o con brokers
            internacionales.
          </li>
        </ul>
        <p className="text-xs">
          Esto es información general, no una recomendación de inversión.
        </p>
      </CardContent>
    </Card>
  );
}
