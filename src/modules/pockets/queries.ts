import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { fromDbDate, monthKey, todayIso, type IsoDate } from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import { accountDelta, counterpartDelta } from "@/modules/transactions/domain/ledger";
import { estimatePocket, rateOn, type PocketMovement } from "./domain/estimate";
import { goalProgress, type GoalProgress } from "./domain/goal";
import { monthlyBalanceSeries, monthlyRateSeries } from "./domain/series";

export type PocketRateRow = { id: string; effectiveFrom: IsoDate; rateEa: number };

export type PocketSummary = {
  id: string;
  name: string;
  notes: string | null;
  archived: boolean;
  currency: "COP" | "USD";
  openingBalance: number;
  openingDate: IsoDate;
  institution: { id: string; name: string; color: string | null } | null;
  parentAccount: { id: string; name: string } | null;
  /** Saldo contable hoy (lo registrado). */
  balance: number;
  /** Saldo + rendimientos causados estimados desde la línea base. */
  estimatedBalance: number;
  accruedYield: number;
  /** Último rendimiento registrado (o apertura): desde aquí corre la estimación. */
  baselineDate: IsoDate;
  rateEa: number | null;
  /** Historial de tasas, de la más reciente a la más antigua. */
  rates: PocketRateRow[];
  goalAmount: number | null;
  goalDate: IsoDate | null;
  goal: GoalProgress | null;
  transactionCount: number;
};

const pocketInclude = {
  institution: { select: { id: true, name: true, color: true } },
  parentAccount: { select: { id: true, name: true } },
  pocket: { include: { rates: { orderBy: { effectiveFrom: "desc" } } } },
} satisfies Prisma.AccountInclude;

/** Carga cajitas con su libro (movimientos con signo) y calcula la estimación. */
async function loadPockets(userId: string, where: Prisma.AccountWhereInput, today: IsoDate) {
  const accounts = await db.account.findMany({
    where: { userId, type: "POCKET", ...where },
    include: pocketInclude,
    orderBy: [{ archived: "asc" }, { name: "asc" }],
  });
  if (!accounts.length) return [];
  const ids = accounts.map((a) => a.id);
  const txs = await db.transaction.findMany({
    where: { userId, OR: [{ accountId: { in: ids } }, { counterpartAccountId: { in: ids } }] },
    select: {
      date: true,
      type: true,
      amount: true,
      accountId: true,
      counterpartAccountId: true,
      counterpartAmount: true,
    },
    orderBy: { date: "asc" },
  });

  const movements = new Map<string, PocketMovement[]>(ids.map((id) => [id, []]));
  const counts = new Map<string, number>();
  for (const t of txs) {
    const date = fromDbDate(t.date);
    const amount = toNumber(t.amount);
    if (movements.has(t.accountId)) {
      movements.get(t.accountId)!.push({ date, delta: accountDelta(t.type, amount), isYield: t.type === "YIELD" });
      counts.set(t.accountId, (counts.get(t.accountId) ?? 0) + 1);
    }
    if (t.counterpartAccountId && movements.has(t.counterpartAccountId)) {
      const delta = counterpartDelta(amount, t.counterpartAmount === null ? null : toNumber(t.counterpartAmount));
      movements.get(t.counterpartAccountId)!.push({ date, delta, isYield: false });
      counts.set(t.counterpartAccountId, (counts.get(t.counterpartAccountId) ?? 0) + 1);
    }
  }

  return accounts.map((a) => {
    const rates: PocketRateRow[] = (a.pocket?.rates ?? []).map((r) => ({
      id: r.id,
      effectiveFrom: fromDbDate(r.effectiveFrom),
      rateEa: toNumber(r.rateEa),
    }));
    const openingDate = fromDbDate(a.openingDate);
    const openingBalance = toNumber(a.openingBalance);
    const own = movements.get(a.id) ?? [];
    const estimate = estimatePocket({ openingDate, openingBalance, movements: own, rates, today });
    const goalAmount = a.pocket?.goalAmount ? toNumber(a.pocket.goalAmount) : null;
    const goalDate = a.pocket?.goalDate ? fromDbDate(a.pocket.goalDate) : null;
    const summary: PocketSummary = {
      id: a.id,
      name: a.name,
      notes: a.notes,
      archived: a.archived,
      currency: a.currency,
      openingBalance,
      openingDate,
      institution: a.institution,
      parentAccount: a.parentAccount,
      balance: estimate.balance,
      estimatedBalance: estimate.estimatedBalance,
      accruedYield: estimate.accruedYield,
      baselineDate: estimate.baselineDate,
      rateEa: rateOn(rates, today),
      rates,
      goalAmount,
      goalDate,
      goal: goalProgress({ balance: estimate.balance, goalAmount, goalDate, today }),
      transactionCount: counts.get(a.id) ?? 0,
    };
    return { summary, movements: own };
  });
}

export async function listPockets(
  userId: string,
  options: { includeArchived?: boolean } = {},
): Promise<PocketSummary[]> {
  const rows = await loadPockets(userId, options.includeArchived ? {} : { archived: false }, todayIso());
  return rows.map((r) => r.summary);
}

/**
 * Resumen de cajitas para el tablero (solo activas).
 * `estimatedBalance` = saldo registrado + rendimientos causados estimados.
 */
export async function getPocketsOverview(userId: string): Promise<{
  pockets: {
    id: string;
    name: string;
    institution: string | null;
    balance: number;
    estimatedBalance: number;
    accruedYield: number;
    rateEa: number | null;
    goalAmount: number | null;
    goalDate: string | null;
    progressPct: number | null;
  }[];
  totalBalance: number;
  totalEstimated: number;
}> {
  const pockets = await listPockets(userId);
  return {
    pockets: pockets.map((p) => ({
      id: p.id,
      name: p.name,
      institution: p.institution?.name ?? null,
      balance: p.balance,
      estimatedBalance: p.estimatedBalance,
      accruedYield: p.accruedYield,
      rateEa: p.rateEa,
      goalAmount: p.goalAmount,
      goalDate: p.goalDate,
      progressPct: p.goal?.pct ?? null,
    })),
    totalBalance: round2(pockets.reduce((s, p) => s + p.balance, 0)),
    totalEstimated: round2(pockets.reduce((s, p) => s + p.estimatedBalance, 0)),
  };
}

/** Detalle de una cajita: resumen, rendimientos registrados y series para gráficas. */
export async function getPocketDetail(userId: string, pocketId: string) {
  const today = todayIso();
  const [row] = await loadPockets(userId, { id: pocketId }, today);
  if (!row) return null;
  const { summary, movements } = row;
  const pastMovements = movements.filter((m) => m.date <= today);
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const yields = pastMovements.filter((m) => m.isYield);

  const monthly = new Map<string, number>();
  for (const m of pastMovements) monthly.set(monthKey(m.date), (monthly.get(monthKey(m.date)) ?? 0) + m.delta);
  const endMonth = monthKey(today);

  return {
    pocket: summary,
    yieldTotal: round2(yields.reduce((s, m) => s + m.delta, 0)),
    yieldThisYear: round2(yields.filter((m) => m.date >= yearStart).reduce((s, m) => s + m.delta, 0)),
    balanceSeries: monthlyBalanceSeries({
      openingDate: summary.openingDate,
      openingBalance: summary.openingDate <= today ? summary.openingBalance : 0,
      monthlyDeltas: [...monthly.entries()].map(([month, delta]) => ({ month, delta })),
      endMonth,
    }),
    rateSeries: monthlyRateSeries(summary.rates, endMonth, today),
  };
}

export type PocketDetail = NonNullable<Awaited<ReturnType<typeof getPocketDetail>>>;
