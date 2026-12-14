import { describe, expect, it } from "vitest";
import { accountPositions, type InstrumentInfo } from "./portfolio";
import { buildPriceHistory, type TradeLike } from "./positions";

let seq = 0;
const trade = (p: Partial<TradeLike> & Pick<TradeLike, "type" | "date" | "instrumentId">): TradeLike => ({
  id: `t${++seq}`,
  quantity: 0,
  price: 0,
  fees: 0,
  ...p,
});

const instruments = new Map<string, InstrumentInfo>(
  [
    { id: "voo", ticker: "VOO", name: "Vanguard S&P 500", kind: "ETF" as const, currency: "USD" as const },
    { id: "qqq", ticker: "QQQ", name: "Invesco QQQ", kind: "ETF" as const, currency: "USD" as const },
    { id: "vti", ticker: "VTI", name: "Vanguard Total Market", kind: "ETF" as const, currency: "USD" as const },
  ].map((i) => [i.id, i]),
);

const trades: TradeLike[] = [
  trade({ instrumentId: "voo", type: "BUY", date: "2026-01-10", quantity: 2, price: 500, fees: 1 }),
  trade({ instrumentId: "voo", type: "BUY", date: "2026-02-10", quantity: 1, price: 520 }),
  trade({ instrumentId: "voo", type: "SELL", date: "2026-03-10", quantity: 1, price: 600, fees: 0.5 }),
  trade({ instrumentId: "voo", type: "DIVIDEND", date: "2026-03-20", price: 10, fees: 1.5 }),
  trade({ instrumentId: "qqq", type: "BUY", date: "2026-01-15", quantity: 1, price: 400 }),
  trade({ instrumentId: "qqq", type: "SELL", date: "2026-02-15", quantity: 1, price: 410 }),
  trade({ instrumentId: "vti", type: "BUY", date: "2026-04-01", quantity: 1, price: 250 }),
];
const quotes = [{ instrumentId: "voo", date: "2026-04-30", price: 550, source: "MANUAL" as const }];
const prices = buildPriceHistory(quotes, trades);

describe("posiciones de una cuenta", () => {
  const result = accountPositions(trades, prices, instruments, "2026-05-01");

  it("abiertas de mayor a menor valor, con precio y su origen", () => {
    expect(result.open.map((p) => [p.ticker, p.quantity, p.price, p.priceSource, p.marketValue])).toEqual([
      ["VOO", 2, 550, "MANUAL", 1100],
      // Sin cotización: se valora al precio de la última operación.
      ["VTI", 1, 250, "TRADE", 250],
    ]);
    const voo = result.open[0];
    expect(voo.avgCost).toBe(507);
    expect(voo.costBasis).toBe(1014);
    expect(voo.unrealizedPnl).toBe(86);
    expect(voo.realizedPnl).toBe(92.5);
    expect(voo.dividends).toBe(8.5);
    expect(voo.name).toBe("Vanguard S&P 500");
  });

  it("las cerradas quedan como historia (ganancia realizada), sin precio", () => {
    expect(result.closed.map((p) => [p.ticker, p.quantity, p.realizedPnl, p.price, p.marketValue])).toEqual([
      ["QQQ", 0, 10, null, 0],
    ]);
  });

  it("totales de la cuenta", () => {
    expect(result.totals).toEqual({
      marketValue: 1350,
      costBasis: 1264,
      unrealizedPnl: 86,
      realizedPnl: 102.5,
      dividends: 8.5,
    });
  });

  it("respeta la fecha: antes de la cotización y de comprar VTI", () => {
    const march = accountPositions(trades, prices, instruments, "2026-03-31");
    expect(march.open.map((p) => [p.ticker, p.price, p.priceSource, p.marketValue])).toEqual([
      ["VOO", 600, "TRADE", 1200],
    ]);
  });

  it("ignora instrumentos desconocidos y una cuenta vacía", () => {
    expect(accountPositions([], prices, instruments, "2026-05-01").totals.marketValue).toBe(0);
    const orphan = [trade({ instrumentId: "x", type: "BUY", date: "2026-01-01", quantity: 1, price: 1 })];
    expect(accountPositions(orphan, prices, instruments, "2026-05-01").open).toEqual([]);
  });
});
