import { z } from "zod";
import { isoDate, money, optionalId, optionalText, positiveMoney } from "@/lib/validation";

export const RISK_PROFILES = ["CONSERVATIVE", "MODERATE", "AGGRESSIVE"] as const;
export type RiskProfileValue = (typeof RISK_PROFILES)[number];

export const RISK_PROFILE_LABELS: Record<RiskProfileValue, string> = {
  CONSERVATIVE: "Conservador",
  MODERATE: "Moderado",
  AGGRESSIVE: "Agresivo",
};

const feePct = z.coerce
  .number({ error: "Comisión inválida" })
  .min(0, "No puede ser negativa")
  .max(20, "Revisa la comisión");

const fundFields = {
  name: z.string().trim().min(1, "Ponle un nombre").max(80),
  institutionId: optionalId,
  fundName: optionalText(120),
  riskProfile: z.enum(RISK_PROFILES).default("MODERATE"),
  annualFeePct: feePct.nullish().transform((v) => v ?? null),
  notes: optionalText(),
};

/**
 * Crear un fondo. El dinero inicial entra de dos formas:
 *  - "balance": ya existía; se registra como saldo inicial a una fecha.
 *  - "transfer": se fondea ahora desde otra cuenta (TRANSFER).
 */
export const fundInput = z
  .object({
    ...fundFields,
    openingMode: z.enum(["balance", "transfer"]).default("balance"),
    openingBalance: money.min(0, "No puede ser negativo").default(0),
    openingDate: isoDate,
    fundingAccountId: optionalId,
    fundingAmount: positiveMoney.nullish().transform((v) => v ?? null),
  })
  .superRefine((v, ctx) => {
    if (v.openingMode !== "transfer") return;
    if (!v.fundingAccountId)
      ctx.addIssue({ code: "custom", path: ["fundingAccountId"], message: "Elige la cuenta de origen" });
    if (!v.fundingAmount) ctx.addIssue({ code: "custom", path: ["fundingAmount"], message: "Escribe el monto" });
  });
export type FundInput = z.input<typeof fundInput>;

export const updateFundInput = z.object({ id: z.string(), ...fundFields });
export type UpdateFundInput = z.input<typeof updateFundInput>;

const optionalMoney = money.nullish().transform((v) => v ?? null);

/** Campos del extracto mensual del fondo. */
export const fundSnapshotInput = z.object({
  fundId: z.string().min(1),
  date: isoDate,
  balance: money.min(0, "El saldo no puede ser negativo"),
  rateEa: z.coerce
    .number({ error: "Tasa inválida" })
    .min(-100)
    .max(1000)
    .nullish()
    .transform((v) => v ?? null),
  accumulatedReturns: optionalMoney,
  totalContributions: optionalMoney,
  totalWithdrawals: optionalMoney,
  /** Fecha original si se está editando un snapshot (permite cambiarle la fecha). */
  originalDate: isoDate.nullish().transform((v) => v ?? null),
});
export type FundSnapshotInput = z.input<typeof fundSnapshotInput>;

export const deleteSnapshotInput = z.object({ snapshotId: z.string() });
