import type { AccountType } from "@/generated/prisma/enums";
import { round2, type CurrencyCode } from "@/lib/money";
import { toCop } from "@/modules/fx/domain/convert";

/**
 * Patrimonio en COP. Cada cuenta aporta su valor en su moneda (saldo contable;
 * en cajitas el estimado de hoy; en inversiones efectivo + posiciones) y se
 * convierte con la TRM vigente. Sin TRM, lo que está en USD se omite y se avisa.
 *
 * Las tarjetas de crédito (D-27) y los préstamos que debo (D-31) son **pasivos**: restan del total y se reportan aparte
 * en `liabilities`; no entran en la distribución por entidad (si no, la deuda de una tarjeta "achicaría" el saldo del
 * banco). En la distribución por tipo quedan con valor negativo, para que el historial por tipo cuadre con el total.
 * Los préstamos que me deben son un activo más.
 */

/** Tipos de cuenta que son deudas. */
export const LIABILITY_TYPES: readonly AccountType[] = ["CREDIT_CARD", "LOAN_PAYABLE"];

export type NetWorthItem = {
  accountId: string;
  type: AccountType;
  currency: CurrencyCode;
  institution: { id: string; name: string; color: string | null } | null;
  /** Valor en la moneda de la cuenta. */
  value: number;
};

export type NetWorthSlice = {
  key: string;
  name: string;
  color: string | null;
  value: number;
  pct: number;
};

export type NetWorth = {
  /** Total en COP de lo que se pudo convertir. */
  total: number;
  /** Suma de los tipos con valor positivo: base de los porcentajes (un saldo negativo no "reparte" patrimonio). */
  assets: number;
  byType: (NetWorthSlice & { type: AccountType })[];
  byInstitution: NetWorthSlice[];
  /** Lo que se debe (en COP, positivo): saldo negativo de las tarjetas de crédito y de los préstamos que debo; un saldo a favor lo reduce. */
  liabilities: number;
  missingRate: boolean;
};

const pct = (value: number, base: number) => (base > 0 ? Math.round((value / base) * 1000) / 10 : 0);

export function buildNetWorth(
  items: NetWorthItem[],
  usdRate: number | null,
  typeLabels: Record<AccountType, string>,
): NetWorth {
  let missingRate = false;
  const byType = new Map<AccountType, number>();
  const byInstitution = new Map<string, { name: string; color: string | null; value: number }>();
  let total = 0;
  let liabilities = 0;
  for (const item of items) {
    if (item.value === 0) continue;
    const cop = toCop(item.value, item.currency, usdRate);
    if (cop === null) {
      missingRate = true;
      continue;
    }
    total += cop;
    byType.set(item.type, (byType.get(item.type) ?? 0) + cop);
    if (LIABILITY_TYPES.includes(item.type)) {
      liabilities -= cop;
      continue;
    }
    // Lo que me deben otras personas no está en ninguna entidad: va en su propio grupo, no en "Sin entidad".
    const lent = item.type === "LOAN_RECEIVABLE";
    const key = lent ? "loans" : (item.institution?.id ?? "none");
    const current = byInstitution.get(key) ?? {
      name: lent ? "Préstamos que me deben" : (item.institution?.name ?? "Sin entidad"),
      color: lent ? null : (item.institution?.color ?? null),
      value: 0,
    };
    current.value += cop;
    byInstitution.set(key, current);
  }

  // Los porcentajes se calculan sobre lo positivo: un saldo negativo no "reparte" patrimonio.
  const positive = (values: number[]) => values.filter((v) => v > 0).reduce((s, v) => s + v, 0);
  const assets = round2(positive([...byType.values()]));
  const institutionBase = positive([...byInstitution.values()].map((i) => i.value));

  return {
    total: round2(total),
    assets,
    liabilities: round2(liabilities),
    missingRate,
    byType: [...byType.entries()]
      .map(([type, value]) => ({
        key: type,
        type,
        name: typeLabels[type],
        color: null,
        value: round2(value),
        pct: pct(value, assets),
      }))
      .sort((a, b) => b.value - a.value),
    byInstitution: [...byInstitution.entries()]
      .map(([key, i]) => ({
        key,
        name: i.name,
        color: i.color,
        value: round2(i.value),
        pct: pct(i.value, institutionBase),
      }))
      .sort((a, b) => b.value - a.value),
  };
}
