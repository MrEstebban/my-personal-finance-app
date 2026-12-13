import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { toDbDate } from "@/lib/dates";
import type { exchangeRateInput } from "./schemas";

/** Crea o reemplaza la TRM de una fecha. */
export async function upsertExchangeRate(userId: string, input: z.output<typeof exchangeRateInput>) {
  const date = toDbDate(input.date);
  await db.exchangeRate.upsert({
    where: { userId_currency_date: { userId, currency: input.currency, date } },
    create: { userId, currency: input.currency, date, rate: input.rate },
    update: { rate: input.rate },
  });
}

export async function deleteExchangeRate(userId: string, id: string) {
  const deleted = await db.exchangeRate.deleteMany({ where: { id, userId } });
  if (!deleted.count) throw new UserError("La TRM no existe");
}
