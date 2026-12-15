import type { AccountType } from "@/generated/prisma/enums";
import type { IsoDate, MonthKey } from "@/lib/dates";
import { round2, type CurrencyCode } from "@/lib/money";
import {
  conversionDate,
  rateAsOf,
  toCop,
  type Rate,
} from "@/modules/fx/domain/convert";

/**
 * Patrimonio al cierre de cada mes (en COP). Saldo de cada cuenta = saldo
 * inicial (si ya estaba abierta) + movimientos acumulados hasta ese mes; en las
 * cuentas de inversión se suma el valor de las posiciones a esa fecha. USD con la
 * TRM vigente al cierre del mes. Las cajitas van con su saldo registrado (el
 * estimado diario solo se calcula para hoy).
 */

export type HistoryAccount = {
  id: string;
  type: AccountType;
  currency: CurrencyCode;
  openingBalance: number;
  openingDate: IsoDate;
};

export type NetWorthPoint = {
  month: MonthKey;
  /** Fecha del corte: último día del mes, u hoy en el mes en curso. */
  date: IsoDate;
  total: number;
  byType: Partial<Record<AccountType, number>>;
  /** Ese mes había saldo en USD sin TRM registrada (no se incluyó). */
  missingRate: boolean;
};

export function buildNetWorthHistory({
  accounts,
  monthlyDeltas,
  positions,
  rates,
  months,
  today,
}: {
  accounts: HistoryAccount[];
  monthlyDeltas: { accountId: string; month: MonthKey; delta: number }[];
  /** fecha de corte → (cuenta → valor de las posiciones en su moneda). */
  positions: Map<IsoDate, Map<string, number>>;
  rates: Rate[];
  months: MonthKey[];
  today: IsoDate;
}): NetWorthPoint[] {
  if (!months.length) return [];
  const first = months[0];
  // Movimiento acumulado por cuenta: lo anterior al primer mes es la base; luego mes a mes.
  const base = new Map<string, number>();
  const byMonth = new Map<string, number>(); // "cuenta|mes" → delta
  for (const d of monthlyDeltas) {
    if (d.month < first)
      base.set(d.accountId, (base.get(d.accountId) ?? 0) + d.delta);
    else
      byMonth.set(
        `${d.accountId}|${d.month}`,
        (byMonth.get(`${d.accountId}|${d.month}`) ?? 0) + d.delta,
      );
  }

  const running = new Map(accounts.map((a) => [a.id, base.get(a.id) ?? 0]));
  return months.map((month) => {
    const date = conversionDate(month, today);
    const usdRate = rateAsOf(rates, date);
    const values = positions.get(date);
    const byType: Partial<Record<AccountType, number>> = {};
    let total = 0;
    let missingRate = false;
    for (const a of accounts) {
      const cumulative =
        (running.get(a.id) ?? 0) + (byMonth.get(`${a.id}|${month}`) ?? 0);
      running.set(a.id, cumulative);
      const opening = a.openingDate <= date ? a.openingBalance : 0;
      const value =
        opening +
        cumulative +
        (a.type === "BROKERAGE" ? (values?.get(a.id) ?? 0) : 0);
      if (Math.abs(value) < 0.005) continue;
      const cop = toCop(value, a.currency, usdRate);
      if (cop === null) {
        missingRate = true;
        continue;
      }
      total += cop;
      byType[a.type] = (byType[a.type] ?? 0) + cop;
    }
    for (const type of Object.keys(byType) as AccountType[])
      byType[type] = round2(byType[type]!);
    return { month, date, total: round2(total), byType, missingRate };
  });
}
