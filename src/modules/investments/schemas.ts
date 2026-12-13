import { z } from "zod";
import { formatNumber } from "@/lib/money";
import { isoDate, money, optionalId, optionalText, positiveMoney } from "@/lib/validation";

export const INSTRUMENT_KINDS = ["ETF", "STOCK", "BOND", "CRYPTO", "OTHER"] as const;
export type InstrumentKindValue = (typeof INSTRUMENT_KINDS)[number];

export const INSTRUMENT_KIND_LABELS: Record<InstrumentKindValue, string> = {
  ETF: "ETF",
  STOCK: "Acción",
  BOND: "Bono",
  CRYPTO: "Cripto",
  OTHER: "Otro",
};

export const TRADE_TYPE_LABELS = { BUY: "Compra", SELL: "Venta", DIVIDEND: "Dividendo" } as const;

/** Nota automática del movimiento de efectivo de una operación. */
export function defaultTradeNote(type: keyof typeof TRADE_TYPE_LABELS, quantity: number, ticker: string): string {
  if (type === "DIVIDEND") return `Dividendo ${ticker}`;
  return `${TRADE_TYPE_LABELS[type]} ${formatNumber(quantity, 8)} ${ticker}`;
}

const currency = z.enum(["COP", "USD"]);

// ───────────── Cuentas de inversión (broker) ─────────────

export const brokerageAccountInput = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(80),
  institutionId: optionalId,
  currency: currency.default("USD"),
  notes: optionalText(),
});
export type BrokerageAccountInput = z.input<typeof brokerageAccountInput>;

export const updateBrokerageAccountInput = brokerageAccountInput.omit({ currency: true }).extend({ id: z.string() });

// ───────────── Instrumentos ─────────────

export const instrumentInput = z.object({
  id: z.string().optional(),
  ticker: z
    .string()
    .trim()
    .min(1, "Escribe el ticker")
    .max(20)
    .regex(/^[A-Za-z0-9.\-^:]+$/, "Solo letras, números, punto o guion")
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(1, "Escribe el nombre").max(120),
  kind: z.enum(INSTRUMENT_KINDS).default("ETF"),
  currency: currency.default("USD"),
  exchange: optionalText(40),
});
export type InstrumentInput = z.input<typeof instrumentInput>;

// ───────────── Operaciones ─────────────

const quantity = z.coerce.number({ error: "Cantidad inválida" }).finite().min(0).max(1e12);
const unitPrice = z.coerce.number({ error: "Precio inválido" }).finite().min(0).max(1e12);

/**
 * Compra / venta / dividendo. En un dividendo `price` es el monto bruto
 * recibido y `fees` la retención; la cantidad no aplica (se guarda 0).
 */
export const tradeInput = z
  .object({
    id: z.string().optional(),
    type: z.enum(["BUY", "SELL", "DIVIDEND"]),
    accountId: z.string().min(1, "Elige la cuenta"),
    instrumentId: z.string().min(1, "Elige el instrumento"),
    date: isoDate,
    quantity: quantity.default(0),
    price: unitPrice,
    fees: money.min(0, "La comisión no puede ser negativa").default(0),
    note: optionalText(300),
  })
  .superRefine((v, ctx) => {
    if (v.type !== "DIVIDEND" && !(v.quantity > 0)) {
      ctx.addIssue({ code: "custom", path: ["quantity"], message: "La cantidad debe ser mayor a 0" });
    }
    if (!(v.price > 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message: v.type === "DIVIDEND" ? "Escribe el monto del dividendo" : "El precio debe ser mayor a 0",
      });
    }
  })
  .transform((v) => (v.type === "DIVIDEND" ? { ...v, quantity: 0 } : v));
export type TradeInput = z.input<typeof tradeInput>;
export type TradeData = z.output<typeof tradeInput>;

// ───────────── Precios ─────────────

export const priceQuoteInput = z.object({
  instrumentId: z.string().min(1, "Elige el instrumento"),
  date: isoDate,
  price: positiveMoney,
});
export type PriceQuoteInput = z.input<typeof priceQuoteInput>;
