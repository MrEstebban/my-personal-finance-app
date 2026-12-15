import "server-only";
import type { InstrumentKind, TradeType } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { fromDbDate, todayIso, type IsoDate } from "@/lib/dates";
import { round2, toNumber, type CurrencyCode } from "@/lib/money";
import { listAccounts } from "@/modules/accounts/queries";
import { listRates } from "@/modules/fx/queries";
import { toCop } from "@/modules/fx/domain/convert";
import { accountPositions, type InstrumentInfo, type PositionDetail } from "./domain/portfolio";
import { buildPriceHistory, marketValueAt, tradeCashAmount, type PricePoint, type TradeLike } from "./domain/positions";

/**
 * Lecturas de inversiones. El saldo contable de una cuenta BROKERAGE es su
 * efectivo; el valor de las posiciones se calcula aquí desde las operaciones y
 * el último precio ≤ fecha (cotizaciones guardadas en PriceQuote, manuales o de
 * una API futura vía PriceProvider; si no hay, el precio de la última operación).
 * Los valores van en la moneda de la cuenta (= la del instrumento, D-23).
 */

type AccountTrade = TradeLike & { accountId: string };

/** Operaciones, precios e instrumentos del usuario (se cargan una vez por consulta). */
async function loadInvestments(userId: string) {
  const [tradeRows, quoteRows, instrumentRows] = await Promise.all([
    db.trade.findMany({ where: { account: { userId } } }),
    db.priceQuote.findMany({ where: { instrument: { userId } } }),
    db.instrument.findMany({ where: { userId } }),
  ]);
  const trades: AccountTrade[] = tradeRows.map((t) => ({
    id: t.id,
    accountId: t.accountId,
    instrumentId: t.instrumentId,
    type: t.type,
    date: fromDbDate(t.date),
    quantity: toNumber(t.quantity),
    price: toNumber(t.price),
    fees: toNumber(t.fees),
  }));
  const prices = buildPriceHistory(
    quoteRows.map((q) => ({
      instrumentId: q.instrumentId,
      date: fromDbDate(q.date),
      price: toNumber(q.price),
      source: q.source,
    })),
    trades,
  );
  const instruments = new Map<string, InstrumentInfo>(
    instrumentRows.map((i) => [i.id, { id: i.id, ticker: i.ticker, name: i.name, kind: i.kind, currency: i.currency }]),
  );
  const byAccount = new Map<string, AccountTrade[]>();
  for (const t of trades) {
    const list = byAccount.get(t.accountId) ?? [];
    list.push(t);
    byAccount.set(t.accountId, list);
  }
  return { byAccount, prices, instruments };
}

function valuesAt(byAccount: Map<string, AccountTrade[]>, prices: Map<string, PricePoint[]>, asOf: IsoDate) {
  const values = new Map<string, number>();
  for (const [accountId, trades] of byAccount) values.set(accountId, marketValueAt(trades, prices, asOf));
  return values;
}

/**
 * Valor de mercado de las posiciones por cuenta a `asOf` (sin el efectivo), en
 * la moneda de la cuenta. Solo trae cuentas con operaciones. Para el patrimonio (9.2).
 */
export async function getPositionsValueByAccount(
  userId: string,
  asOf: IsoDate = todayIso(),
): Promise<Map<string, number>> {
  const { byAccount, prices } = await loadInvestments(userId);
  return valuesAt(byAccount, prices, asOf);
}

/** Lo mismo a varias fechas (p. ej. cierres de mes) para el patrimonio histórico (9.3). */
export async function getPositionsValueSeries(
  userId: string,
  dates: IsoDate[],
): Promise<Map<IsoDate, Map<string, number>>> {
  const { byAccount, prices } = await loadInvestments(userId);
  return new Map(dates.map((date) => [date, valuesAt(byAccount, prices, date)]));
}

export type PortfolioAccount = {
  id: string;
  name: string;
  currency: CurrencyCode;
  archived: boolean;
  notes: string | null;
  institution: { id: string; name: string; color: string | null } | null;
  /** Efectivo disponible en el broker (saldo contable). */
  cash: number;
  open: PositionDetail[];
  closed: PositionDetail[];
  totals: { marketValue: number; costBasis: number; unrealizedPnl: number; realizedPnl: number; dividends: number };
  /** Efectivo + posiciones, en la moneda de la cuenta. */
  totalValue: number;
  /** Total en COP con la TRM de hoy; null si la cuenta es USD y no hay TRM. */
  totalValueCop: number | null;
};

export type RecentTrade = {
  id: string;
  date: IsoDate;
  type: TradeType;
  instrumentId: string;
  ticker: string;
  note: string | null;
  account: { id: string; name: string; currency: CurrencyCode };
  quantity: number;
  price: number;
  fees: number;
  /** Efectivo que movió en la cuenta (con signo). */
  cashAmount: number;
};

export type Portfolio = {
  accounts: PortfolioAccount[];
  /** Totales en COP de las cuentas que se pueden convertir. */
  totalsCop: {
    value: number;
    cash: number;
    positions: number;
    unrealizedPnl: number;
    realizedPnl: number;
    dividends: number;
  };
  usdRate: { rate: number; date: IsoDate } | null;
  /** Hay cuentas en USD sin TRM registrada: no entran en `totalsCop`. */
  missingRate: boolean;
  recentTrades: RecentTrade[];
};

/** Todo lo que necesita la página de Inversiones (7.7). */
export async function getPortfolio(userId: string): Promise<Portfolio> {
  const today = todayIso();
  const [accounts, { byAccount, prices, instruments }, rates, recentRows] = await Promise.all([
    listAccounts(userId, { types: ["BROKERAGE"], includeArchived: true }),
    loadInvestments(userId),
    listRates(userId, "USD"),
    db.trade.findMany({
      where: { account: { userId } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 10,
      include: {
        instrument: { select: { ticker: true } },
        account: { select: { id: true, name: true, currency: true } },
        transaction: { select: { note: true } },
      },
    }),
  ]);
  // listRates viene ordenado por fecha: la última ≤ hoy es la vigente.
  const usdPoint = rates.filter((r) => r.date <= today).at(-1) ?? null;
  const usdRate = usdPoint?.rate ?? null;

  const totalsCop = { value: 0, cash: 0, positions: 0, unrealizedPnl: 0, realizedPnl: 0, dividends: 0 };
  let missingRate = false;
  const result: PortfolioAccount[] = [];
  for (const a of accounts) {
    const positions = accountPositions(byAccount.get(a.id) ?? [], prices, instruments, today);
    // Una cuenta archivada solo aparece si todavía tiene algo.
    if (a.archived && a.balance === 0 && positions.open.length === 0) continue;
    const totalValue = round2(a.balance + positions.totals.marketValue);
    const totalValueCop = toCop(totalValue, a.currency, usdRate);
    result.push({
      id: a.id,
      name: a.name,
      currency: a.currency,
      archived: a.archived,
      notes: a.notes,
      institution: a.institution,
      cash: a.balance,
      open: positions.open,
      closed: positions.closed,
      totals: positions.totals,
      totalValue,
      totalValueCop,
    });
    if (totalValueCop === null) {
      missingRate = true;
      continue;
    }
    const cop = (n: number) => toCop(n, a.currency, usdRate) ?? 0;
    totalsCop.value += totalValueCop;
    totalsCop.cash += cop(a.balance);
    totalsCop.positions += cop(positions.totals.marketValue);
    totalsCop.unrealizedPnl += cop(positions.totals.unrealizedPnl);
    totalsCop.realizedPnl += cop(positions.totals.realizedPnl);
    totalsCop.dividends += cop(positions.totals.dividends);
  }

  return {
    accounts: result,
    totalsCop: {
      value: round2(totalsCop.value),
      cash: round2(totalsCop.cash),
      positions: round2(totalsCop.positions),
      unrealizedPnl: round2(totalsCop.unrealizedPnl),
      realizedPnl: round2(totalsCop.realizedPnl),
      dividends: round2(totalsCop.dividends),
    },
    usdRate: usdPoint ? { rate: usdPoint.rate, date: usdPoint.date } : null,
    missingRate,
    recentTrades: recentRows.map((t) => {
      const quantity = toNumber(t.quantity);
      const price = toNumber(t.price);
      const fees = toNumber(t.fees);
      return {
        id: t.id,
        date: fromDbDate(t.date),
        type: t.type,
        instrumentId: t.instrumentId,
        ticker: t.instrument.ticker,
        note: t.transaction.note,
        account: t.account,
        quantity,
        price,
        fees,
        cashAmount: tradeCashAmount({ type: t.type, quantity, price, fees }),
      };
    }),
  };
}

export type InstrumentSummary = {
  id: string;
  ticker: string;
  name: string;
  kind: InstrumentKind;
  currency: CurrencyCode;
  exchange: string | null;
  /** Última cotización registrada (manual o de API). */
  lastQuote: { date: IsoDate; price: number } | null;
  tradeCount: number;
};

/** Instrumentos del usuario (para formularios y la lista de precios). */
export async function listInstruments(userId: string): Promise<InstrumentSummary[]> {
  const rows = await db.instrument.findMany({
    where: { userId },
    orderBy: { ticker: "asc" },
    include: { prices: { orderBy: { date: "desc" }, take: 1 }, _count: { select: { trades: true } } },
  });
  return rows.map((i) => ({
    id: i.id,
    ticker: i.ticker,
    name: i.name,
    kind: i.kind,
    currency: i.currency,
    exchange: i.exchange,
    lastQuote: i.prices[0] ? { date: fromDbDate(i.prices[0].date), price: toNumber(i.prices[0].price) } : null,
    tradeCount: i._count.trades,
  }));
}
