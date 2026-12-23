import { round2 } from "@/lib/money";

/**
 * Rentabilidad comparada de los productos de ahorro e inversión de renta fija:
 * cajitas, CDTs y fondos, y los préstamos con interés que me deben (paso 19.6).
 * La E.A. de cada uno significa algo distinto (cajita: la tasa vigente; CDT: la
 * pactada; fondo: la del último extracto; préstamo: su tasa mensual llevada a
 * E.A.), pero son comparables como "cuánto rinde al año".
 */

export type ProductKind = "POCKET" | "CDT" | "FUND" | "LOAN";

export const PRODUCT_KIND_LABELS: Record<ProductKind, string> = {
  POCKET: "Cajitas",
  CDT: "CDTs",
  FUND: "Fondos",
  LOAN: "Préstamos",
};
export const PRODUCT_KINDS: ProductKind[] = ["POCKET", "CDT", "FUND", "LOAN"];

export type ProductYield = {
  id: string;
  name: string;
  kind: ProductKind;
  institution: string | null;
  /** Activo (no liquidado ni archivado). */
  active: boolean;
  balance: number;
  rateEa: number | null;
  /** Rendimientos registrados netos (rendimientos − impuestos − comisiones). */
  registeredYield: number;
  /** Causado aún sin registrar (cajitas: estimado; CDTs: interés bruto a hoy). */
  pendingYield: number;
};

export type KindSummary = {
  kind: ProductKind;
  label: string;
  count: number;
  balance: number;
  /** E.A. promedio ponderada por saldo de los activos con tasa; null si no hay. */
  weightedRate: number | null;
  registeredYield: number;
  pendingYield: number;
};

/** Promedio de las tasas ponderado por saldo (solo saldos positivos con tasa). */
export function weightedRate(products: Pick<ProductYield, "balance" | "rateEa">[]): number | null {
  const rated = products.filter((p) => p.rateEa !== null && p.balance > 0);
  const base = rated.reduce((s, p) => s + p.balance, 0);
  if (base <= 0) return null;
  return Math.round((rated.reduce((s, p) => s + p.balance * (p.rateEa ?? 0), 0) / base) * 100) / 100;
}

export function summarizeProductYields(products: ProductYield[]): {
  /** Activos de mayor a menor E.A. (sin tasa al final). */
  active: ProductYield[];
  /** Cerrados con rendimientos, de mayor a menor. */
  closed: ProductYield[];
  byKind: KindSummary[];
  totals: {
    balance: number;
    weightedRate: number | null;
    registeredYield: number;
    pendingYield: number;
  };
} {
  const active = products
    .filter((p) => p.active)
    .sort((a, b) => (b.rateEa ?? -Infinity) - (a.rateEa ?? -Infinity) || b.balance - a.balance);
  const closed = products
    .filter((p) => !p.active && p.registeredYield !== 0)
    .sort((a, b) => b.registeredYield - a.registeredYield);
  const sum = (items: ProductYield[], pick: (p: ProductYield) => number) =>
    round2(items.reduce((s, p) => s + pick(p), 0));

  // Los préstamos solo aparecen si hay alguno con interés (no todos prestan con interés).
  const kinds = PRODUCT_KINDS.filter((kind) => kind !== "LOAN" || products.some((p) => p.kind === "LOAN"));
  const byKind = kinds.map((kind): KindSummary => {
    const all = products.filter((p) => p.kind === kind);
    const live = all.filter((p) => p.active);
    return {
      kind,
      label: PRODUCT_KIND_LABELS[kind],
      count: live.length,
      balance: sum(live, (p) => p.balance),
      weightedRate: weightedRate(live),
      // Los rendimientos acumulados incluyen los de productos ya cerrados.
      registeredYield: sum(all, (p) => p.registeredYield),
      pendingYield: sum(live, (p) => p.pendingYield),
    };
  });

  return {
    active,
    closed,
    byKind,
    totals: {
      balance: sum(active, (p) => p.balance),
      weightedRate: weightedRate(active),
      registeredYield: sum(products, (p) => p.registeredYield),
      pendingYield: sum(active, (p) => p.pendingYield),
    },
  };
}
