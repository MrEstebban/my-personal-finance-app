import { z } from "zod";
import { isoDate } from "@/lib/validation";

/** TRM manual: cuántos COP vale 1 USD en una fecha. */
export const exchangeRateInput = z.object({
  currency: z.literal("USD").default("USD"),
  date: isoDate,
  rate: z.coerce
    .number({ error: "TRM inválida" })
    .positive("La TRM debe ser mayor a 0")
    .max(100_000, "Revisa la TRM"),
});
export type ExchangeRateInput = z.input<typeof exchangeRateInput>;
