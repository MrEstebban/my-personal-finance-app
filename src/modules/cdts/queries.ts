import "server-only";
import type { CdtStatus, InterestPayment } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { addDays, diffDays, fromDbDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import { ledgerDeltas } from "@/modules/accounts/queries";
import {
  accruedInterestToDate,
  cdtProjection,
  cdtStatus,
  elapsedPct,
  nextInterestPayment,
  pendingAccruedInterest,
  type CdtDisplayStatus,
  type PeriodicInterest,
  type ScheduledInterestPayment,
} from "./domain/cdt";

/** Un pago periódico de intereses ya registrado. */
export type CdtInterestPaymentRow = {
  date: IsoDate;
  gross: number;
  withholding: number;
  net: number;
  destination: { id: string; name: string } | null;
};

export type CdtSummary = {
  id: string;
  name: string;
  notes: string | null;
  institution: { id: string; name: string; color: string | null } | null;
  principal: number;
  startDate: IsoDate;
  termDays: number;
  maturityDate: IsoDate;
  rateEa: number;
  interestPayment: InterestPayment;
  withholdingPct: number;
  certificateNumber: string | null;
  autoRenew: boolean;
  status: CdtStatus;
  displayStatus: CdtDisplayStatus;
  /** Días para el vencimiento (negativo si ya venció). */
  daysLeft: number;
  elapsedPct: number;
  /** Proyección al vencimiento (bruto, retención, neto, total a recibir). */
  gross: number;
  withholding: number;
  net: number;
  total: number;
  periodic: PeriodicInterest | null;
  /** Interés bruto causado a hoy que aún no se ha recibido (descuenta los pagos periódicos). */
  accruedInterest: number;
  /** Pagos periódicos de intereses registrados (sin los de la liquidación), del más antiguo al más reciente. */
  interestPayments: CdtInterestPaymentRow[];
  /** Intereses brutos ya recibidos en pagos periódicos (se descuentan al sugerir la liquidación). */
  paidInterestGross: number;
  /** Siguiente pago del calendario del banco (null si paga al vencimiento o ya no quedan antes del vencimiento). */
  nextInterestPayment: ScheduledInterestPayment | null;
  /** Lo que falta por recibir al liquidar: capital + intereses netos pendientes. */
  remainingTotal: number;
  /** Saldo contable del CDT hoy. */
  balance: number;
  liquidatedAt: IsoDate | null;
  liquidation: {
    received: number;
    grossInterest: number;
    withholding: number;
    destination: { id: string; name: string } | null;
  } | null;
  renewedTo: { id: string; name: string } | null;
};

type CdtRow = {
  principal: { toString(): string };
  rateEa: { toString(): string };
  withholdingPct: { toString(): string };
  termDays: number;
  startDate: Date;
  maturityDate: Date;
  interestPayment: InterestPayment;
};

function computeTerms(c: CdtRow, today: IsoDate, paidGross = 0) {
  const principal = toNumber(c.principal);
  const rateEa = toNumber(c.rateEa);
  const startDate = fromDbDate(c.startDate);
  const projection = cdtProjection({
    principal,
    rateEa,
    termDays: c.termDays,
    withholdingPct: toNumber(c.withholdingPct),
    interestPayment: c.interestPayment,
  });
  return {
    principal,
    rateEa,
    startDate,
    maturityDate: fromDbDate(c.maturityDate),
    projection,
    accrued: pendingAccruedInterest(accruedInterestToDate(principal, rateEa, startDate, c.termDays, today), paidGross),
  };
}

/** Intereses brutos ya pagados en pagos periódicos, por CDT activo (todo YIELD automático de un CDT activo lo es). */
async function paidInterestByCdt(userId: string, cdtIds: string[]): Promise<Map<string, number>> {
  if (!cdtIds.length) return new Map();
  const rows = await db.transaction.groupBy({
    by: ["accountId"],
    where: { userId, accountId: { in: cdtIds }, type: "YIELD", source: "SYSTEM" },
    _sum: { amount: true },
  });
  return new Map(rows.map((r) => [r.accountId, toNumber(r._sum.amount)]));
}

type SystemTx = {
  type: string;
  date: Date;
  amount: { toString(): string };
  counterpartAccount: { id: string; name: string } | null;
};

/** Agrupa por fecha los YIELD/TAX/TRANSFER automáticos de los pagos periódicos de un CDT. */
function periodicPayments(txs: SystemTx[]): CdtInterestPaymentRow[] {
  const byDate = new Map<IsoDate, SystemTx[]>();
  for (const tx of txs) {
    const date = fromDbDate(tx.date);
    byDate.set(date, [...(byDate.get(date) ?? []), tx]);
  }
  const sum = (group: SystemTx[], type: string) =>
    round2(group.filter((x) => x.type === type).reduce((total, x) => total + toNumber(x.amount), 0));
  return [...byDate.entries()]
    .filter(([, group]) => group.some((x) => x.type === "YIELD"))
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([date, group]) => {
      const gross = sum(group, "YIELD");
      const withholding = sum(group, "TAX");
      return {
        date,
        gross,
        withholding,
        net: round2(gross - withholding),
        destination: group.find((x) => x.type === "TRANSFER")?.counterpartAccount ?? null,
      };
    });
}

/** Todos los CDTs del usuario (activos y liquidados), con proyecciones calculadas. */
export async function listCdts(userId: string): Promise<CdtSummary[]> {
  const today = todayIso();
  const [accounts, deltas] = await Promise.all([
    db.account.findMany({
      where: { userId, type: "CDT", cdt: { isNot: null } },
      include: { cdt: true, institution: { select: { id: true, name: true, color: true } } },
    }),
    ledgerDeltas(userId, today),
  ]);
  // Movimientos automáticos sobre los CDT: pagos periódicos de intereses y liquidaciones.
  const cdtIds = accounts.map((a) => a.id);
  const systemTxs = cdtIds.length
    ? await db.transaction.findMany({
        where: {
          userId,
          accountId: { in: cdtIds },
          source: "SYSTEM",
          type: { in: ["YIELD", "TAX", "TRANSFER"] },
        },
        select: {
          accountId: true,
          type: true,
          date: true,
          amount: true,
          counterpartAccount: { select: { id: true, name: true } },
        },
      })
    : [];
  const names = new Map(accounts.map((a) => [a.id, a.name]));

  const rows = accounts.map((a): CdtSummary => {
    const c = a.cdt!;
    const liquidatedAt = c.liquidatedAt ? fromDbDate(c.liquidatedAt) : null;
    const interestPayments = periodicPayments(
      systemTxs.filter((x) => x.accountId === a.id && fromDbDate(x.date) !== liquidatedAt),
    );
    const paidInterestGross = round2(interestPayments.reduce((sum, p) => sum + p.gross, 0));
    const paidInterestNet = round2(interestPayments.reduce((sum, p) => sum + p.net, 0));
    const t = computeTerms(c, today, paidInterestGross);
    let liquidation: CdtSummary["liquidation"] = null;
    if (liquidatedAt) {
      const own = systemTxs.filter((x) => x.accountId === a.id && fromDbDate(x.date) === liquidatedAt);
      const transfer = own.find((x) => x.type === "TRANSFER");
      liquidation = {
        received: toNumber(transfer?.amount),
        grossInterest: round2(own.filter((x) => x.type === "YIELD").reduce((s, x) => s + toNumber(x.amount), 0)),
        withholding: round2(own.filter((x) => x.type === "TAX").reduce((s, x) => s + toNumber(x.amount), 0)),
        destination: transfer?.counterpartAccount ?? null,
      };
    }
    const opening = fromDbDate(a.openingDate) <= today ? toNumber(a.openingBalance) : 0;
    return {
      id: a.id,
      name: a.name,
      notes: a.notes,
      institution: a.institution,
      principal: t.principal,
      startDate: t.startDate,
      termDays: c.termDays,
      maturityDate: t.maturityDate,
      rateEa: t.rateEa,
      interestPayment: c.interestPayment,
      withholdingPct: toNumber(c.withholdingPct),
      certificateNumber: c.certificateNumber,
      autoRenew: c.autoRenew,
      status: c.status,
      displayStatus: cdtStatus(today, t.maturityDate, c.status),
      daysLeft: diffDays(today, t.maturityDate),
      elapsedPct: elapsedPct(t.startDate, c.termDays, today),
      gross: t.projection.gross,
      withholding: t.projection.withholding,
      net: t.projection.net,
      total: t.projection.total,
      periodic: t.projection.periodic,
      accruedInterest: t.accrued,
      interestPayments,
      paidInterestGross,
      nextInterestPayment:
        c.status === "ACTIVE"
          ? nextInterestPayment(
              {
                principal: t.principal,
                rateEa: t.rateEa,
                termDays: c.termDays,
                withholdingPct: toNumber(c.withholdingPct),
                interestPayment: c.interestPayment,
                startDate: t.startDate,
              },
              interestPayments.length,
            )
          : null,
      remainingTotal: round2(Math.max(t.principal, t.projection.total - paidInterestNet)),
      balance: round2(opening + (deltas.get(a.id) ?? 0)),
      liquidatedAt,
      liquidation,
      renewedTo:
        c.renewedToId && names.has(c.renewedToId) ? { id: c.renewedToId, name: names.get(c.renewedToId)! } : null,
    };
  });

  // Activos por vencimiento; liquidados del más reciente al más antiguo.
  return rows.sort((x, y) =>
    x.status !== y.status
      ? x.status === "ACTIVE"
        ? -1
        : 1
      : x.status === "ACTIVE"
        ? x.maturityDate.localeCompare(y.maturityDate)
        : (y.liquidatedAt ?? "").localeCompare(x.liquidatedAt ?? ""),
  );
}

async function activeCdts(userId: string, where: { maturityDate?: { lte: Date } } = {}) {
  return db.cdtDetails.findMany({
    where: { status: "ACTIVE", account: { userId }, ...where },
    include: { account: { select: { name: true, institution: { select: { name: true } } } } },
    orderBy: { maturityDate: "asc" },
  });
}

/**
 * CDTs activos que vencen en los próximos `withinDays` días, incluidos los ya
 * vencidos sin liquidar (daysLeft negativo). Ordenados por vencimiento.
 */
export async function listUpcomingMaturities(
  userId: string,
  withinDays = 60,
): Promise<
  {
    id: string;
    name: string;
    institution: string | null;
    maturityDate: string;
    principal: number;
    netInterest: number;
    daysLeft: number;
  }[]
> {
  const today = todayIso();
  const rows = await activeCdts(userId, { maturityDate: { lte: toDbDate(addDays(today, withinDays)) } });
  return rows.map((c) => {
    const t = computeTerms(c, today);
    return {
      id: c.accountId,
      name: c.account.name,
      institution: c.account.institution?.name ?? null,
      maturityDate: t.maturityDate,
      principal: t.principal,
      netInterest: t.projection.net,
      daysLeft: diffDays(today, t.maturityDate),
    };
  });
}

/**
 * Resumen de CDTs activos para el tablero. `accruedInterest` es el interés
 * bruto causado a hoy (antes de retención), con tope en el vencimiento.
 */
export async function getCdtsOverview(userId: string): Promise<{
  activeCount: number;
  totalPrincipal: number;
  expectedNetInterest: number;
  accruedInterest: number;
}> {
  const today = todayIso();
  const active = await activeCdts(userId);
  const paid = await paidInterestByCdt(
    userId,
    active.map((c) => c.accountId),
  );
  const rows = active.map((c) => computeTerms(c, today, paid.get(c.accountId) ?? 0));
  return {
    activeCount: rows.length,
    totalPrincipal: round2(rows.reduce((s, r) => s + r.principal, 0)),
    expectedNetInterest: round2(rows.reduce((s, r) => s + r.projection.net, 0)),
    accruedInterest: round2(rows.reduce((s, r) => s + r.accrued, 0)),
  };
}
