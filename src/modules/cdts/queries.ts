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
  type CdtDisplayStatus,
  type PeriodicInterest,
} from "./domain/cdt";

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
  /** Interés bruto causado a hoy. */
  accruedInterest: number;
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

function computeTerms(c: CdtRow, today: IsoDate) {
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
    accrued: accruedInterestToDate(principal, rateEa, startDate, c.termDays, today),
  };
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
  const liquidatedIds = accounts.filter((a) => a.cdt?.status === "LIQUIDATED").map((a) => a.id);
  const liquidationTxs = liquidatedIds.length
    ? await db.transaction.findMany({
        where: {
          userId,
          accountId: { in: liquidatedIds },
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
    const t = computeTerms(c, today);
    const liquidatedAt = c.liquidatedAt ? fromDbDate(c.liquidatedAt) : null;
    let liquidation: CdtSummary["liquidation"] = null;
    if (liquidatedAt) {
      const own = liquidationTxs.filter((x) => x.accountId === a.id && fromDbDate(x.date) === liquidatedAt);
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
  const rows = (await activeCdts(userId)).map((c) => computeTerms(c, today));
  return {
    activeCount: rows.length,
    totalPrincipal: round2(rows.reduce((s, r) => s + r.principal, 0)),
    expectedNetInterest: round2(rows.reduce((s, r) => s + r.projection.net, 0)),
    accruedInterest: round2(rows.reduce((s, r) => s + r.accrued, 0)),
  };
}
