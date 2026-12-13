import "server-only";
import { db } from "@/lib/db";
import { fromDbDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";

/**
 * TRM vigente en `date` (por defecto hoy): la última registrada ≤ fecha.
 * COP → 1. Si no hay ninguna registrada → null (la UI debe pedir la TRM).
 */
export async function getRateAsOf(
  userId: string,
  currency: "COP" | "USD",
  date: string = todayIso(),
): Promise<number | null> {
  if (currency === "COP") return 1;
  const row = await db.exchangeRate.findFirst({
    where: { userId, currency, date: { lte: toDbDate(date) } },
    orderBy: { date: "desc" },
    select: { rate: true },
  });
  return row ? toNumber(row.rate) : null;
}

/** Todas las TRM de una moneda (para series históricas, con `rateAsOf` del dominio). */
export async function listRates(userId: string, currency: "USD" = "USD"): Promise<{ date: IsoDate; rate: number }[]> {
  const rows = await db.exchangeRate.findMany({ where: { userId, currency }, orderBy: { date: "asc" } });
  return rows.map((r) => ({ date: fromDbDate(r.date), rate: toNumber(r.rate) }));
}

/** Últimas TRM registradas (para la tarjeta de TRM). */
export async function listRecentRates(userId: string, take = 5) {
  const rows = await db.exchangeRate.findMany({
    where: { userId, currency: "USD" },
    orderBy: { date: "desc" },
    take,
  });
  return rows.map((r) => ({ id: r.id, date: fromDbDate(r.date), rate: toNumber(r.rate) }));
}
