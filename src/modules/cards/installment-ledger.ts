import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import { formatDate, fromDbDate, toDbDate, type IsoDate } from "@/lib/dates";
import { round2, toNumber } from "@/lib/money";
import type { CycleRule } from "./domain/cycle";
import {
  dueInterestCharges,
  installmentSchedule,
  installmentStatusAt,
  type InstallmentMethod,
  type InstallmentPlanInput,
} from "./domain/installments";

/**
 * Compras diferidas a cuotas en el libro contable (paso 18.13). Lo usa el cierre de extractos (`statements.ts`) para
 * el saldo facturado y los intereses causados; los casos de uso están en `installments.ts`.
 */

export type LoadedPlan = InstallmentPlanInput & {
  id: string;
  cardId: string;
  transactionId: string;
  method: InstallmentMethod;
  /** Nota de la compra, su categoría o su fecha. */
  description: string;
  /** Cuotas cuyos intereses ya se causaron (aunque luego se haya borrado el movimiento). */
  chargedNumbers: number[];
};

const planInclude = {
  transaction: { select: { amount: true, date: true, note: true, category: { select: { name: true } } } },
  charges: { select: { number: true } },
} as const;

type PlanRow = Prisma.CardInstallmentPlanGetPayload<{ include: typeof planInclude }>;

function toPlan(row: PlanRow): LoadedPlan {
  const purchaseDate = fromDbDate(row.transaction.date);
  return {
    id: row.id,
    cardId: row.cardId,
    transactionId: row.transactionId,
    amount: toNumber(row.transaction.amount),
    purchaseDate,
    installments: row.installments,
    rateEa: toNumber(row.rateEa),
    method: row.method,
    settledOn: row.settledOn ? fromDbDate(row.settledOn) : null,
    description: row.transaction.note ?? row.transaction.category?.name ?? `Compra del ${formatDate(purchaseDate)}`,
    chargedNumbers: row.charges.map((c) => c.number),
  };
}

/** Compras a cuotas (de la más reciente a la más antigua). */
export async function loadPlans(
  client: Tx | typeof db,
  where: Prisma.CardInstallmentPlanWhereInput,
): Promise<LoadedPlan[]> {
  const rows = await client.cardInstallmentPlan.findMany({
    where,
    include: planInclude,
    orderBy: [{ transaction: { date: "desc" } }, { createdAt: "desc" }],
  });
  return rows.map(toPlan);
}

/** Capital diferido que aún no se factura en esa fecha, sumando las compras a cuotas de la tarjeta. */
export function unbilledPrincipalOf(plans: readonly LoadedPlan[], cycles: readonly CycleRule[], date: IsoDate): number {
  return round2(
    plans
      .filter((p) => p.purchaseDate <= date)
      .reduce((sum, p) => sum + installmentStatusAt(installmentSchedule(p, cycles), p, date).unbilledPrincipal, 0),
  );
}

/**
 * Causa los intereses de las cuotas cuyo corte ya pasó: un `FEE` en la tarjeta el día del corte (sube la deuda y entra
 * en ese extracto). Idempotente: cada cuota se causa una sola vez (`CardInstallmentCharge`), aunque luego se borre su
 * movimiento; con dos cierres a la vez, el segundo espera al primero y no duplica. Devuelve las compras cargadas.
 */
export async function syncInstallmentCharges(
  tx: Tx,
  card: { id: string; accountId: string; userId: string },
  cycles: readonly CycleRule[],
  today: IsoDate,
): Promise<LoadedPlan[]> {
  const plans = await loadPlans(tx, { cardId: card.id });
  for (const plan of plans) {
    const charged = new Set(plan.chargedNumbers);
    for (const row of dueInterestCharges(installmentSchedule(plan, cycles), today)) {
      if (charged.has(row.number)) continue;
      const { count } = await tx.cardInstallmentCharge.createMany({
        data: [{ planId: plan.id, number: row.number, closingDate: toDbDate(row.closingDate) }],
        skipDuplicates: true,
      });
      if (!count) continue;
      const fee = await tx.transaction.create({
        data: {
          userId: card.userId,
          type: "FEE",
          date: toDbDate(row.closingDate),
          amount: row.interest,
          accountId: card.accountId,
          cardId: card.id,
          note: `Intereses cuota ${row.number}/${plan.installments} · ${plan.description}`,
          source: "SYSTEM",
        },
      });
      await tx.cardInstallmentCharge.update({
        where: { planId_number: { planId: plan.id, number: row.number } },
        data: { transactionId: fee.id },
      });
    }
  }
  return plans;
}

/**
 * Borra los intereses causados de una compra a cuotas (sus `FEE` y el registro de cada cuota), p. ej. al cambiar la
 * tasa o las cuotas: el siguiente cierre los vuelve a causar con la tabla nueva. `fromClosing` borra solo los de los
 * cortes desde esa fecha.
 */
export async function clearInstallmentCharges(tx: Tx, planId: string, fromClosing?: IsoDate) {
  const where = { planId, ...(fromClosing ? { closingDate: { gte: toDbDate(fromClosing) } } : {}) };
  const charges = await tx.cardInstallmentCharge.findMany({ where, select: { transactionId: true } });
  const ids = charges.map((c) => c.transactionId).filter((id): id is string => id !== null);
  await tx.cardInstallmentCharge.deleteMany({ where });
  if (ids.length) await tx.transaction.deleteMany({ where: { id: { in: ids } } });
}
