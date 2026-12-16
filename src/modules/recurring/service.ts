import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import { UserError } from "@/lib/action-result";
import { addDays, fromDbDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { assertOwnedAccount } from "@/modules/accounts/service";
import { BASIC_ACCOUNT_TYPES } from "@/modules/transactions/domain/ledger";
import { dueOccurrences, planRun, resolveAnchorDay } from "./domain/schedule";
import type { recurringRuleInput, updateRecurringRuleInput } from "./schemas";

type RuleData = z.output<typeof recurringRuleInput>;

/** Cuentas donde puede caer un ingreso o gasto recurrente (a una tarjeta de crédito, solo gastos: suscripciones). */
const RULE_ACCOUNT_TYPES = [...BASIC_ACCOUNT_TYPES, "POCKET" as const, "CREDIT_CARD" as const];

async function validateRule(userId: string, input: RuleData) {
  const account = await assertOwnedAccount(db, userId, input.accountId, RULE_ACCOUNT_TYPES);
  if (account.archived) throw new UserError("La cuenta está archivada", "accountId");
  if (account.type === "CREDIT_CARD" && input.type !== "EXPENSE") {
    throw new UserError("A una tarjeta de crédito solo se cargan gastos recurrentes", "accountId");
  }
  if (input.categoryId) {
    const category = await db.category.findFirst({
      where: { id: input.categoryId, userId },
    });
    if (!category) throw new UserError("La categoría no existe", "categoryId");
    if (category.kind !== input.type) {
      throw new UserError(
        input.type === "INCOME" ? "Elige una categoría de ingreso" : "Elige una categoría de gasto",
        "categoryId",
      );
    }
  }
}

function ruleData(input: RuleData) {
  return {
    name: input.name,
    type: input.type,
    amount: input.amount,
    accountId: input.accountId,
    categoryId: input.categoryId,
    frequency: input.frequency,
    nextDate: toDbDate(input.nextDate),
    endDate: input.endDate ? toDbDate(input.endDate) : null,
  };
}

async function assertOwnedRule(userId: string, id: string) {
  const rule = await db.recurringRule.findFirst({ where: { id, userId } });
  if (!rule) throw new UserError("La regla no existe");
  return rule;
}

/** Crea la regla y pone al día de inmediato los movimientos si empieza en el pasado. */
export async function createRecurringRule(userId: string, input: RuleData) {
  await validateRule(userId, input);
  const rule = await db.recurringRule.create({
    data: { ...ruleData(input), userId },
  });
  const run = await runDueRecurring({ userId });
  return { id: rule.id, created: run.created };
}

/** Edita la regla (los movimientos ya creados no cambian) y pone al día lo pendiente. */
export async function updateRecurringRule(userId: string, input: z.output<typeof updateRecurringRuleInput>) {
  const current = await assertOwnedRule(userId, input.id);
  await validateRule(userId, input);
  // Una regla que terminó por su fecha final se reactiva al editarla (el esquema ya garantiza
  // fin ≥ próxima fecha). Una pausada a mano sigue pausada.
  const finished = !current.active && current.endDate !== null && current.nextDate > current.endDate;
  await db.recurringRule.update({
    where: { id: input.id },
    data: { ...ruleData(input), ...(finished ? { active: true } : {}) },
  });
  const run = await runDueRecurring({ userId });
  return { id: input.id, created: run.created };
}

/**
 * Pausar / reanudar. Al reanudar, la próxima fecha salta a la primera ocurrencia
 * desde hoy: no se generan de golpe los movimientos del tiempo en pausa.
 */
export async function setRecurringRuleActive(userId: string, id: string, active: boolean) {
  const rule = await assertOwnedRule(userId, id);
  if (!active) {
    await db.recurringRule.update({ where: { id }, data: { active: false } });
    return;
  }
  const today = todayIso();
  const endDate = rule.endDate ? fromDbDate(rule.endDate) : null;
  let nextDate = fromDbDate(rule.nextDate);
  if (nextDate < today) {
    const first = await db.transaction.findFirst({
      where: { recurringRuleId: id },
      orderBy: { date: "asc" },
      select: { date: true },
    });
    const anchorDay =
      rule.frequency === "MONTHLY"
        ? resolveAnchorDay(nextDate, first ? Number(fromDbDate(first.date).slice(8, 10)) : null)
        : undefined;
    // Primera ocurrencia ≥ hoy (las anteriores se saltan, sin límite de recuperación).
    nextDate = dueOccurrences(
      { nextDate, endDate: null, frequency: rule.frequency, anchorDay },
      addDays(today, -1),
      Infinity,
    ).nextDate;
  }
  if (endDate && nextDate > endDate) throw new UserError("La regla ya terminó: cambia la fecha final para reanudarla");
  await db.recurringRule.update({
    where: { id },
    data: { active: true, nextDate: toDbDate(nextDate) },
  });
}

/** Elimina la regla; los movimientos que ya creó se conservan (quedan sin regla). */
export async function deleteRecurringRule(userId: string, id: string) {
  await assertOwnedRule(userId, id);
  await db.recurringRule.delete({ where: { id } });
}

export type RecurringRunResult = {
  rules: number;
  created: number;
  /** Fechas que ya tenían movimiento de la regla (no se duplicaron). */
  skipped: number;
  /** Reglas pausadas porque su cuenta está archivada. */
  paused: number;
  /** Reglas que pasaron su fecha final. */
  finished: number;
  errors: { ruleId: string; message: string }[];
};

/**
 * Crea los movimientos pendientes de las reglas activas con `nextDate ≤ hoy`
 * (de un usuario o de todos, para el cron diario). Idempotente:
 *  - no crea un movimiento si ya existe uno de la regla en esa fecha;
 *  - cada regla se "reclama" avanzando `nextDate` con una actualización
 *    condicional dentro de la misma transacción: si otra corrida simultánea ya
 *    la avanzó, esta no crea nada.
 */
export async function runDueRecurring({
  userId,
  today = todayIso(),
}: { userId?: string; today?: IsoDate } = {}): Promise<RecurringRunResult> {
  const rules = await db.recurringRule.findMany({
    where: {
      active: true,
      nextDate: { lte: toDbDate(today) },
      ...(userId ? { userId } : {}),
    },
    include: {
      account: {
        select: { archived: true, type: true, cards: { where: { kind: "CREDIT" }, select: { id: true } } },
      },
    },
  });
  const result: RecurringRunResult = {
    rules: rules.length,
    created: 0,
    skipped: 0,
    paused: 0,
    finished: 0,
    errors: [],
  };

  for (const rule of rules) {
    try {
      if (rule.account.archived) {
        await db.recurringRule.update({
          where: { id: rule.id },
          data: { active: false },
        });
        result.paused++;
        continue;
      }
      const existing = await db.transaction.findMany({
        where: { recurringRuleId: rule.id },
        orderBy: { date: "asc" },
        select: { date: true },
      });
      const dates = existing.map((t) => fromDbDate(t.date));
      const plan = planRun(
        {
          nextDate: fromDbDate(rule.nextDate),
          endDate: rule.endDate ? fromDbDate(rule.endDate) : null,
          frequency: rule.frequency,
        },
        today,
        new Set(dates),
        dates.length ? Number(dates[0].slice(8, 10)) : null,
      );

      const created = await db.$transaction(async (tx) => {
        const claimed = await tx.recurringRule.updateMany({
          where: { id: rule.id, active: true, nextDate: rule.nextDate },
          data: { nextDate: toDbDate(plan.nextDate), active: !plan.finished },
        });
        if (!claimed.count) return 0;
        // Una suscripción cargada a una tarjeta de crédito queda marcada con la tarjeta.
        const cardId = rule.account.type === "CREDIT_CARD" ? (rule.account.cards[0]?.id ?? null) : null;
        for (const date of plan.create) {
          await tx.transaction.create({
            data: {
              userId: rule.userId,
              type: rule.type,
              amount: toNumber(rule.amount),
              date: toDbDate(date),
              accountId: rule.accountId,
              categoryId: rule.categoryId,
              note: rule.name,
              source: "SYSTEM",
              recurringRuleId: rule.id,
              cardId,
            },
          });
        }
        return plan.create.length;
      });
      result.created += created;
      result.skipped += plan.skipped.length;
      if (plan.finished) result.finished++;
    } catch (error) {
      // Una regla con problemas no detiene a las demás (el cron corre para todos).
      result.errors.push({
        ruleId: rule.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return result;
}
