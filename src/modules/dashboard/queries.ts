import "server-only";
import { db } from "@/lib/db";
import { round2, toNumber } from "@/lib/money";
import {
  fromDbDate,
  lastMonths,
  monthKey,
  monthRange,
  todayIso,
  toDbDate,
  type IsoDate,
  type MonthKey,
} from "@/lib/dates";
import { listAccounts, monthlyLedgerDeltas } from "@/modules/accounts/queries";
import { getCdtsOverview, listCdts } from "@/modules/cdts/queries";
import { listFunds } from "@/modules/funds/queries";
import { listRates } from "@/modules/fx/queries";
import { getPositionsValueByAccount, getPositionsValueSeries } from "@/modules/investments/queries";
import { listPockets } from "@/modules/pockets/queries";
import { ACCOUNT_TYPE_LABELS } from "@/modules/transactions/domain/ledger";
import { conversionDate, rateAsOf } from "@/modules/fx/domain/convert";
import { buildNetWorthHistory, type NetWorthPoint } from "./domain/net-worth-history";
import {
  buildCashflow,
  rankCategoryExpenses,
  type CategoryExpense,
  type CategoryRow,
  type FlowRow,
  type MonthlyFlow,
} from "./domain/cashflow";
import { buildNetWorth, type NetWorth, type NetWorthItem } from "./domain/net-worth";
import {
  categoryTotalsInCop,
  compareCategories,
  comparisonPeriods,
  type CategoryComparisonRow,
  type CategoryMonthRow,
  type CompareMode,
  type Period,
} from "./domain/compare";
import {
  monthsBetween,
  rangeDates,
  rankTopExpenses,
  summarizeCashflow,
  type ExpenseRow,
} from "./domain/cashflow-range";
import { summarizeProductYields, type ProductYield } from "./domain/product-yields";
import { cardSeries, monthlyByCard, monthlyDebt, type CardMonthRow } from "./domain/card-report";
import { monthlyLoanInterest, monthlyLoanOwed } from "./domain/loan-report";
import { eaFromMonthlyPct } from "@/lib/finance";
import type { LoanDirection } from "@/modules/loans/domain/ledger-events";
import { listLoans } from "@/modules/loans/queries";

/** Ingresos y gastos por mes y moneda (la moneda es la de la cuenta). */
async function flowRows(userId: string, from: MonthKey, to: MonthKey): Promise<FlowRow[]> {
  return db.$queryRaw<FlowRow[]>`
    SELECT to_char(t.date, 'YYYY-MM') AS month, t.type::text AS type, a.currency::text AS currency,
           SUM(t.amount)::float8 AS total
    FROM "Transaction" t
    JOIN "Account" a ON a.id = t."accountId"
    WHERE t."userId" = ${userId}
      AND t.type IN ('INCOME', 'EXPENSE')
      AND t.date BETWEEN ${toDbDate(monthRange(from).from)}::date AND ${toDbDate(monthRange(to).to)}::date
    GROUP BY 1, 2, 3`;
}

/**
 * Ingresos, gastos, neto y tasa de ahorro de los `count` meses que terminan en
 * `end` (incluido), del más antiguo al más reciente. Meses sin movimientos en 0.
 */
export async function getMonthlyCashflow(
  userId: string,
  { end = monthKey(todayIso()), count = 12 }: { end?: MonthKey; count?: number } = {},
): Promise<{ months: MonthlyFlow[]; missingRate: boolean }> {
  const months = lastMonths(end, count);
  const [rows, rates] = await Promise.all([
    flowRows(userId, months[0], months[months.length - 1]),
    listRates(userId, "USD"),
  ]);
  return buildCashflow(rows, months, rates, todayIso());
}

/** Resumen de un mes y del anterior (para comparar en los KPIs). */
export async function getMonthSummary(
  userId: string,
  month: MonthKey = monthKey(todayIso()),
): Promise<{
  current: MonthlyFlow;
  previous: MonthlyFlow;
  missingRate: boolean;
}> {
  const { months, missingRate } = await getMonthlyCashflow(userId, {
    end: month,
    count: 2,
  });
  return { previous: months[0], current: months[1], missingRate };
}

/** Gastos del mes por categoría en COP, de mayor a menor (para la dona del tablero). */
export async function getExpensesByCategory(
  userId: string,
  month: MonthKey = monthKey(todayIso()),
): Promise<{ items: CategoryExpense[]; total: number; missingRate: boolean }> {
  const { from, to } = monthRange(month);
  const [rows, categories, rates] = await Promise.all([
    db.$queryRaw<CategoryRow[]>`
      SELECT t."categoryId" AS "categoryId", a.currency::text AS currency, SUM(t.amount)::float8 AS total
      FROM "Transaction" t
      JOIN "Account" a ON a.id = t."accountId"
      WHERE t."userId" = ${userId}
        AND t.type = 'EXPENSE'
        AND t.date BETWEEN ${toDbDate(from)}::date AND ${toDbDate(to)}::date
      GROUP BY 1, 2`,
    // Incluye archivadas: sus gastos pasados siguen contando con su nombre.
    db.category.findMany({
      where: { userId },
      select: { id: true, name: true, color: true, icon: true },
    }),
    listRates(userId, "USD"),
  ]);
  const info = new Map(categories.map((c) => [c.id, { name: c.name, color: c.color, icon: c.icon }]));
  return rankCategoryExpenses(rows, info, rateAsOf(rates, conversionDate(month, todayIso())));
}

/**
 * Patrimonio de hoy en COP: saldo de todas las cuentas (también archivadas, por si
 * guardan algo), con el estimado de hoy en las cajitas y efectivo + posiciones en
 * las cuentas de inversión. USD con la TRM vigente hoy.
 */
export async function getNetWorth(userId: string): Promise<
  NetWorth & {
    usdRate: { rate: number; date: string } | null;
    /** Interés bruto causado de los CDTs activos: NO está en el total (se recibe al liquidar). */
    cdtAccruedInterest: number;
  }
> {
  const today = todayIso();
  const [accounts, pockets, positions, rates, cdts] = await Promise.all([
    listAccounts(userId, { includeArchived: true }),
    listPockets(userId, { includeArchived: true }),
    getPositionsValueByAccount(userId, today),
    listRates(userId, "USD"),
    getCdtsOverview(userId),
  ]);
  const estimates = new Map(pockets.map((p) => [p.id, p.estimatedBalance]));
  const items: NetWorthItem[] = accounts.map((a) => ({
    accountId: a.id,
    type: a.type,
    currency: a.currency,
    institution: a.institution,
    value:
      a.type === "POCKET"
        ? (estimates.get(a.id) ?? a.balance)
        : a.type === "BROKERAGE"
          ? a.balance + (positions.get(a.id) ?? 0)
          : a.balance,
  }));
  const usdPoint = rates.filter((r) => r.date <= today).at(-1) ?? null;
  return {
    ...buildNetWorth(items, usdPoint?.rate ?? null, ACCOUNT_TYPE_LABELS),
    usdRate: usdPoint,
    cdtAccruedInterest: cdts.accruedInterest,
  };
}

/**
 * Patrimonio al cierre de cada uno de los `count` meses que terminan en `end`
 * (del más antiguo al más reciente). El punto del mes en curso es exactamente
 * `getNetWorth` (con el estimado de las cajitas), para que cuadre con la tarjeta.
 */
export async function getNetWorthHistory(
  userId: string,
  { end = monthKey(todayIso()), count = 12 }: { end?: MonthKey; count?: number } = {},
): Promise<{ points: NetWorthPoint[]; missingRate: boolean }> {
  const today = todayIso();
  const current = monthKey(today);
  // Meses futuros no tienen cierre todavía.
  const months = lastMonths(end < current ? end : current, count);
  const dates = months.map((m) => conversionDate(m, today));
  const [accounts, deltas, positions, rates, now] = await Promise.all([
    listAccounts(userId, { includeArchived: true }),
    monthlyLedgerDeltas(userId),
    getPositionsValueSeries(userId, dates),
    listRates(userId, "USD"),
    months.at(-1) === current ? getNetWorth(userId) : Promise.resolve(null),
  ]);
  const points = buildNetWorthHistory({
    accounts: accounts.map((a) => ({
      id: a.id,
      type: a.type,
      currency: a.currency,
      openingBalance: a.openingBalance,
      openingDate: a.openingDate,
    })),
    monthlyDeltas: deltas,
    positions,
    rates,
    months,
    today,
  });
  if (now) {
    points[points.length - 1] = {
      month: current,
      date: today,
      total: now.total,
      byType: Object.fromEntries(now.byType.map((t) => [t.type, t.value])),
      missingRate: now.missingRate,
    };
  }
  return { points, missingRate: points.some((p) => p.missingRate) };
}

/** Totales por categoría, mes y moneda de un tipo (ingreso o gasto) en un rango. */
async function categoryMonthRows(
  userId: string,
  kind: "INCOME" | "EXPENSE",
  from: IsoDate,
  to: IsoDate,
): Promise<CategoryMonthRow[]> {
  return db.$queryRaw<CategoryMonthRow[]>`
    SELECT t."categoryId" AS "categoryId", to_char(t.date, 'YYYY-MM') AS month, a.currency::text AS currency,
           SUM(t.amount)::float8 AS total
    FROM "Transaction" t
    JOIN "Account" a ON a.id = t."accountId"
    WHERE t."userId" = ${userId}
      AND t.type::text = ${kind}
      AND t.date BETWEEN ${toDbDate(from)}::date AND ${toDbDate(to)}::date
    GROUP BY 1, 2, 3`;
}

/**
 * Gastos (o ingresos) por categoría: período elegido vs el anterior (mes vs mes o
 * año vs año). `period` es "AAAA-MM" o "AAAA" y debe estar validado (≤ hoy).
 */
export async function getCategoryComparison(
  userId: string,
  { kind, mode, period }: { kind: "INCOME" | "EXPENSE"; mode: CompareMode; period: string },
): Promise<{
  current: Period;
  previous: Period;
  rows: CategoryComparisonRow[];
  totals: {
    current: number;
    previous: number;
    diff: number;
    diffPct: number | null;
  };
  missingRate: boolean;
}> {
  const today = todayIso();
  const { current, previous } = comparisonPeriods(mode, period, today);
  const [currentRows, previousRows, categories, rates] = await Promise.all([
    categoryMonthRows(userId, kind, current.from, current.to),
    categoryMonthRows(userId, kind, previous.from, previous.to),
    db.category.findMany({
      where: { userId },
      select: { id: true, name: true, color: true, icon: true },
    }),
    listRates(userId, "USD"),
  ]);
  const a = categoryTotalsInCop(currentRows, rates, today);
  const b = categoryTotalsInCop(previousRows, rates, today);
  const info = new Map(categories.map((c) => [c.id, { name: c.name, color: c.color, icon: c.icon }]));
  return {
    current,
    previous,
    ...compareCategories(a.totals, b.totals, info),
    missingRate: a.missingRate || b.missingRate,
  };
}

/**
 * Rentabilidad de cajitas, CDTs, fondos y préstamos con interés que me deben (activos y
 * cerrados). Rendimientos registrados = YIELD − TAX − FEE de cada cuenta (en un CDT
 * liquidado: intereses menos retención; en un préstamo: los intereses causados). Todo en
 * COP (estos productos solo existen en pesos).
 */
export async function getProductYields(userId: string) {
  const [pockets, cdts, funds, loans, net] = await Promise.all([
    listPockets(userId, { includeArchived: true }),
    listCdts(userId),
    listFunds(userId, { includeArchived: true }),
    listLoans(userId, { includeArchived: true }),
    db.$queryRaw<{ accountId: string; net: number }[]>`
      SELECT t."accountId" AS "accountId",
             SUM(CASE WHEN t.type = 'YIELD' THEN t.amount ELSE -t.amount END)::float8 AS net
      FROM "Transaction" t
      JOIN "Account" a ON a.id = t."accountId"
      WHERE t."userId" = ${userId}
        AND a.type IN ('POCKET', 'CDT', 'FUND', 'LOAN_RECEIVABLE')
        AND t.type IN ('YIELD', 'TAX', 'FEE')
      GROUP BY 1`,
  ]);
  const registered = new Map(net.map((r) => [r.accountId, r.net]));
  const products: ProductYield[] = [
    ...pockets.map((p) => ({
      id: p.id,
      name: p.name,
      kind: "POCKET" as const,
      institution: p.institution?.name ?? null,
      active: !p.archived,
      balance: p.balance,
      rateEa: p.rateEa,
      registeredYield: registered.get(p.id) ?? 0,
      pendingYield: p.archived ? 0 : p.accruedYield,
    })),
    ...cdts.map((c) => ({
      id: c.id,
      name: c.name,
      kind: "CDT" as const,
      institution: c.institution?.name ?? null,
      active: c.status === "ACTIVE",
      balance: c.status === "ACTIVE" ? c.principal : 0,
      rateEa: c.rateEa,
      registeredYield: registered.get(c.id) ?? 0,
      pendingYield: c.status === "ACTIVE" ? c.accruedInterest : 0,
    })),
    ...funds.map((f) => ({
      id: f.id,
      name: f.name,
      kind: "FUND" as const,
      institution: f.institution?.name ?? null,
      active: !f.archived,
      balance: f.balance,
      rateEa: f.rateEa,
      registeredYield: registered.get(f.id) ?? 0,
      pendingYield: 0,
    })),
    // Préstamos que me deben con interés: rinden su tasa mensual (en E.A. para comparar) sobre lo que se debe.
    ...loans
      .filter((l) => l.direction === "RECEIVABLE" && l.terms.monthlyRatePct > 0)
      .map((l) => {
        const active = !l.archived && l.writtenOffAt === null && l.owed > 0;
        return {
          id: l.id,
          name: l.name,
          kind: "LOAN" as const,
          institution: l.counterparty,
          active,
          balance: active ? l.owed : 0,
          rateEa: round2(eaFromMonthlyPct(l.terms.monthlyRatePct)),
          registeredYield: registered.get(l.id) ?? 0,
          pendingYield: active ? l.unrecordedInterest : 0,
        };
      }),
  ];
  return summarizeProductYields(products);
}

export type ProductYields = Awaited<ReturnType<typeof getProductYields>>;

/**
 * Flujo de caja mensual de un rango (\`from\`..\`to\`, AAAA-MM) y sus gastos
 * individuales más grandes. USD con la TRM al cierre de cada mes.
 */
export async function getCashflowReport(
  userId: string,
  { from, to, limit = 10 }: { from: MonthKey; to: MonthKey; limit?: number },
) {
  const today = todayIso();
  const dates = rangeDates(from, to, today);
  const where = {
    userId,
    type: "EXPENSE" as const,
    date: { gte: toDbDate(dates.from), lte: toDbDate(dates.to) },
  };
  const select = {
    id: true,
    date: true,
    amount: true,
    note: true,
    category: { select: { name: true } },
    account: { select: { name: true, currency: true } },
  } as const;
  const [flow, copTop, usdAll, rates] = await Promise.all([
    getMonthlyCashflow(userId, { end: to, count: monthsBetween(from, to) + 1 }),
    // En pesos basta con los N más grandes; en USD se traen todos (suelen ser pocos) para ordenarlos ya convertidos.
    db.transaction.findMany({
      where: { ...where, account: { currency: "COP" } },
      orderBy: { amount: "desc" },
      take: limit,
      select,
    }),
    db.transaction.findMany({
      where: { ...where, account: { currency: "USD" } },
      select,
    }),
    listRates(userId, "USD"),
  ]);
  const summary = summarizeCashflow(flow.months);
  const rows: ExpenseRow[] = [...copTop, ...usdAll].map((t) => ({
    id: t.id,
    date: fromDbDate(t.date),
    amount: toNumber(t.amount),
    currency: t.account.currency,
    note: t.note,
    category: t.category?.name ?? null,
    account: t.account.name,
  }));
  const top = rankTopExpenses(rows, rates, today, summary.totals.expense, limit);
  return {
    ...summary,
    topExpenses: top.items,
    missingRate: flow.missingRate || top.missingRate,
  };
}

export type CashflowReport = Awaited<ReturnType<typeof getCashflowReport>>;

/** Totales por tarjeta, mes y moneda de un tipo de movimiento hecho con tarjeta, en un rango de fechas. */
async function cardMonthRows(
  userId: string,
  type: "EXPENSE" | "FEE",
  from: IsoDate,
  to: IsoDate,
): Promise<CardMonthRow[]> {
  return db.$queryRaw<CardMonthRow[]>`
    SELECT t."cardId" AS "cardId", to_char(t.date, 'YYYY-MM') AS month, a.currency::text AS currency,
           SUM(t.amount)::float8 AS total
    FROM "Transaction" t
    JOIN "Account" a ON a.id = t."accountId"
    WHERE t."userId" = ${userId}
      AND t."cardId" IS NOT NULL
      AND t.type::text = ${type}
      AND t.date BETWEEN ${toDbDate(from)}::date AND ${toDbDate(to)}::date
    GROUP BY 1, 2, 3`;
}

/**
 * Tarjetas en un rango de meses (`from`..`to`, AAAA-MM): gasto por tarjeta y mes, intereses y cuotas de manejo
 * (cargos del banco, aparte del gasto) y deuda de las tarjetas de crédito al cierre de cada mes. Cada tarjeta tiene
 * su lugar (y color) por orden de creación.
 */
export async function getCardsReport(userId: string, { from, to }: { from: MonthKey; to: MonthKey }) {
  const today = todayIso();
  const dates = rangeDates(from, to, today);
  const months = lastMonths(to, monthsBetween(from, to) + 1);
  const [cards, spendRows, feeRows, deltas, rates] = await Promise.all([
    db.card.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        kind: true,
        archived: true,
        accountId: true,
        account: { select: { openingBalance: true, openingDate: true } },
      },
    }),
    cardMonthRows(userId, "EXPENSE", dates.from, dates.to),
    cardMonthRows(userId, "FEE", dates.from, dates.to),
    monthlyLedgerDeltas(userId),
    listRates(userId, "USD"),
  ]);
  const { series, keyOf } = cardSeries(cards);
  const spend = monthlyByCard({ rows: spendRows, keyOf, months, rates, today });
  const fees = monthlyByCard({ rows: feeRows, keyOf, months, rates, today });
  const credit = cards.filter((c) => c.kind === "CREDIT");
  const debt = monthlyDebt({
    accounts: credit.map((c) => ({
      cardId: c.id,
      accountId: c.accountId,
      openingBalance: toNumber(c.account.openingBalance),
      openingDate: fromDbDate(c.account.openingDate),
    })),
    monthlyDeltas: deltas,
    keyOf,
    months,
    today,
  });
  const creditKeys = new Set(credit.map((c) => keyOf.get(c.id)));
  const sum = (points: { total: number }[]) => round2(points.reduce((s, p) => s + p.total, 0));
  return {
    hasCards: cards.length > 0,
    hasCreditCards: credit.length > 0,
    /** Series de gasto (todas las tarjetas) y de deuda (solo las de crédito), en el mismo orden y color. */
    series,
    creditSeries: series.filter((s) => creditKeys.has(s.key)),
    spend: spend.points,
    fees: fees.points,
    debt,
    totals: { spend: sum(spend.points), fees: sum(fees.points), debtNow: debt.at(-1)?.total ?? 0 },
    missingRate: spend.missingRate || fees.missingRate,
  };
}

export type CardsReport = Awaited<ReturnType<typeof getCardsReport>>;

/**
 * Préstamos en un rango de meses (`from`..`to`, AAAA-MM): intereses causados a mi favor (préstamos que me deben,
 * `YIELD`) y a mi cargo (préstamos que debo, `FEE`) por mes, y lo que me deben y lo que debo al cierre de cada mes.
 */
export async function getLoansReport(userId: string, { from, to }: { from: MonthKey; to: MonthKey }) {
  const today = todayIso();
  const dates = rangeDates(from, to, today);
  const months = lastMonths(to, monthsBetween(from, to) + 1);
  const [accounts, interestRows, deltas] = await Promise.all([
    db.account.findMany({
      where: { userId, type: { in: ["LOAN_RECEIVABLE", "LOAN_PAYABLE"] } },
      select: { id: true, type: true, openingBalance: true, openingDate: true },
    }),
    db.$queryRaw<{ month: MonthKey; type: string; total: number }[]>`
      SELECT to_char(t.date, 'YYYY-MM') AS month, a.type::text AS type, SUM(t.amount)::float8 AS total
      FROM "Transaction" t
      JOIN "Account" a ON a.id = t."accountId"
      WHERE t."userId" = ${userId}
        AND ((a.type = 'LOAN_RECEIVABLE' AND t.type = 'YIELD') OR (a.type = 'LOAN_PAYABLE' AND t.type = 'FEE'))
        AND t.date BETWEEN ${toDbDate(dates.from)}::date AND ${toDbDate(dates.to)}::date
      GROUP BY 1, 2`,
    monthlyLedgerDeltas(userId),
  ]);
  const direction = (type: string) => (type === "LOAN_RECEIVABLE" ? "RECEIVABLE" : "PAYABLE") as LoanDirection;
  const interest = monthlyLoanInterest(
    interestRows.map((r) => ({ month: r.month, direction: direction(r.type), total: r.total })),
    months,
  );
  const owed = monthlyLoanOwed({
    accounts: accounts.map((a) => ({
      accountId: a.id,
      direction: direction(a.type),
      openingBalance: toNumber(a.openingBalance),
      openingDate: fromDbDate(a.openingDate),
    })),
    monthlyDeltas: deltas,
    months,
    today,
  });
  const sum = (pick: (p: (typeof interest)[number]) => number) => round2(interest.reduce((s, p) => s + pick(p), 0));
  const last = owed.at(-1);
  return {
    hasLoans: accounts.length > 0,
    hasReceivable: accounts.some((a) => a.type === "LOAN_RECEIVABLE"),
    hasPayable: accounts.some((a) => a.type === "LOAN_PAYABLE"),
    interest,
    owed,
    totals: {
      earned: sum((p) => p.earned),
      paid: sum((p) => p.paid),
      receivableNow: last?.receivable ?? 0,
      payableNow: last?.payable ?? 0,
    },
  };
}

export type LoansReport = Awaited<ReturnType<typeof getLoansReport>>;

export type CategoryComparison = Awaited<ReturnType<typeof getCategoryComparison>>;

/**
 * ¿Hay algo que mostrar en los tableros? (algún ingreso o gasto, o alguna
 * cajita, CDT o fondo). Si no, la página muestra un único estado vacío.
 */
export async function hasDashboardData(userId: string): Promise<boolean> {
  const [flows, products] = await Promise.all([
    db.transaction.count({
      where: { userId, type: { in: ["INCOME", "EXPENSE"] } },
      take: 1,
    }),
    db.account.count({
      where: { userId, type: { in: ["POCKET", "CDT", "FUND", "LOAN_RECEIVABLE", "LOAN_PAYABLE"] } },
      take: 1,
    }),
  ]);
  return flows > 0 || products > 0;
}
