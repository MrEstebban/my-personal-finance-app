import { z } from "zod";
import { isoDate, optionalId, optionalText, positiveMoney } from "@/lib/validation";

const base = {
  date: isoDate,
  amount: positiveMoney,
  accountId: z.string().min(1, "Elige una cuenta"),
  note: optionalText(300),
};

/** Movimientos que se registran manualmente (web y Telegram). */
export const transactionInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("INCOME"), categoryId: optionalId, ...base }),
  z.object({ type: z.literal("EXPENSE"), categoryId: optionalId, ...base }),
  z.object({
    type: z.literal("TRANSFER"),
    ...base,
    counterpartAccountId: z.string().min(1, "Elige la cuenta destino"),
    /** Solo si la cuenta destino tiene otra moneda. */
    counterpartAmount: positiveMoney.nullish(),
  }),
]);
export type TransactionInput = z.input<typeof transactionInput>;
export type TransactionData = z.output<typeof transactionInput>;

export const updateTransactionInput = z.object({ id: z.string() }).and(transactionInput);

export const MANUAL_TYPES = ["INCOME", "EXPENSE", "TRANSFER"] as const;

// ───────────── Filtros del historial (vienen de la URL) ─────────────

const csv = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(",").filter(Boolean) : []));

export const transactionFiltersSchema = z.object({
  from: isoDate.optional().catch(undefined),
  to: isoDate.optional().catch(undefined),
  types: csv,
  accounts: csv,
  categories: csv,
  institution: z.string().optional(),
  source: z.enum(["WEB", "TELEGRAM", "SYSTEM"]).optional().catch(undefined),
  min: z.coerce.number().positive().optional().catch(undefined),
  max: z.coerce.number().positive().optional().catch(undefined),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1).catch(1),
});
export type TransactionFilters = z.output<typeof transactionFiltersSchema>;
