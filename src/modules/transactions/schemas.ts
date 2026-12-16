import { z } from "zod";
import { TransactionType } from "@/generated/prisma/enums";
import { isoDate, optionalId, optionalText, positiveMoney, requiredId } from "@/lib/validation";

const base = {
  date: isoDate,
  amount: positiveMoney,
  accountId: requiredId("Elige una cuenta"),
  note: optionalText(300),
};

/** Movimientos que se registran manualmente (web y Telegram). */
export const transactionInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("INCOME"), categoryId: optionalId, cardId: optionalId, ...base }),
  /** `cardId`: la tarjeta con la que se pagó (débito: su cuenta; crédito: la cuenta de la tarjeta). */
  z.object({ type: z.literal("EXPENSE"), categoryId: optionalId, cardId: optionalId, ...base }),
  z.object({
    type: z.literal("TRANSFER"),
    ...base,
    counterpartAccountId: requiredId("Elige la cuenta destino"),
    /** Solo si la cuenta destino tiene otra moneda. */
    counterpartAmount: positiveMoney.nullish(),
  }),
]);
export type TransactionInput = z.input<typeof transactionInput>;
export type TransactionData = z.output<typeof transactionInput>;

export const updateTransactionInput = z.object({ id: z.string() }).and(transactionInput);

export const MANUAL_TYPES = ["INCOME", "EXPENSE", "TRANSFER"] as const;

// ───────────── Filtros del historial (vienen de la URL) ─────────────
// Todo valor inválido en la URL se ignora (`.catch`) en lugar de romper la página.

const csv = z
  .string()
  .optional()
  .catch(undefined)
  .transform((v) => (v ? v.split(",").filter(Boolean) : []));

const TRANSACTION_TYPES = new Set<string>(Object.values(TransactionType));

export const transactionFiltersSchema = z.object({
  from: isoDate.optional().catch(undefined),
  to: isoDate.optional().catch(undefined),
  types: csv.transform((list) => list.filter((t): t is TransactionType => TRANSACTION_TYPES.has(t))),
  accounts: csv,
  categories: csv,
  cards: csv,
  institution: z.string().max(50).optional().catch(undefined),
  source: z.enum(["WEB", "TELEGRAM", "SYSTEM"]).optional().catch(undefined),
  min: z.coerce.number().positive().optional().catch(undefined),
  max: z.coerce.number().positive().optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  page: z.coerce.number().int().min(1).default(1).catch(1),
});
export type TransactionFilters = z.output<typeof transactionFiltersSchema>;
