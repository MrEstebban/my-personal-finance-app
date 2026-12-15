import type { TransactionType } from "@/generated/prisma/enums";
import { diffDays, type IsoDate } from "@/lib/dates";
import { DAYS_PER_YEAR } from "@/lib/finance";
import { round2 } from "@/lib/money";
import { accountDelta, counterpartDelta } from "@/modules/transactions/domain/ledger";

/**
 * Matemática de los fondos de inversión colectiva (FIC).
 *
 * El extracto del fondo es la fuente de verdad del saldo. Cada snapshot
 * genera un YIELD (con signo) por la diferencia entre el saldo del extracto
 * y el saldo contable a esa fecha, de modo que el libro siempre cuadra.
 */

/** Movimiento del libro visto desde la cuenta del fondo. */
export type FundMovement = {
  id: string;
  date: IsoDate;
  type: TransactionType;
  amount: number;
  /** true si el fondo es la cuenta destino de una transferencia. */
  incoming: boolean;
  counterpartAmount: number | null;
};

/** Efecto de un movimiento sobre el saldo del fondo. */
export function movementDelta(m: FundMovement): number {
  return m.incoming ? counterpartDelta(m.amount, m.counterpartAmount) : accountDelta(m.type, m.amount);
}

/** Saldo contable al cierre de `date` (incluido). */
export function ledgerBalanceAt(
  opening: { balance: number; date: IsoDate },
  movements: FundMovement[],
  date: IsoDate,
  excludeIds: ReadonlySet<string> = new Set(),
): number {
  let balance = opening.date <= date ? opening.balance : 0;
  for (const m of movements) {
    if (m.date <= date && !excludeIds.has(m.id)) balance += movementDelta(m);
  }
  return round2(balance);
}

/** Rendimiento de un snapshot: saldo del extracto − saldo contable antes de su propio YIELD. */
export function snapshotYield(statementBalance: number, ledgerBefore: number): number {
  return round2(statementBalance - ledgerBefore);
}

/**
 * Recalcula el YIELD de TODOS los snapshots para que el libro cuadre con cada
 * extracto. `baseBalance` es el saldo contable a la fecha del snapshot SIN
 * contar ningún YIELD de snapshots (aportes, retiros, ajustes…).
 *
 * Como cada snapshot hereda los rendimientos de los anteriores:
 *   yield_i = (saldo_i − base_i) − (saldo_{i−1} − base_{i−1})
 * Así, editar o insertar un snapshot intermedio reajusta los siguientes.
 */
export function computeSnapshotYields<T extends { date: IsoDate; balance: number; baseBalance: number }>(
  snapshots: T[],
): (T & { yieldAmount: number })[] {
  const sorted = [...snapshots].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let accumulated = 0;
  return sorted.map((s) => {
    const yieldAmount = round2(s.balance - s.baseBalance - accumulated);
    accumulated = round2(accumulated + yieldAmount);
    return { ...s, yieldAmount };
  });
}

/**
 * Rentabilidad de un período entre dos extractos, descontando los aportes
 * netos (aportes − retiros) hechos en el período.
 *
 * Aproximación simple (Dietz modificado con flujos a mitad de período):
 *   ganancia = saldo_final − saldo_inicial − flujos_netos
 *   retorno  = ganancia / (saldo_inicial + flujos_netos / 2)
 * Basta para comparar fondos mes a mes; no es una TIR exacta.
 */
export function periodReturn(
  startBalance: number,
  endBalance: number,
  netFlows: number,
): { gain: number; returnPct: number | null } {
  const gain = round2(endBalance - startBalance - netFlows);
  const capital = startBalance + netFlows / 2;
  return { gain, returnPct: capital > 0 ? (gain / capital) * 100 : null };
}

/** E.A. implícita entre dos extractos ajustando por aportes netos. */
export function impliedEaBetween(
  start: { date: IsoDate; balance: number },
  end: { date: IsoDate; balance: number },
  netFlows: number,
): number | null {
  const days = diffDays(start.date, end.date);
  const { returnPct } = periodReturn(start.balance, end.balance, netFlows);
  if (days <= 0 || returnPct === null || returnPct <= -100) return null;
  return (Math.pow(1 + returnPct / 100, DAYS_PER_YEAR / days) - 1) * 100;
}

/**
 * Extractos con los que el libro ya no cuadra (saldo contable a su fecha ≠ saldo
 * del extracto). Pasa si, después de guardar un extracto, se registra o borra un
 * aporte/retiro con fecha anterior. Se corrige recalculando los rendimientos.
 * Tolerancia de 1 peso por redondeos.
 */
export function outOfSyncSnapshots(
  opening: { balance: number; date: IsoDate },
  movements: FundMovement[],
  snapshots: readonly { date: IsoDate; balance: number }[],
): IsoDate[] {
  return snapshots
    .filter((s) => Math.abs(ledgerBalanceAt(opening, movements, s.date) - s.balance) >= 1)
    .map((s) => s.date);
}

/** Costo estimado de la comisión de administración (sobre el saldo actual). */
export function feeCostEstimate(
  balance: number,
  annualFeePct: number | null,
): { yearly: number; monthly: number } | null {
  if (annualFeePct === null || balance <= 0) return null;
  const yearly = round2((balance * annualFeePct) / 100);
  return { yearly, monthly: round2(yearly / 12) };
}

/** Aportes netos al fondo (transferencias de entrada − salida) en (from, to]. */
export function netContributions(movements: FundMovement[], from: IsoDate, to: IsoDate): number {
  let net = 0;
  for (const m of movements) {
    if (m.type !== "TRANSFER" || m.date <= from || m.date > to) continue;
    net += movementDelta(m);
  }
  return round2(net);
}
