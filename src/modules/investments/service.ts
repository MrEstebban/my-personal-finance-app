import "server-only";
import type { z } from "zod";
import type { TransactionType } from "@/generated/prisma/enums";
import { db, type Tx } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { formatDate, fromDbDate, todayIso, toDbDate } from "@/lib/dates";
import { formatNumber, toNumber } from "@/lib/money";
import { assertOwnedAccount, assertOwnedInstitution } from "@/modules/accounts/service";
import { findOversell, tradeCashAmount, type TradeKind, type TradeLike } from "./domain/positions";
import { defaultTradeNote } from "./schemas";
import type {
  brokerageAccountInput,
  instrumentInput,
  priceQuoteInput,
  TradeData,
  updateBrokerageAccountInput,
} from "./schemas";

// ───────────── Cuentas de inversión ─────────────

/** El saldo contable de una cuenta BROKERAGE es su EFECTIVO; las posiciones se valoran aparte. */
export async function createBrokerageAccount(userId: string, input: z.output<typeof brokerageAccountInput>) {
  await assertOwnedInstitution(userId, input.institutionId);
  const account = await db.account.create({
    data: {
      userId,
      type: "BROKERAGE",
      name: input.name,
      institutionId: input.institutionId,
      currency: input.currency,
      notes: input.notes,
      openingBalance: 0,
      openingDate: toDbDate(todayIso()),
    },
  });
  return { id: account.id };
}

export async function updateBrokerageAccount(userId: string, input: z.output<typeof updateBrokerageAccountInput>) {
  await assertOwnedAccount(db, userId, input.id, ["BROKERAGE"]);
  await assertOwnedInstitution(userId, input.institutionId);
  await db.account.update({
    where: { id: input.id },
    data: { name: input.name, institutionId: input.institutionId, notes: input.notes },
  });
}

// ───────────── Instrumentos ─────────────

export async function saveInstrument(userId: string, input: z.output<typeof instrumentInput>) {
  const duplicate = await db.instrument.findFirst({
    where: { userId, ticker: input.ticker, NOT: input.id ? { id: input.id } : undefined },
  });
  if (duplicate) throw new UserError(`Ya tienes el instrumento ${input.ticker}`);
  const data = {
    ticker: input.ticker,
    name: input.name,
    kind: input.kind,
    currency: input.currency,
    exchange: input.exchange,
  };
  if (!input.id) {
    const created = await db.instrument.create({ data: { ...data, userId } });
    return { id: created.id };
  }
  const existing = await db.instrument.findFirst({
    where: { id: input.id, userId },
    include: { _count: { select: { trades: true } } },
  });
  if (!existing) throw new UserError("El instrumento no existe");
  if (existing.currency !== input.currency && existing._count.trades) {
    throw new UserError("No puedes cambiar la moneda de un instrumento con operaciones");
  }
  await db.instrument.update({ where: { id: input.id }, data });
  return { id: input.id };
}

export async function deleteInstrument(userId: string, id: string) {
  const instrument = await db.instrument.findFirst({
    where: { id, userId },
    include: { _count: { select: { trades: true } } },
  });
  if (!instrument) throw new UserError("El instrumento no existe");
  if (instrument._count.trades) {
    throw new UserError("El instrumento tiene operaciones. Bórralas primero si de verdad quieres eliminarlo.");
  }
  await db.instrument.delete({ where: { id } });
}

// ───────────── Operaciones ─────────────

const TRANSACTION_TYPE: Record<TradeKind, TransactionType> = {
  BUY: "INVESTMENT_BUY",
  SELL: "INVESTMENT_SELL",
  DIVIDEND: "YIELD",
};

async function loadTrades(tx: Tx, accountId: string, instrumentId: string): Promise<TradeLike[]> {
  const rows = await tx.trade.findMany({ where: { accountId, instrumentId } });
  return rows.map((t) => ({
    id: t.id,
    instrumentId: t.instrumentId,
    type: t.type,
    date: fromDbDate(t.date),
    quantity: toNumber(t.quantity),
    price: toNumber(t.price),
    fees: toNumber(t.fees),
  }));
}

/** Falla si alguna venta de la serie quedaría vendiendo más de lo que se tiene. */
function assertNoOversell(trades: TradeLike[], ticker: string) {
  const bad = findOversell(trades);
  if (!bad) return;
  throw new UserError(
    `No tienes suficientes ${ticker}: el ${formatDate(bad.date)} tendrías ${formatNumber(bad.held, 8)} y se venderían ${formatNumber(bad.requested, 8)}.`,
  );
}

/**
 * Crea o edita una operación y su movimiento de efectivo, de forma atómica:
 *  BUY → INVESTMENT_BUY (cantidad × precio + comisión)
 *  SELL → INVESTMENT_SELL (cantidad × precio − comisión)
 *  DIVIDEND → YIELD (monto bruto − retención)
 */
export async function saveTrade(userId: string, input: TradeData) {
  if (input.date > todayIso()) throw new UserError("La fecha de la operación no puede ser futura");
  return db.$transaction(async (tx) => {
    const account = await assertOwnedAccount(tx, userId, input.accountId, ["BROKERAGE"]);
    const instrument = await tx.instrument.findFirst({ where: { id: input.instrumentId, userId } });
    if (!instrument) throw new UserError("El instrumento no existe");
    if (instrument.currency !== account.currency) {
      throw new UserError(
        `${instrument.ticker} cotiza en ${instrument.currency} y la cuenta "${account.name}" es en ${account.currency}. Usa una cuenta en ${instrument.currency}.`,
      );
    }

    const existing = input.id
      ? await tx.trade.findFirst({ where: { id: input.id, account: { userId } }, include: { instrument: true } })
      : null;
    if (input.id && !existing) throw new UserError("La operación no existe");

    const cash = tradeCashAmount(input);
    const amount = Math.abs(cash);
    if (input.type === "SELL" && cash <= 0)
      throw new UserError("La comisión no puede ser mayor que el valor de la venta");
    if (input.type === "DIVIDEND" && cash <= 0) throw new UserError("La retención no puede ser mayor que el dividendo");

    // Valida la serie con la operación nueva/editada (y la serie anterior si cambió de cuenta o instrumento).
    const candidate: TradeLike = { ...input, id: existing?.id ?? "__new__" };
    const series = (await loadTrades(tx, input.accountId, input.instrumentId)).filter((t) => t.id !== candidate.id);
    assertNoOversell([...series, candidate], instrument.ticker);
    if (existing && (existing.accountId !== input.accountId || existing.instrumentId !== input.instrumentId)) {
      const previous = (await loadTrades(tx, existing.accountId, existing.instrumentId)).filter(
        (t) => t.id !== existing.id,
      );
      assertNoOversell(previous, existing.instrument.ticker);
    }

    const transactionData = {
      type: TRANSACTION_TYPE[input.type],
      date: toDbDate(input.date),
      amount,
      accountId: input.accountId,
      note: input.note ?? defaultTradeNote(input.type, input.quantity, instrument.ticker),
    };
    const tradeData = {
      accountId: input.accountId,
      instrumentId: input.instrumentId,
      type: input.type,
      date: toDbDate(input.date),
      quantity: input.quantity,
      price: input.price,
      fees: input.fees,
    };

    if (existing) {
      await tx.transaction.update({ where: { id: existing.transactionId }, data: transactionData });
      await tx.trade.update({ where: { id: existing.id }, data: tradeData });
      return { id: existing.id };
    }
    const transaction = await tx.transaction.create({ data: { ...transactionData, userId } });
    const trade = await tx.trade.create({ data: { ...tradeData, transactionId: transaction.id } });
    return { id: trade.id };
  });
}

export async function deleteTrade(userId: string, tradeId: string) {
  await db.$transaction(async (tx) => {
    const trade = await tx.trade.findFirst({
      where: { id: tradeId, account: { userId } },
      include: { instrument: true },
    });
    if (!trade) throw new UserError("La operación no existe");
    const remaining = (await loadTrades(tx, trade.accountId, trade.instrumentId)).filter((t) => t.id !== trade.id);
    assertNoOversell(remaining, trade.instrument.ticker);
    // Borrar el movimiento borra la operación en cascada.
    await tx.transaction.delete({ where: { id: trade.transactionId } });
  });
}

// ───────────── Precios ─────────────

export async function upsertPriceQuote(userId: string, input: z.output<typeof priceQuoteInput>) {
  if (input.date > todayIso()) throw new UserError("La fecha del precio no puede ser futura");
  const instrument = await db.instrument.findFirst({ where: { id: input.instrumentId, userId } });
  if (!instrument) throw new UserError("El instrumento no existe");
  const date = toDbDate(input.date);
  await db.priceQuote.upsert({
    where: { instrumentId_date: { instrumentId: instrument.id, date } },
    create: { instrumentId: instrument.id, date, price: input.price, source: "MANUAL" },
    update: { price: input.price, source: "MANUAL" },
  });
}

export async function deletePriceQuote(userId: string, id: string) {
  const deleted = await db.priceQuote.deleteMany({ where: { id, instrument: { userId } } });
  if (!deleted.count) throw new UserError("El precio no existe");
}
