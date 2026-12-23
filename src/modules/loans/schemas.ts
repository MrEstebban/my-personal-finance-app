import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { isoDate, optionalId, optionalText, positiveMoney, requiredId } from "@/lib/validation";
import {
  LOAN_INTEREST_BASES,
  LOAN_REPAYMENTS,
  MAX_LOAN_INSTALLMENTS,
  MAX_MONTHLY_RATE_PCT,
  defaultInterestDay,
  validateLoanTerms,
} from "./domain/loan";
import { LOAN_REMINDER_DAY_OPTIONS } from "./domain/reminders";

/** Me deben (presté) o debo (me prestaron). */
export const LOAN_DIRECTIONS = ["RECEIVABLE", "PAYABLE"] as const;

const optionalDate = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || isIsoDate(v), "Fecha inválida");

const optionalWhole = (message: string, min: number, max: number) =>
  z.coerce
    .number({ error: message })
    .int("Usa un número entero")
    .min(min, `Mínimo ${min}`)
    .max(max, `Máximo ${max}`)
    .nullish()
    .transform((v) => v ?? null);

/** Condiciones del préstamo (D-32, D-33). Sin día de pago, se usa el del préstamo o el de la primera cuota. */
const termsFields = {
  monthlyRatePct: z.coerce
    .number({ error: "Escribe la tasa mensual (0 si es sin interés)" })
    .min(0, "La tasa no puede ser negativa")
    .max(MAX_MONTHLY_RATE_PCT, `Revisa la tasa: es mensual en porcentaje (máximo ${MAX_MONTHLY_RATE_PCT} %)`)
    .default(0),
  interestBase: z.enum(LOAN_INTEREST_BASES).default("OUTSTANDING"),
  interestDay: optionalWhole("Día inválido", 1, 31),
  repayment: z.enum(LOAN_REPAYMENTS).default("FLEXIBLE"),
  installments: optionalWhole("Escribe el número de cuotas", 1, MAX_LOAN_INSTALLMENTS),
  firstDueDate: optionalDate,
  expectedPayoffDate: optionalDate,
};

type TermsFields = {
  monthlyRatePct: number;
  interestBase: (typeof LOAN_INTEREST_BASES)[number];
  interestDay: number | null;
  repayment: (typeof LOAN_REPAYMENTS)[number];
  installments: number | null;
  firstDueDate: string | null;
  expectedPayoffDate: string | null;
};

/** Condiciones completas para el dominio: con cuotas fijas se guardan cuotas y primera fecha; si no, la fecha esperada. */
export function termsFrom(v: TermsFields, startDate: string) {
  const installments = v.repayment === "INSTALLMENTS";
  const terms = {
    startDate,
    monthlyRatePct: v.monthlyRatePct,
    interestBase: v.interestBase,
    repayment: v.repayment,
    installments: installments ? v.installments : null,
    firstDueDate: installments ? v.firstDueDate : null,
    expectedPayoffDate: installments ? null : v.expectedPayoffDate,
  };
  return { ...terms, interestDay: v.interestDay ?? defaultInterestDay(terms) };
}

/** Nuevo préstamo. Sin cuenta, es un préstamo que ya existía: el monto entra como saldo inicial. */
export const createLoanInput = z
  .object({
    direction: z.enum(LOAN_DIRECTIONS),
    counterparty: z.string().trim().min(1, "Escribe el nombre de la persona").max(60),
    name: optionalText(80),
    amount: positiveMoney,
    date: isoDate,
    accountId: optionalId,
    notes: optionalText(),
    ...termsFields,
  })
  .superRefine((v, ctx) => {
    const error = validateLoanTerms(termsFrom(v, v.date));
    if (error) ctx.addIssue({ code: "custom", path: [error.field], message: error.message });
  });
export type CreateLoanInput = z.input<typeof createLoanInput>;

/** Persona, nombre, notas y condiciones (la fecha y el monto del préstamo no cambian: se ajustan con movimientos). */
export const updateLoanInput = z.object({
  id: z.string(),
  counterparty: z.string().trim().min(1, "Escribe el nombre de la persona").max(60),
  name: z.string().trim().min(1, "Ponle un nombre").max(80),
  notes: optionalText(),
  ...termsFields,
});
export type UpdateLoanInput = z.input<typeof updateLoanInput>;

/** Un abono o prestar más: monto, fecha y la cuenta de donde sale o a donde llega el dinero. */
export const loanMovementInput = z.object({
  id: z.string(),
  amount: positiveMoney,
  date: isoDate,
  accountId: requiredId("Elige la cuenta"),
  note: optionalText(300),
});
export type LoanMovementInput = z.input<typeof loanMovementInput>;

/** "Dar por perdido" (me deben) o "Me la perdonaron" (debo): cierra lo que falte en esa fecha. */
export const writeOffLoanInput = z.object({ id: z.string(), date: isoDate, note: optionalText(300) });
export type WriteOffLoanInput = z.input<typeof writeOffLoanInput>;

/** Recordatorios de cobro y pago por Telegram: días antes de la fecha (0 = no enviar). */
export const loanReminderInput = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((v) => v === 0 || (LOAN_REMINDER_DAY_OPTIONS as readonly number[]).includes(v), "Elige una opción"),
});
