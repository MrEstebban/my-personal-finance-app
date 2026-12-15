import type { InstrumentKind } from "@/generated/prisma/enums";
import type { IsoDate } from "@/lib/dates";
import { round2, type CurrencyCode } from "@/lib/money";
import {
  computePositions,
  latestPrice,
  valuePosition,
  type PricePoint,
  type Position,
  type TradeLike,
} from "./positions";

/** Detalle de las posiciones de UNA cuenta de inversión (todo en la moneda de la cuenta). */

export type InstrumentInfo = {
  id: string;
  ticker: string;
  name: string;
  kind: InstrumentKind;
  currency: CurrencyCode;
};

export type PositionDetail = Position &
  Omit<InstrumentInfo, "id"> & {
    /** Precio usado para valorar; null si nunca hubo precio (se valora al costo). */
    price: number | null;
    priceDate: IsoDate | null;
    priceSource: PricePoint["source"] | null;
    marketValue: number;
    unrealizedPnl: number;
    unrealizedPct: number | null;
  };

export type AccountPositions = {
  /** Posiciones con unidades, de mayor a menor valor. */
  open: PositionDetail[];
  /** Ya vendidas por completo, pero con ganancia realizada o dividendos (historia). */
  closed: PositionDetail[];
  totals: { marketValue: number; costBasis: number; unrealizedPnl: number; realizedPnl: number; dividends: number };
};

export function accountPositions(
  trades: TradeLike[],
  prices: Map<string, PricePoint[]>,
  instruments: Map<string, InstrumentInfo>,
  asOf: IsoDate,
): AccountPositions {
  const open: PositionDetail[] = [];
  const closed: PositionDetail[] = [];
  for (const position of computePositions(trades, asOf).values()) {
    const info = instruments.get(position.instrumentId);
    if (!info) continue;
    const point = position.quantity > 0 ? latestPrice(prices.get(position.instrumentId), asOf) : null;
    const valuation = valuePosition(position, point?.price ?? null);
    const detail: PositionDetail = {
      ...position,
      ticker: info.ticker,
      name: info.name,
      kind: info.kind,
      currency: info.currency,
      price: point?.price ?? null,
      priceDate: point?.date ?? null,
      priceSource: point?.source ?? null,
      ...valuation,
    };
    if (position.quantity > 0) open.push(detail);
    else if (position.realizedPnl !== 0 || position.dividends !== 0) closed.push(detail);
  }
  open.sort((a, b) => b.marketValue - a.marketValue);
  closed.sort((a, b) => a.ticker.localeCompare(b.ticker));

  const all = [...open, ...closed];
  const sum = (pick: (p: PositionDetail) => number) => round2(all.reduce((s, p) => s + pick(p), 0));
  return {
    open,
    closed,
    totals: {
      marketValue: sum((p) => p.marketValue),
      costBasis: sum((p) => p.costBasis),
      unrealizedPnl: sum((p) => p.unrealizedPnl),
      realizedPnl: sum((p) => p.realizedPnl),
      dividends: sum((p) => p.dividends),
    },
  };
}
