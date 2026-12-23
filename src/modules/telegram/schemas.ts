import { z } from "zod";
import { isoDate } from "@/lib/validation";

export const LINK_CODE_LENGTH = 8;
export const LINK_CODE_TTL_MINUTES = 10;
export const DRAFT_TTL_MINUTES = 30;

/** Código de vinculación: 8 caracteres sin ambigüedades (sin 0/O, 1/I/L). */
export const linkCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-KM-NP-Z2-9]{8}$/, "Código inválido");

export const unlinkTelegramInput = z.object({ id: z.string().min(1) });

/** Movimiento pendiente de confirmación (TelegramDraft.payload). */
export const draftPayloadSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]),
  amount: z.number().positive(),
  date: isoDate,
  accountId: z.string().min(1),
  categoryId: z.string().nullable(),
  /** Tarjeta con la que se pagó (solo gastos). Los borradores anteriores no la traen. */
  cardId: z.string().nullable().default(null),
  note: z.string().max(300).nullable(),
});
export type DraftPayload = z.input<typeof draftPayloadSchema>;

/** Pago de tarjeta pendiente de confirmación (TelegramDraft.payload). Sin monto: lo calcula `payCard` al confirmar. */
export const cardPaymentDraftSchema = z.object({
  action: z.literal("CARD_PAYMENT"),
  cardId: z.string().min(1),
  kind: z.enum(["MINIMUM", "STATEMENT_TOTAL", "FULL_BALANCE", "PARTIAL"]),
  amount: z.number().positive().nullable(),
  fromAccountId: z.string().min(1),
  date: isoDate,
});
export type CardPaymentDraft = z.infer<typeof cardPaymentDraftSchema>;

const loanMovement = {
  action: z.literal("LOAN"),
  loanId: z.string().min(1),
  amount: z.number().positive(),
  accountId: z.string().min(1),
  date: isoDate,
};

/**
 * Movimiento de un préstamo pendiente de confirmación (TelegramDraft.payload, D-34): un abono, prestar o recibir más
 * en un préstamo existente, o un préstamo nuevo (cuando se pueda, sobre el saldo, a la tasa escrita o sin interés).
 */
export const loanDraftSchema = z.discriminatedUnion("op", [
  z.object({ ...loanMovement, op: z.literal("PAYMENT") }),
  z.object({ ...loanMovement, op: z.literal("MORE") }),
  z.object({
    action: z.literal("LOAN"),
    op: z.literal("NEW"),
    direction: z.enum(["RECEIVABLE", "PAYABLE"]),
    counterparty: z.string().min(1).max(60),
    amount: z.number().positive(),
    accountId: z.string().min(1),
    date: isoDate,
    monthlyRatePct: z.number().min(0),
  }),
]);
export type LoanDraft = z.infer<typeof loanDraftSchema>;

/**
 * Forma que se le pide a Claude (structured outputs). Se mantiene simple
 * (sin min/max) porque el esquema JSON se envía tal cual al API; la
 * validación estricta la hace `aiEntrySchema` después.
 */
export const aiExtractionSchema = z.object({
  isTransaction: z.boolean(),
  type: z.enum(["INCOME", "EXPENSE"]),
  amount: z.number(),
  date: z.string(),
  category: z.string().nullable(),
  account: z.string().nullable(),
  card: z.string().nullable(),
  note: z.string().nullable(),
});
export type AiExtraction = z.infer<typeof aiExtractionSchema>;

export const aiEntrySchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]),
  amount: z.number().positive().max(1e13),
  date: isoDate,
  category: z.string().trim().min(1).nullable(),
  account: z.string().trim().min(1).nullable(),
  card: z.string().trim().min(1).nullable(),
  note: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .transform((v) => (v ? v : null)),
});
export type AiEntry = z.infer<typeof aiEntrySchema>;
