import "server-only";
import type { RiskProfile } from "@/generated/prisma/enums";
import { db, type Tx } from "@/lib/db";
import {
  addDays,
  addMonths,
  fromDbDate,
  minDate,
  monthKey,
  monthRange,
  todayIso,
  type IsoDate,
  type MonthKey,
} from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import { getAccount, listAccounts, type AccountSummary } from "@/modules/accounts/queries";
import { listAccountTransactions } from "@/modules/transactions/queries";
import {
  impliedEaBetween,
  ledgerBalanceAt,
  netContributions,
  outOfSyncSnapshots,
  periodReturn,
  type FundMovement,
} from "./domain/fund-math";

/** Movimientos del fondo (entradas y salidas) listos para el dominio. */
export async function loadFundMovements(
  client: Tx | typeof db,
  userId: string,
  fundId: string,
): Promise<FundMovement[]> {
  const grouped = await loadMovementsByFund(client, userId, [fundId]);
  return grouped.get(fundId) ?? [];
}

async function loadMovementsByFund(
  client: Tx | typeof db,
  userId: string,
  fundIds: string[],
): Promise<Map<string, FundMovement[]>> {
  const result = new Map<string, FundMovement[]>(fundIds.map((id) => [id, []]));
  if (!fundIds.length) return result;
  const rows = await client.transaction.findMany({
    where: { userId, OR: [{ accountId: { in: fundIds } }, { counterpartAccountId: { in: fundIds } }] },
    select: {
      id: true,
      date: true,
      type: true,
      amount: true,
      accountId: true,
      counterpartAccountId: true,
      counterpartAmount: true,
    },
  });
  for (const t of rows) {
    const base = {
      id: t.id,
      date: fromDbDate(t.date),
      type: t.type,
      amount: toNumber(t.amount),
      counterpartAmount: t.counterpartAmount === null ? null : toNumber(t.counterpartAmount),
    };
    result.get(t.accountId)?.push({ ...base, incoming: false });
    if (t.counterpartAccountId) result.get(t.counterpartAccountId)?.push({ ...base, incoming: true });
  }
  return result;
}

type SnapshotLite = { date: IsoDate; balance: number; rateEa: number | null };

/** E.A. del último extracto; si no la trae, la implícita entre los dos últimos. */
function latestRate(snapshots: SnapshotLite[], movements: FundMovement[]): number | null {
  const last = snapshots.at(-1);
  if (!last) return null;
  if (last.rateEa !== null) return last.rateEa;
  const prev = snapshots.at(-2);
  if (!prev) return null;
  return impliedEaBetween(prev, last, netContributions(movements, prev.date, last.date));
}

export type FundCardData = {
  id: string;
  name: string;
  fundName: string | null;
  notes: string | null;
  archived: boolean;
  currency: "COP" | "USD";
  institution: AccountSummary["institution"];
  riskProfile: RiskProfile;
  annualFeePct: number | null;
  balance: number;
  lastSnapshot: SnapshotLite | null;
  rateEa: number | null;
  yieldLast30d: number;
  totalYield: number;
  /** El libro no cuadra con algún extracto: hay que recalcular rendimientos. */
  outOfSync: boolean;
};

/** Fondos (activos por defecto) con su saldo contable, último extracto y rendimientos. */
export async function listFunds(userId: string, options: { includeArchived?: boolean } = {}): Promise<FundCardData[]> {
  const today = todayIso();
  const accounts = await listAccounts(userId, { types: ["FUND"], includeArchived: options.includeArchived });
  const ids = accounts.map((a) => a.id);
  if (!ids.length) return [];

  const [details, movementsByFund] = await Promise.all([
    db.fundDetails.findMany({
      where: { accountId: { in: ids } },
      include: { snapshots: { orderBy: { date: "asc" }, select: { date: true, balance: true, rateEa: true } } },
    }),
    loadMovementsByFund(db, userId, ids),
  ]);
  const detailsById = new Map(details.map((d) => [d.accountId, d]));
  const since = addDays(today, -30);

  return accounts.map((a) => {
    const d = detailsById.get(a.id);
    const movements = movementsByFund.get(a.id) ?? [];
    const snapshots: SnapshotLite[] = (d?.snapshots ?? []).map((s) => ({
      date: fromDbDate(s.date),
      balance: toNumber(s.balance),
      rateEa: s.rateEa === null ? null : toNumber(s.rateEa),
    }));
    const yields = movements.filter((m) => m.type === "YIELD" && m.date <= today);
    const opening = { balance: a.openingBalance, date: a.openingDate };
    return {
      id: a.id,
      name: a.name,
      fundName: d?.fundName ?? null,
      notes: a.notes,
      archived: a.archived,
      currency: a.currency,
      institution: a.institution,
      riskProfile: d?.riskProfile ?? "MODERATE",
      annualFeePct: d?.annualFeePct == null ? null : toNumber(d.annualFeePct),
      balance: a.balance,
      lastSnapshot: snapshots.at(-1) ?? null,
      rateEa: latestRate(snapshots, movements),
      yieldLast30d: round2(yields.filter((m) => m.date > since).reduce((s, m) => s + m.amount, 0)),
      totalYield: round2(yields.reduce((s, m) => s + m.amount, 0)),
      outOfSync: outOfSyncSnapshots(opening, movements, snapshots).length > 0,
    };
  });
}

/** Resumen de fondos para el dashboard y el patrimonio. */
export async function getFundsOverview(userId: string): Promise<{
  funds: {
    id: string;
    name: string;
    institution: string | null;
    balance: number;
    rateEa: number | null;
    lastSnapshotDate: string | null;
    yieldLast30d: number;
  }[];
  totalBalance: number;
}> {
  const funds = await listFunds(userId);
  return {
    funds: funds.map((f) => ({
      id: f.id,
      name: f.name,
      institution: f.institution?.name ?? null,
      balance: f.balance,
      rateEa: f.rateEa,
      lastSnapshotDate: f.lastSnapshot?.date ?? null,
      yieldLast30d: f.yieldLast30d,
    })),
    totalBalance: round2(funds.reduce((s, f) => s + f.balance, 0)),
  };
}

export type FundSnapshotRow = {
  id: string;
  date: IsoDate;
  balance: number;
  rateEa: number | null;
  accumulatedReturns: number | null;
  totalContributions: number | null;
  totalWithdrawals: number | null;
  /** YIELD generado por este extracto (0 si cuadraba). */
  yieldAmount: number;
  /** Aportes netos desde el extracto anterior. */
  netFlows: number | null;
  periodReturnPct: number | null;
  impliedEa: number | null;
};

const MAX_CHART_MONTHS = 60;

export async function getFundDetail(userId: string, fundId: string) {
  const account = await getAccount(userId, fundId);
  if (!account || account.type !== "FUND") return null;
  const [details, movements, transactions] = await Promise.all([
    db.fundDetails.findUnique({
      where: { accountId: fundId },
      include: {
        snapshots: { orderBy: { date: "asc" }, include: { yieldTransaction: { select: { amount: true } } } },
      },
    }),
    loadFundMovements(db, userId, fundId),
    listAccountTransactions(userId, fundId, 100),
  ]);
  if (!details) return null;

  const snapshots: FundSnapshotRow[] = [];
  for (const s of details.snapshots) {
    const prev = snapshots.at(-1);
    const date = fromDbDate(s.date);
    const balance = toNumber(s.balance);
    const netFlows = prev ? netContributions(movements, prev.date, date) : null;
    snapshots.push({
      id: s.id,
      date,
      balance,
      rateEa: s.rateEa === null ? null : toNumber(s.rateEa),
      accumulatedReturns: s.accumulatedReturns === null ? null : toNumber(s.accumulatedReturns),
      totalContributions: s.totalContributions === null ? null : toNumber(s.totalContributions),
      totalWithdrawals: s.totalWithdrawals === null ? null : toNumber(s.totalWithdrawals),
      yieldAmount: toNumber(s.yieldTransaction?.amount),
      netFlows,
      periodReturnPct: prev ? periodReturn(prev.balance, balance, netFlows ?? 0).returnPct : null,
      impliedEa: prev ? impliedEaBetween(prev, { date, balance }, netFlows ?? 0) : null,
    });
  }

  // Saldo contable a fin de cada mes (el mes actual, a hoy).
  const today = todayIso();
  const opening = { balance: account.openingBalance, date: account.openingDate };
  const firstDate = [account.openingDate, ...movements.map((m) => m.date)].sort()[0];
  let start: MonthKey = monthKey(firstDate);
  const end = monthKey(today);
  if (start < addMonths(end, -(MAX_CHART_MONTHS - 1))) start = addMonths(end, -(MAX_CHART_MONTHS - 1));
  const balanceSeries: { label: MonthKey; balance: number }[] = [];
  for (let key = start; key <= end; key = addMonths(key, 1)) {
    balanceSeries.push({
      label: key,
      balance: ledgerBalanceAt(opening, movements, minDate(monthRange(key).to, today)),
    });
  }

  // Tasa E.A. por mes (último extracto del mes): la reportada o la implícita.
  const rateByMonth = new Map<MonthKey, number>();
  for (const s of snapshots) {
    const rate = s.rateEa ?? s.impliedEa;
    if (rate !== null) rateByMonth.set(monthKey(s.date), round2(rate));
  }
  const rateSeries = [...rateByMonth.entries()].map(([label, rateEa]) => ({ label, rateEa }));

  const latest = snapshots.at(-1) ?? null;
  return {
    account,
    fundName: details.fundName,
    riskProfile: details.riskProfile,
    annualFeePct: details.annualFeePct === null ? null : toNumber(details.annualFeePct),
    snapshots,
    latest,
    /** Fechas de extractos con los que el libro no cuadra (vacío = todo bien). */
    outOfSyncDates: outOfSyncSnapshots(opening, movements, snapshots),
    rateEa: latestRate(snapshots, movements),
    totalYield: round2(movements.filter((m) => m.type === "YIELD").reduce((s, m) => s + m.amount, 0)),
    balanceSeries,
    rateSeries,
    transactions,
  };
}

export type FundDetail = NonNullable<Awaited<ReturnType<typeof getFundDetail>>>;

/** Fecha del último extracto registrado (para sugerir la siguiente). */
export function suggestSnapshotDate(lastSnapshotDate: IsoDate | null): IsoDate {
  const today = todayIso();
  const lastMonthEnd = monthRange(addMonths(monthKey(today), -1)).to;
  if (!lastSnapshotDate || lastSnapshotDate < lastMonthEnd) return lastMonthEnd;
  return today;
}
