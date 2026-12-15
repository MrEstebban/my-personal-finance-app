import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/money";
import { createTransaction } from "@/modules/transactions/service";
import { transactionInput } from "@/modules/transactions/schemas";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { getPortfolio } from "./queries";
import { createBrokerageAccount, deleteTrade, saveInstrument, saveTrade, upsertPriceQuote } from "./service";
import { brokerageAccountInput, instrumentInput, priceQuoteInput, tradeInput } from "./schemas";

/**
 * Operaciones de inversión contra la BD: cada compra, venta o dividendo mueve
 * el efectivo de la cuenta del broker (atómico con la operación), se calcula
 * el costo promedio y la ganancia realizada, y nunca se vende más de lo que hay.
 */
const ctx = setupTestUser();

async function position(accountId: string, ticker: string) {
  const portfolio = await getPortfolio(ctx.userId);
  const account = portfolio.accounts.find((a) => a.id === accountId);
  const p = [...(account?.open ?? []), ...(account?.closed ?? [])].find((x) => x.ticker === ticker);
  return { account, p };
}

describe("Inversiones: operaciones, efectivo y posiciones", () => {
  let brokerId = "";
  let stockId = "";
  let buy1 = "";
  let buy2 = "";
  let sell = "";
  let dividend = "";

  const trade = (input: Record<string, unknown>) =>
    tradeInput.parse({ accountId: brokerId, instrumentId: stockId, ...input });

  it("las compras descuentan efectivo (precio × cantidad + comisión)", async () => {
    const bankId = await createBankAccount(ctx.userId, { openingBalance: 10_000_000 });
    ({ id: brokerId } = await createBrokerageAccount(
      ctx.userId,
      brokerageAccountInput.parse({ name: "Broker COP", currency: "COP" }),
    ));
    ({ id: stockId } = await saveInstrument(
      ctx.userId,
      instrumentInput.parse({ ticker: "pfbcolom", name: "Bancolombia pref.", kind: "STOCK", currency: "COP" }),
    ));
    await createTransaction(
      ctx.userId,
      transactionInput.parse({
        type: "TRANSFER",
        accountId: bankId,
        counterpartAccountId: brokerId,
        amount: 5_000_000,
        date: "2026-02-01",
      }),
    );

    ({ id: buy1 } = await saveTrade(
      ctx.userId,
      trade({ type: "BUY", date: "2026-02-02", quantity: 100, price: 30_000, fees: 10_000 }),
    ));
    expect(await balanceOf(ctx.userId, brokerId)).toBe(1_990_000);
    ({ id: buy2 } = await saveTrade(
      ctx.userId,
      trade({ type: "BUY", date: "2026-03-02", quantity: 50, price: 32_000, fees: 5_000 }),
    ));
    expect(await balanceOf(ctx.userId, brokerId)).toBe(385_000);

    const tx = await db.trade.findUniqueOrThrow({ where: { id: buy1 }, include: { transaction: true } });
    expect(tx.transaction.type).toBe("INVESTMENT_BUY");
    expect(toNumber(tx.transaction.amount)).toBe(3_010_000);
    expect(tx.transaction.note).toBe("Compra 100 PFBCOLOM");

    const { p } = await position(brokerId, "PFBCOLOM");
    expect(p?.quantity).toBe(150);
    expect(p?.avgCost).toBeCloseTo(4_615_000 / 150, 6);
  });

  it("vender suma efectivo y registra la ganancia realizada al costo promedio", async () => {
    ({ id: sell } = await saveTrade(
      ctx.userId,
      trade({ type: "SELL", date: "2026-04-01", quantity: 120, price: 35_000, fees: 12_000 }),
    ));
    expect(await balanceOf(ctx.userId, brokerId)).toBe(4_573_000);
    const { p } = await position(brokerId, "PFBCOLOM");
    expect(p?.quantity).toBe(30);
    expect(p?.realizedPnl).toBeCloseTo(4_188_000 - 3_692_000, 2); // 496.000
    expect(p?.costBasis).toBeCloseTo(923_000, 2);
  });

  it("los dividendos entran netos de retención como rendimiento", async () => {
    ({ id: dividend } = await saveTrade(
      ctx.userId,
      trade({ type: "DIVIDEND", date: "2026-04-15", price: 20_000, fees: 1_500 }),
    ));
    expect(await balanceOf(ctx.userId, brokerId)).toBe(4_591_500);
    const row = await db.trade.findUniqueOrThrow({ where: { id: dividend }, include: { transaction: true } });
    expect(row.transaction.type).toBe("YIELD");
    expect(toNumber(row.quantity)).toBe(0);
    const { p } = await position(brokerId, "PFBCOLOM");
    expect(p?.dividends).toBe(18_500);
  });

  it("valora la posición con el último precio registrado", async () => {
    await upsertPriceQuote(
      ctx.userId,
      priceQuoteInput.parse({ instrumentId: stockId, date: "2026-04-30", price: 36_000 }),
    );
    const { account, p } = await position(brokerId, "PFBCOLOM");
    expect(p?.price).toBe(36_000);
    expect(p?.marketValue).toBe(1_080_000);
    expect(p?.unrealizedPnl).toBeCloseTo(157_000, 2);
    expect(account?.totalValue).toBe(4_591_500 + 1_080_000);
  });

  it("no deja vender más de lo que se tiene, tampoco al editar o borrar compras", async () => {
    const cashBefore = await balanceOf(ctx.userId, brokerId);
    await expect(
      saveTrade(ctx.userId, trade({ type: "SELL", date: "2026-04-20", quantity: 40, price: 36_000 })),
    ).rejects.toThrow("No tienes suficientes PFBCOLOM");
    // Bajar la primera compra a 10 dejaría la venta del 1-abr vendiendo 120 de 60.
    await expect(
      saveTrade(
        ctx.userId,
        trade({ id: buy1, type: "BUY", date: "2026-02-02", quantity: 10, price: 30_000, fees: 10_000 }),
      ),
    ).rejects.toThrow("No tienes suficientes");
    await expect(deleteTrade(ctx.userId, buy2)).rejects.toThrow("No tienes suficientes");

    // Nada cambió (cada operación es atómica).
    expect(await balanceOf(ctx.userId, brokerId)).toBe(cashBefore);
    expect(toNumber((await db.trade.findUniqueOrThrow({ where: { id: buy1 } })).quantity)).toBe(100);
    expect(await db.trade.count({ where: { accountId: brokerId } })).toBe(4);
  });

  it("editar una operación ajusta su movimiento de efectivo", async () => {
    await saveTrade(
      ctx.userId,
      trade({ id: dividend, type: "DIVIDEND", date: "2026-04-15", price: 25_000, fees: 2_000 }),
    );
    expect(await balanceOf(ctx.userId, brokerId)).toBe(4_591_500 - 18_500 + 23_000);
    const row = await db.trade.findUniqueOrThrow({ where: { id: dividend }, include: { transaction: true } });
    expect(toNumber(row.transaction.amount)).toBe(23_000);
  });

  it("borrar una venta borra su movimiento y devuelve las unidades", async () => {
    const cashBefore = await balanceOf(ctx.userId, brokerId);
    await deleteTrade(ctx.userId, sell);
    expect(await balanceOf(ctx.userId, brokerId)).toBe(cashBefore - 4_188_000);
    expect(await db.trade.count({ where: { id: sell } })).toBe(0);
    const { p } = await position(brokerId, "PFBCOLOM");
    expect(p?.quantity).toBe(150);
    expect(p?.realizedPnl).toBe(0);
  });

  it("rechaza un instrumento en otra moneda y operaciones con fecha futura", async () => {
    const { id: usdEtf } = await saveInstrument(
      ctx.userId,
      instrumentInput.parse({ ticker: "VOO", name: "Vanguard S&P 500", currency: "USD" }),
    );
    await expect(
      saveTrade(
        ctx.userId,
        tradeInput.parse({
          type: "BUY",
          accountId: brokerId,
          instrumentId: usdEtf,
          date: "2026-04-01",
          quantity: 1,
          price: 500,
        }),
      ),
    ).rejects.toThrow("cotiza en USD");
    await expect(
      saveTrade(ctx.userId, trade({ type: "BUY", date: "2999-01-01", quantity: 1, price: 30_000 })),
    ).rejects.toThrow("no puede ser futura");
    await expect(
      saveInstrument(ctx.userId, instrumentInput.parse({ ticker: "voo", name: "Duplicado", currency: "USD" })),
    ).rejects.toThrow("Ya tienes el instrumento VOO");
  });
});
