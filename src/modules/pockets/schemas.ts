import { z } from "zod";
import { isoDate, money, optionalId, optionalText, positiveMoney, ratePct } from "@/lib/validation";

const rateEa = ratePct.min(0, "La tasa no puede ser negativa").max(100, "Revisa la tasa (máx. 100 %)");
const goalAmount = positiveMoney.nullish().transform((v) => v ?? null);
const goalDate = isoDate
  .nullish()
  .or(z.literal(""))
  .transform((v) => (v ? v : null));

const pocketFields = {
  name: z.string().trim().min(1, "Ponle un nombre").max(80),
  institutionId: optionalId,
  /** Cuenta "madre" donde vive la cajita (ej. la cuenta Nu). */
  parentAccountId: optionalId,
  goalAmount,
  goalDate,
  notes: optionalText(),
};

export const createPocketInput = z
  .object({
    ...pocketFields,
    openingDate: isoDate,
    rateEa,
    rateFrom: isoDate,
    /** "balance": el dinero ya estaba ahí; "transfer": se mueve desde otra cuenta. */
    openingMode: z.enum(["balance", "transfer"]).default("balance"),
    openingBalance: money.min(0, "El saldo no puede ser negativo").default(0),
    fundingAccountId: optionalId,
    fundingAmount: positiveMoney.nullish().transform((v) => v ?? null),
  })
  .superRefine((v, ctx) => {
    if (v.openingMode !== "transfer") return;
    if (!v.fundingAccountId)
      ctx.addIssue({ code: "custom", path: ["fundingAccountId"], message: "Elige la cuenta de origen" });
    if (!v.fundingAmount)
      ctx.addIssue({ code: "custom", path: ["fundingAmount"], message: "Escribe el monto a mover" });
  });
export type CreatePocketInput = z.input<typeof createPocketInput>;

export const updatePocketInput = z.object({
  id: z.string(),
  ...pocketFields,
  openingBalance: money.min(0, "El saldo no puede ser negativo").default(0),
  openingDate: isoDate,
});
export type UpdatePocketInput = z.input<typeof updatePocketInput>;

export const addPocketRateInput = z.object({
  pocketId: z.string(),
  effectiveFrom: isoDate,
  rateEa,
});
export type AddPocketRateInput = z.input<typeof addPocketRateInput>;

export const registerPocketYieldInput = z.object({
  pocketId: z.string(),
  amount: money.refine((v) => v !== 0, "El monto no puede ser 0"),
  date: isoDate,
  note: optionalText(300),
});
export type RegisterPocketYieldInput = z.input<typeof registerPocketYieldInput>;
