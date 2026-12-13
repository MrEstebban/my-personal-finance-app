import { z } from "zod";
import { hexColor, isoDate, money, optionalId, optionalText } from "@/lib/validation";

export const accountInput = z.object({
  type: z.enum(["BANK", "WALLET", "CASH"]),
  name: z.string().trim().min(1, "Ponle un nombre").max(80),
  institutionId: optionalId,
  currency: z.enum(["COP", "USD"]).default("COP"),
  openingBalance: money.default(0),
  openingDate: isoDate,
  color: hexColor,
  notes: optionalText(),
});
export type AccountInput = z.input<typeof accountInput>;

export const updateAccountInput = accountInput.omit({ type: true, currency: true }).extend({ id: z.string() });

export const adjustBalanceInput = z.object({
  accountId: z.string(),
  realBalance: money,
  date: isoDate,
  note: optionalText(),
});
export type AdjustBalanceInput = z.input<typeof adjustBalanceInput>;
