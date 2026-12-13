import type { IsoDate } from "@/lib/dates";
import { round2 } from "@/lib/money";

/**
 * Posiciones de inversión (ETFs, acciones…) a partir de las operaciones.
 *
 * - Costo promedio ponderado: cada compra suma `cantidad × precio + comisión`
 *   al costo; el costo promedio es costo / cantidad.
 * - Una venta saca unidades AL COSTO PROMEDIO (no lo cambia) y genera
 *   ganancia realizada = cantidad × precio − comisión − cantidad × costo promedio.
 * - Dividendo: `price` es el monto bruto y `fees` la retención; neto = price − fees.
 * - Valoración: último precio ≤ fecha (cotización manual o, si no hay, el
 *   precio de la última operación).
 */

export type TradeKind = "BUY" | "SELL" | "DIVIDEND";

export type TradeLike = {
  id: string;
  instrumentId: string;
  type: TradeKind;
  date: IsoDate;
  quantity: number;
  price: number;
  fees: number;
};

export type Position = {
  instrumentId: string;
  quantity: number;
  /** Costo promedio por unidad (incluye comisiones de compra). */
  avgCost: number;
  /** Costo de las unidades que aún se tienen (cantidad × costo promedio). */
  costBasis: number;
  realizedPnl: number;
  /** Dividendos netos recibidos. */
  dividends: number;
};

export type PricePoint = { date: IsoDate; price: number; source: "MANUAL" | "API" | "TRADE" };

/** Las cantidades se guardan con 8 decimales; por debajo de esto es cero. */
const QTY_EPS = 1e-9;
const TYPE_ORDER: Record<TradeKind, number> = { BUY: 0, DIVIDEND: 1, SELL: 2 };

export function roundQty(q: number): number {
  return Math.round(q * 1e8) / 1e8;
}

/** Orden cronológico; el mismo día, compras antes que ventas. */
export function sortTrades<T extends TradeLike>(trades: T[]): T[] {
  return trades
    .map((t, i) => ({ t, i }))
    .sort((a, b) =>
      a.t.date !== b.t.date
        ? a.t.date < b.t.date
          ? -1
          : 1
        : TYPE_ORDER[a.t.type] - TYPE_ORDER[b.t.type] || a.i - b.i,
    )
    .map(({ t }) => t);
}

/** Efectivo que mueve una operación en la cuenta (con signo). */
export function tradeCashAmount(t: Pick<TradeLike, "type" | "quantity" | "price" | "fees">): number {
  if (t.type === "BUY") return -round2(t.quantity * t.price + t.fees);
  if (t.type === "SELL") return round2(t.quantity * t.price - t.fees);
  return round2(t.price - t.fees);
}

function emptyPosition(instrumentId: string): Position {
  return { instrumentId, quantity: 0, avgCost: 0, costBasis: 0, realizedPnl: 0, dividends: 0 };
}

/** Posición por instrumento con las operaciones hasta `asOf` (incluido). */
export function computePositions(trades: TradeLike[], asOf?: IsoDate): Map<string, Position> {
  const positions = new Map<string, Position>();
  for (const t of sortTrades(trades)) {
    if (asOf && t.date > asOf) continue;
    const p = positions.get(t.instrumentId) ?? emptyPosition(t.instrumentId);
    positions.set(t.instrumentId, p);

    if (t.type === "BUY") {
      p.costBasis += t.quantity * t.price + t.fees;
      p.quantity = roundQty(p.quantity + t.quantity);
      p.avgCost = p.quantity > QTY_EPS ? p.costBasis / p.quantity : 0;
    } else if (t.type === "SELL") {
      // Nunca se vende más de lo que hay (la validación lo impide; aquí se acota por seguridad).
      const sold = Math.min(t.quantity, p.quantity);
      const costOut = sold * p.avgCost;
      p.realizedPnl += sold * t.price - t.fees - costOut;
      p.costBasis -= costOut;
      p.quantity = roundQty(p.quantity - sold);
      if (p.quantity <= QTY_EPS) {
        p.quantity = 0;
        p.costBasis = 0;
        p.avgCost = 0;
      }
    } else {
      p.dividends += t.price - t.fees;
    }
  }
  for (const p of positions.values()) {
    p.costBasis = round2(p.costBasis);
    p.realizedPnl = round2(p.realizedPnl);
    p.dividends = round2(p.dividends);
  }
  return positions;
}

/** Unidades de un instrumento que se tienen al cierre de `date`. */
export function heldQuantity(trades: TradeLike[], instrumentId: string, date: IsoDate): number {
  return computePositions(
    trades.filter((t) => t.instrumentId === instrumentId),
    date,
  ).get(instrumentId)?.quantity ?? 0;
}

/**
 * Primera venta que deja la cantidad en negativo (vender lo que no se tiene).
 * Se usa al crear, editar o borrar operaciones: borrar una compra antigua
 * puede invalidar una venta posterior.
 */
export function findOversell(
  trades: TradeLike[],
): { tradeId: string; instrumentId: string; date: IsoDate; held: number; requested: number } | null {
  const held = new Map<string, number>();
  for (const t of sortTrades(trades)) {
    const current = held.get(t.instrumentId) ?? 0;
    if (t.type === "BUY") held.set(t.instrumentId, roundQty(current + t.quantity));
    if (t.type === "SELL") {
      if (t.quantity > current + QTY_EPS) {
        return { tradeId: t.id, instrumentId: t.instrumentId, date: t.date, held: current, requested: t.quantity };
      }
      held.set(t.instrumentId, roundQty(current - t.quantity));
    }
  }
  return null;
}

/**
 * Historial de precios por instrumento: cotizaciones + precio de cada compra
 * o venta (así una posición recién comprada se valora a su precio de compra
 * hasta que registres una cotización).
 */
export function buildPriceHistory(
  quotes: { instrumentId: string; date: IsoDate; price: number; source: "MANUAL" | "API" }[],
  trades: TradeLike[],
): Map<string, PricePoint[]> {
  const history = new Map<string, PricePoint[]>();
  const push = (id: string, point: PricePoint) => {
    const list = history.get(id) ?? [];
    list.push(point);
    history.set(id, list);
  };
  for (const q of quotes) push(q.instrumentId, { date: q.date, price: q.price, source: q.source });
  for (const t of trades) {
    if (t.type !== "DIVIDEND" && t.price > 0) push(t.instrumentId, { date: t.date, price: t.price, source: "TRADE" });
  }
  return history;
}

/** Último precio ≤ `asOf`. Si coinciden fechas, la cotización gana a la operación. */
export function latestPrice(points: PricePoint[] | undefined, asOf: IsoDate): PricePoint | null {
  let best: PricePoint | null = null;
  for (const p of points ?? []) {
    if (p.date > asOf) continue;
    if (!best || p.date > best.date || (p.date === best.date && best.source === "TRADE" && p.source !== "TRADE")) {
      best = p;
    }
  }
  return best;
}

export type Valuation = {
  marketValue: number;
  unrealizedPnl: number;
  /** null si no hay costo (posición en cero). */
  unrealizedPct: number | null;
};

/** Valor de mercado y ganancia/pérdida no realizada. Sin precio se valora al costo. */
export function valuePosition(position: Pick<Position, "quantity" | "costBasis">, price: number | null): Valuation {
  const marketValue = price === null ? position.costBasis : round2(position.quantity * price);
  const unrealizedPnl = round2(marketValue - position.costBasis);
  return {
    marketValue,
    unrealizedPnl,
    unrealizedPct: position.costBasis > 0 ? (unrealizedPnl / position.costBasis) * 100 : null,
  };
}

/** Valor de mercado total de las posiciones (una cuenta) a una fecha. */
export function marketValueAt(trades: TradeLike[], prices: Map<string, PricePoint[]>, asOf: IsoDate): number {
  let total = 0;
  for (const p of computePositions(trades, asOf).values()) {
    if (p.quantity <= 0) continue;
    total += valuePosition(p, latestPrice(prices.get(p.instrumentId), asOf)?.price ?? null).marketValue;
  }
  return round2(total);
}
