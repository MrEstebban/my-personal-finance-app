import { describe, expect, it } from "vitest";
import {
  buildPriceHistory,
  computePositions,
  findOversell,
  heldQuantity,
  latestPrice,
  marketValueAt,
  sortTrades,
  tradeCashAmount,
  valuePosition,
  type TradeLike,
} from "./positions";

let seq = 0;
const trade = (p: Partial<TradeLike> & Pick<TradeLike, "type" | "date">): TradeLike => ({
  id: `t${++seq}`,
  instrumentId: "VOO",
  quantity: 0,
  price: 0,
  fees: 0,
  ...p,
});

describe("tradeCashAmount", () => {
  it("compra = −(cantidad × precio + comisión)", () => {
    expect(tradeCashAmount({ type: "BUY", quantity: 2, price: 100.5, fees: 1 })).toBe(-202);
  });
  it("venta = cantidad × precio − comisión", () => {
    expect(tradeCashAmount({ type: "SELL", quantity: 2, price: 100.5, fees: 1 })).toBe(200);
  });
  it("dividendo = bruto − retención", () => {
    expect(tradeCashAmount({ type: "DIVIDEND", quantity: 0, price: 10, fees: 1.5 })).toBe(8.5);
  });
});

describe("sortTrades", () => {
  it("ordena por fecha y, el mismo día, compras antes que ventas", () => {
    const sell = trade({ type: "SELL", date: "2026-01-02", quantity: 1, price: 10 });
    const buy = trade({ type: "BUY", date: "2026-01-02", quantity: 1, price: 10 });
    const old = trade({ type: "BUY", date: "2026-01-01", quantity: 1, price: 10 });
    expect(sortTrades([sell, buy, old]).map((t) => t.id)).toEqual([old.id, buy.id, sell.id]);
  });
});

describe("computePositions", () => {
  it("costo promedio ponderado con comisiones", () => {
    const p = computePositions([
      trade({ type: "BUY", date: "2026-01-01", quantity: 10, price: 100, fees: 5 }),
      trade({ type: "BUY", date: "2026-02-01", quantity: 10, price: 120, fees: 5 }),
    ]).get("VOO")!;
    expect(p.quantity).toBe(20);
    expect(p.costBasis).toBe(2210);
    expect(p.avgCost).toBeCloseTo(110.5, 10);
    expect(p.realizedPnl).toBe(0);
  });

  it("la venta saca unidades al costo promedio y realiza ganancia", () => {
    const p = computePositions([
      trade({ type: "BUY", date: "2026-01-01", quantity: 10, price: 100 }),
      trade({ type: "BUY", date: "2026-01-15", quantity: 10, price: 200 }),
      trade({ type: "SELL", date: "2026-02-01", quantity: 5, price: 180, fees: 2 }),
    ]).get("VOO")!;
    expect(p.quantity).toBe(15);
    expect(p.avgCost).toBeCloseTo(150, 10); // no cambia con la venta
    expect(p.costBasis).toBe(2250);
    expect(p.realizedPnl).toBe(5 * 180 - 2 - 5 * 150);
  });

  it("vender con pérdida da ganancia realizada negativa", () => {
    const p = computePositions([
      trade({ type: "BUY", date: "2026-01-01", quantity: 4, price: 50 }),
      trade({ type: "SELL", date: "2026-01-10", quantity: 4, price: 40 }),
    ]).get("VOO")!;
    expect(p.realizedPnl).toBe(-40);
    expect(p.quantity).toBe(0);
    expect(p.costBasis).toBe(0);
    expect(p.avgCost).toBe(0);
  });

  it("al cerrar y reabrir, el costo promedio empieza de nuevo", () => {
    const p = computePositions([
      trade({ type: "BUY", date: "2026-01-01", quantity: 1, price: 100 }),
      trade({ type: "SELL", date: "2026-01-02", quantity: 1, price: 110 }),
      trade({ type: "BUY", date: "2026-01-03", quantity: 2, price: 50 }),
    ]).get("VOO")!;
    expect(p.quantity).toBe(2);
    expect(p.avgCost).toBe(50);
    expect(p.realizedPnl).toBe(10);
  });

  it("acciones fraccionadas sin errores de redondeo", () => {
    const p = computePositions([
      trade({ type: "BUY", date: "2026-01-01", quantity: 0.1, price: 300 }),
      trade({ type: "BUY", date: "2026-01-02", quantity: 0.2, price: 300 }),
      trade({ type: "SELL", date: "2026-01-03", quantity: 0.3, price: 310 }),
    ]).get("VOO")!;
    expect(p.quantity).toBe(0);
    expect(p.realizedPnl).toBe(3);
  });

  it("suma dividendos netos sin afectar cantidad ni costo", () => {
    const p = computePositions([
      trade({ type: "BUY", date: "2026-01-01", quantity: 3, price: 100 }),
      trade({ type: "DIVIDEND", date: "2026-03-01", price: 6, fees: 0.9 }),
      trade({ type: "DIVIDEND", date: "2026-06-01", price: 6, fees: 0.9 }),
    ]).get("VOO")!;
    expect(p.dividends).toBe(10.2);
    expect(p.quantity).toBe(3);
    expect(p.costBasis).toBe(300);
  });

  it("separa por instrumento y respeta asOf", () => {
    const positions = computePositions(
      [
        trade({ type: "BUY", date: "2026-01-01", quantity: 1, price: 100 }),
        trade({ type: "BUY", date: "2026-01-01", instrumentId: "QQQ", quantity: 2, price: 50 }),
        trade({ type: "BUY", date: "2026-03-01", quantity: 5, price: 100 }),
      ],
      "2026-02-01",
    );
    expect(positions.get("VOO")!.quantity).toBe(1);
    expect(positions.get("QQQ")!.quantity).toBe(2);
  });
});

describe("heldQuantity y findOversell", () => {
  const trades = [
    trade({ type: "BUY", date: "2026-01-01", quantity: 5, price: 10 }),
    trade({ type: "SELL", date: "2026-02-01", quantity: 3, price: 12 }),
    trade({ type: "BUY", date: "2026-01-01", instrumentId: "QQQ", quantity: 1, price: 10 }),
  ];
  it("cantidad en una fecha", () => {
    expect(heldQuantity(trades, "VOO", "2025-12-31")).toBe(0);
    expect(heldQuantity(trades, "VOO", "2026-01-15")).toBe(5);
    expect(heldQuantity(trades, "VOO", "2026-02-01")).toBe(2);
  });
  it("sin sobreventa", () => {
    expect(findOversell(trades)).toBeNull();
  });
  it("detecta vender más de lo que se tiene", () => {
    const bad = trade({ type: "SELL", date: "2026-03-01", quantity: 2.5, price: 12 });
    expect(findOversell([...trades, bad])).toMatchObject({ tradeId: bad.id, held: 2, requested: 2.5 });
  });
  it("detecta vender antes de comprar", () => {
    const early = trade({ type: "SELL", date: "2025-12-01", quantity: 1, price: 12 });
    expect(findOversell([...trades, early])?.tradeId).toBe(early.id);
  });
  it("borrar la compra invalida la venta posterior", () => {
    expect(findOversell(trades.slice(1))?.tradeId).toBe(trades[1].id);
  });
});

describe("precios", () => {
  const trades = [trade({ type: "BUY", date: "2026-01-10", quantity: 2, price: 100 })];
  const history = buildPriceHistory(
    [
      { instrumentId: "VOO", date: "2026-01-10", price: 101, source: "MANUAL" },
      { instrumentId: "VOO", date: "2026-02-28", price: 120, source: "MANUAL" },
    ],
    trades,
  );

  it("último precio ≤ fecha", () => {
    expect(latestPrice(history.get("VOO"), "2026-02-01")?.price).toBe(101);
    expect(latestPrice(history.get("VOO"), "2026-03-01")?.price).toBe(120);
    expect(latestPrice(history.get("VOO"), "2026-01-01")).toBeNull();
  });
  it("la cotización gana a la operación del mismo día", () => {
    expect(latestPrice(history.get("VOO"), "2026-01-10")).toEqual({ date: "2026-01-10", price: 101, source: "MANUAL" });
  });
  it("sin cotizaciones usa el precio de la operación", () => {
    const h = buildPriceHistory([], trades);
    expect(latestPrice(h.get("VOO"), "2026-01-31")).toEqual({ date: "2026-01-10", price: 100, source: "TRADE" });
  });
  it("los dividendos no son precios", () => {
    const h = buildPriceHistory([], [trade({ type: "DIVIDEND", date: "2026-01-01", price: 5 })]);
    expect(h.get("VOO")).toBeUndefined();
  });
});

describe("valuePosition", () => {
  it("ganancia no realizada y porcentaje", () => {
    expect(valuePosition({ quantity: 2, costBasis: 200 }, 120)).toEqual({
      marketValue: 240,
      unrealizedPnl: 40,
      unrealizedPct: 20,
    });
  });
  it("pérdida no realizada", () => {
    const v = valuePosition({ quantity: 4, costBasis: 400 }, 90);
    expect(v.unrealizedPnl).toBe(-40);
    expect(v.unrealizedPct).toBe(-10);
  });
  it("sin precio se valora al costo", () => {
    expect(valuePosition({ quantity: 2, costBasis: 200 }, null)).toEqual({
      marketValue: 200,
      unrealizedPnl: 0,
      unrealizedPct: 0,
    });
  });
  it("posición en cero no tiene porcentaje", () => {
    expect(valuePosition({ quantity: 0, costBasis: 0 }, 10).unrealizedPct).toBeNull();
  });
});

describe("marketValueAt", () => {
  it("valora cada fecha con cantidades y precios de esa fecha", () => {
    const trades = [
      trade({ type: "BUY", date: "2026-01-10", quantity: 2, price: 100 }),
      trade({ type: "BUY", date: "2026-01-10", instrumentId: "QQQ", quantity: 1, price: 50 }),
      trade({ type: "SELL", date: "2026-02-15", quantity: 1, price: 110 }),
    ];
    const prices = buildPriceHistory(
      [
        { instrumentId: "VOO", date: "2026-01-31", price: 105, source: "MANUAL" },
        { instrumentId: "VOO", date: "2026-02-28", price: 115, source: "MANUAL" },
      ],
      trades,
    );
    expect(marketValueAt(trades, prices, "2025-12-31")).toBe(0);
    expect(marketValueAt(trades, prices, "2026-01-31")).toBe(2 * 105 + 50);
    expect(marketValueAt(trades, prices, "2026-02-28")).toBe(115 + 50);
  });
});
