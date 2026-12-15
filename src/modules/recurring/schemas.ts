import { z } from "zod";
import {
  isoDate,
  optionalId,
  positiveMoney,
  requiredId,
} from "@/lib/validation";

export const RECURRING_FREQUENCIES = [
  "DAILY",
  "WEEKLY",
  "BIWEEKLY",
  "MONTHLY",
] as const;
export const RECURRING_TYPES = ["INCOME", "EXPENSE"] as const;

const ruleFields = z.object({
  name: z.string().trim().min(1, "Ponle un nombre (ej. Arriendo)").max(80),
  type: z.enum(RECURRING_TYPES, { error: "Elige si es ingreso o gasto" }),
  amount: positiveMoney,
  accountId: requiredId("Elige la cuenta"),
  categoryId: optionalId,
  frequency: z.enum(RECURRING_FREQUENCIES, {
    error: "Elige cada cuánto se repite",
  }),
  /** Próxima fecha en que se crea el movimiento (al crear: la primera). */
  nextDate: isoDate,
  endDate: isoDate.nullish().transform((v) => v ?? null),
});

const endAfterStart = (v: { nextDate: string; endDate: string | null }) =>
  !v.endDate || v.endDate >= v.nextDate;
const endAfterStartIssue = {
  path: ["endDate"],
  message: "La fecha final no puede ser anterior a la próxima fecha",
};

/** Ingreso o gasto que se repite (salario, arriendo, suscripciones). */
export const recurringRuleInput = ruleFields.refine(
  endAfterStart,
  endAfterStartIssue,
);
export type RecurringRuleInput = z.input<typeof recurringRuleInput>;

export const updateRecurringRuleInput = ruleFields
  .extend({ id: z.string() })
  .refine(endAfterStart, endAfterStartIssue);
export type UpdateRecurringRuleInput = z.input<typeof updateRecurringRuleInput>;

export const recurringRuleActiveInput = z.object({
  id: z.string(),
  active: z.boolean(),
});
