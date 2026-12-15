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
  note: z.string().max(300).nullable(),
});
export type DraftPayload = z.infer<typeof draftPayloadSchema>;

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
  note: z.string().nullable(),
});
export type AiExtraction = z.infer<typeof aiExtractionSchema>;

export const aiEntrySchema = z.object({
  type: z.enum(["INCOME", "EXPENSE"]),
  amount: z.number().positive().max(1e13),
  date: isoDate,
  category: z.string().trim().min(1).nullable(),
  account: z.string().trim().min(1).nullable(),
  note: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .transform((v) => (v ? v : null)),
});
export type AiEntry = z.infer<typeof aiEntrySchema>;
