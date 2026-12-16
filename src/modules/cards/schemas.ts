import { z } from "zod";
import { isoDate, optionalId, optionalText, positiveMoney, money, requiredId } from "@/lib/validation";
import { MAX_DUE_DAYS_AFTER_CLOSING, validateCycleRule } from "./domain/cycle";
import { INSTALLMENT_METHODS, MAX_INSTALLMENTS, MIN_INSTALLMENTS } from "./domain/installments";
import { CARD_REMINDER_DAY_OPTIONS } from "./domain/reminders";

/**
 * Fecha límite: `DAY` = día fijo del mes (1–31); `DAYS_AFTER` = N días después del corte (1–60).
 * En la BD se guarda como `dueDay` o `dueDaysAfterClosing` (exactamente uno).
 */
export const DUE_MODES = ["DAY", "DAYS_AFTER"] as const;

const day = (message: string) => z.coerce.number({ error: message }).int(message).min(1, message).max(31, message);

const cycleFields = {
  closingDay: day("El día de corte debe estar entre 1 y 31"),
  dueMode: z.enum(DUE_MODES).default("DAYS_AFTER"),
  dueValue: z.coerce
    .number({ error: "Escribe la fecha límite de pago" })
    .int("Usa un número entero")
    .min(1, "Mínimo 1")
    .max(MAX_DUE_DAYS_AFTER_CLOSING, `Máximo ${MAX_DUE_DAYS_AFTER_CLOSING}`),
};

type CycleFields = { closingDay: number; dueMode: (typeof DUE_MODES)[number]; dueValue: number };

/** Convierte los campos del formulario en columnas de `CardCycle`. */
export function cycleColumns(v: CycleFields) {
  return {
    closingDay: v.closingDay,
    dueDay: v.dueMode === "DAY" ? v.dueValue : null,
    dueDaysAfterClosing: v.dueMode === "DAYS_AFTER" ? v.dueValue : null,
  };
}

function refineCycle(v: CycleFields, ctx: z.RefinementCtx) {
  // El día de corte ya lo valida zod; aquí queda la fecha límite (p. ej. día fijo 32).
  const message = validateCycleRule(cycleColumns(v));
  if (message) ctx.addIssue({ code: "custom", path: ["dueValue"], message });
}

const last4 = z
  .string()
  .trim()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}$/.test(v), "Escribe solo los últimos 4 dígitos (4 números)");

const commonFields = {
  name: z.string().trim().min(1, "Ponle un nombre").max(60),
  network: z.enum(["VISA", "MASTERCARD", "AMEX", "OTHER"]).default("OTHER"),
  last4,
  institutionId: optionalId,
};

const optionalLimit = positiveMoney.nullish().transform((v) => v ?? null);

/** Nueva tarjeta: de crédito (con su cuenta de deuda y su ciclo) o de débito (ligada a una cuenta). */
export const createCardInput = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("CREDIT"),
      ...commonFields,
      creditLimit: optionalLimit,
      /** Deuda que ya tiene la tarjeta al empezar a registrarla (0 si está en cero). */
      currentDebt: money.min(0, "La deuda no puede ser negativa").default(0),
      /** Desde cuándo se registra (saldo inicial y primera regla del ciclo). */
      startDate: isoDate,
      ...cycleFields,
    })
    .superRefine(refineCycle),
  z.object({
    kind: z.literal("DEBIT"),
    ...commonFields,
    accountId: requiredId("Elige la cuenta que debita"),
  }),
]);
export type CreateCardInput = z.input<typeof createCardInput>;

export const updateCardInput = z.object({
  id: z.string(),
  ...commonFields,
  /** Solo crédito (se ignora en débito). */
  creditLimit: optionalLimit,
  /** Solo débito (se ignora en crédito). */
  accountId: optionalId,
});
export type UpdateCardInput = z.input<typeof updateCardInput>;

/** Nueva regla del ciclo de facturación ("aplica desde"); con la misma fecha, reemplaza la existente. */
export const cardCycleInput = z
  .object({
    cardId: z.string(),
    effectiveFrom: isoDate,
    ...cycleFields,
  })
  .superRefine(refineCycle);
export type CardCycleInput = z.input<typeof cardCycleInput>;

export const CARD_CHARGE_KINDS = ["INTEREST", "HANDLING_FEE", "OTHER_FEE", "REFUND"] as const;
export type CardChargeKind = (typeof CARD_CHARGE_KINDS)[number];

export const CARD_CHARGE_LABELS: Record<CardChargeKind, string> = {
  INTEREST: "Intereses",
  HANDLING_FEE: "Cuota de manejo",
  OTHER_FEE: "Otro cargo del banco",
  REFUND: "Devolución o reverso",
};

/** Cargo del banco (intereses, cuota de manejo: `FEE`) o devolución (`INCOME`) en una tarjeta de crédito. */
export const cardChargeInput = z.object({
  cardId: z.string(),
  kind: z.enum(CARD_CHARGE_KINDS),
  amount: positiveMoney,
  date: isoDate,
  note: optionalText(300),
});
export type CardChargeInput = z.input<typeof cardChargeInput>;

// ───────────── Extractos y pagos (D-29) ─────────────

const optionalAmount = money
  .min(0, "El monto no puede ser negativo")
  .nullish()
  .transform((v) => v ?? null);

/**
 * Datos del extracto del banco para un corte: el saldo facturado (si no se escribe, queda el que calculó la app) y
 * el pago mínimo (la app no lo calcula).
 */
export const recordStatementInput = z.object({
  cardId: z.string(),
  closingDate: isoDate,
  statementBalance: optionalAmount,
  minimumPayment: optionalAmount,
});
export type RecordStatementInput = z.input<typeof recordStatementInput>;

export const CARD_PAYMENT_KINDS = ["MINIMUM", "STATEMENT_TOTAL", "FULL_BALANCE", "PARTIAL"] as const;

/**
 * Pagar la tarjeta. Sin monto, *Pago mínimo* y *Pago total* usan lo que falta del extracto o de la deuda; el
 * *Abono* siempre lleva monto.
 */
export const payCardInput = z
  .object({
    cardId: z.string(),
    kind: z.enum(CARD_PAYMENT_KINDS),
    amount: positiveMoney.nullish().transform((v) => v ?? null),
    fromAccountId: requiredId("Elige la cuenta desde la que pagas"),
    date: isoDate,
    note: optionalText(300),
  })
  .refine((v) => v.kind !== "PARTIAL" || v.amount !== null, {
    path: ["amount"],
    message: "Escribe cuánto vas a abonar",
  });
export type PayCardInput = z.input<typeof payCardInput>;

/** "El banco dice que debo X": ajusta la cuenta de la tarjeta por la diferencia (como cuadrar el saldo de una cuenta). */
export const adjustCardDebtInput = z.object({
  cardId: z.string(),
  debt: money.min(0, "La deuda no puede ser negativa"),
  date: isoDate,
  note: optionalText(300),
});
export type AdjustCardDebtInput = z.input<typeof adjustCardDebtInput>;

/** Recordatorios de pago por Telegram: días antes de la fecha límite (0 = no enviar). */
export const cardReminderInput = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((v) => v === 0 || (CARD_REMINDER_DAY_OPTIONS as readonly number[]).includes(v), "Elige una opción"),
});

const installmentTerms = {
  installments: z.coerce
    .number({ error: "Escribe el número de cuotas" })
    .int("Usa un número entero")
    .min(MIN_INSTALLMENTS, `Mínimo ${MIN_INSTALLMENTS} cuotas`)
    .max(MAX_INSTALLMENTS, `Máximo ${MAX_INSTALLMENTS} cuotas`),
  rateEa: z.coerce
    .number({ error: "Escribe la tasa (0 si no tiene intereses)" })
    .min(0, "La tasa no puede ser negativa")
    .max(200, "Revisa la tasa: es E.A. en porcentaje (p. ej. 28,5)"),
  method: z.enum(INSTALLMENT_METHODS).default("FIXED_PRINCIPAL"),
};

/** Diferir a cuotas una compra con tarjeta de crédito (paso 18.13). La tasa es E.A. en porcentaje. */
export const installmentPlanInput = z.object({
  transactionId: requiredId("Elige la compra"),
  ...installmentTerms,
});
export type InstallmentPlanInput = z.input<typeof installmentPlanInput>;

/** Cambiar las cuotas, la tasa o la forma de una compra diferida: se recalculan los intereses causados. */
export const updateInstallmentPlanInput = z.object({ id: z.string(), ...installmentTerms });
export type UpdateInstallmentPlanInput = z.input<typeof updateInstallmentPlanInput>;

/** Pagar por anticipado lo que falta de una compra diferida (fecha) o deshacerlo (null). */
export const settleInstallmentPlanInput = z.object({ id: z.string(), date: isoDate.nullable() });
export type SettleInstallmentPlanInput = z.input<typeof settleInstallmentPlanInput>;
