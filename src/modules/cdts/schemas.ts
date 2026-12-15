import { z } from "zod";
import { isoDate, money, optionalId, optionalText, positiveMoney, ratePct, requiredId } from "@/lib/validation";

const cdtFields = {
  institutionId: requiredId("Elige la entidad"),
  /** Opcional: por defecto "CDT Bancolombia · 180 días". */
  name: optionalText(80),
  principal: positiveMoney,
  startDate: isoDate,
  termDays: z.coerce
    .number({ error: "Plazo inválido" })
    .int("El plazo es en días enteros")
    .min(1, "El plazo debe ser de al menos 1 día")
    .max(3650, "El plazo máximo es de 10 años"),
  rateEa: ratePct.min(0, "La tasa no puede ser negativa").max(100, "Revisa la tasa (máx. 100 %)"),
  interestPayment: z.enum(["AT_MATURITY", "MONTHLY", "QUARTERLY", "SEMIANNUAL"]).default("AT_MATURITY"),
  withholdingPct: z.coerce.number({ error: "Porcentaje inválido" }).min(0).max(100).default(4),
  certificateNumber: optionalText(60),
  autoRenew: z.boolean().default(false),
  notes: optionalText(),
};

export const createCdtInput = z.object({
  ...cdtFields,
  /** Si se indica, el dinero sale de esta cuenta (TRANSFER); si no, el CDT abre con saldo = principal. */
  fundingAccountId: optionalId,
});
export type CreateCdtInput = z.input<typeof createCdtInput>;

export const updateCdtInput = z.object({ id: z.string(), ...cdtFields });
export type UpdateCdtInput = z.input<typeof updateCdtInput>;

export const liquidateCdtInput = z
  .object({
    cdtId: z.string(),
    destinationAccountId: requiredId("Elige a dónde llega el dinero"),
    date: isoDate,
    grossInterest: money.min(0, "Los intereses no pueden ser negativos"),
    withholding: money.min(0, "La retención no puede ser negativa"),
  })
  .refine((v) => v.withholding <= v.grossInterest, {
    path: ["withholding"],
    message: "La retención no puede superar los intereses",
  });
export type LiquidateCdtInput = z.input<typeof liquidateCdtInput>;

/** Pago periódico de intereses (CDT con pago mensual, trimestral o semestral). */
export const cdtInterestPaymentInput = z
  .object({
    cdtId: z.string(),
    destinationAccountId: requiredId("Elige a dónde llegan los intereses"),
    date: isoDate,
    grossInterest: positiveMoney,
    withholding: money.min(0, "La retención no puede ser negativa"),
  })
  .refine((v) => v.withholding <= v.grossInterest, {
    path: ["withholding"],
    message: "La retención no puede superar los intereses",
  });
export type CdtInterestPaymentInput = z.input<typeof cdtInterestPaymentInput>;

export const revertCdtInterestPaymentInput = z.object({ cdtId: z.string(), date: isoDate });

export const renewCdtInput = z.object({
  ...cdtFields,
  previousCdtId: z.string(),
  fundingAccountId: requiredId("Elige la cuenta de origen"),
});
export type RenewCdtInput = z.input<typeof renewCdtInput>;
