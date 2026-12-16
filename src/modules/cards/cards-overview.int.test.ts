import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addDays, todayIso } from "@/lib/dates";
import { setupTestUser } from "@/test/integration/fixtures";
import { createTransaction } from "@/modules/transactions/service";
import { transactionInput } from "@/modules/transactions/schemas";
import { getCardsOverview } from "./queries";
import { createCardInput, recordStatementInput } from "./schemas";
import { createCard } from "./service";
import { recordStatement } from "./statements";

/**
 * Resumen de tarjetas (`getCardsOverview`, pasos 18.4 y 18.7). Las fechas son relativas a hoy para que no dependa
 * del día en que se corra: el último corte de cada tarjeta es de hace pocos días.
 */
const ctx = setupTestUser();

describe("Tarjetas: resumen para Resumen", () => {
  const today = todayIso();
  const dayOf = (date: string) => Number(date.slice(8));

  /** Tarjeta con un corte hace `daysAgo` días, `dueValue` días de plazo y una compra de `amount` antes del corte. */
  async function cardWithCut(name: string, daysAgo: number, dueValue: number, amount: number, limit?: number) {
    const closing = addDays(today, -daysAgo);
    const { id } = await createCard(
      ctx.userId,
      createCardInput.parse({
        kind: "CREDIT",
        name,
        creditLimit: limit,
        startDate: addDays(today, -40),
        closingDay: dayOf(closing),
        dueMode: "DAYS_AFTER",
        dueValue,
      }),
    );
    const accountId = (await db.card.findUniqueOrThrow({ where: { id } })).accountId;
    await createTransaction(
      ctx.userId,
      transactionInput.parse({ type: "EXPENSE", accountId, amount, date: addDays(closing, -2), cardId: id }),
    );
    return { id, closing };
  }

  it("deuda total, cupos, extractos pendientes (cerrados o estimados), próximo pago y vencidos", async () => {
    // A: extracto con mínimo, a tiempo. B: corte sin extracto (estimado). C: extracto con mínimo, ya vencido.
    const a = await cardWithCut("A", 5, 15, 200_000, 1_000_000);
    await recordStatement(
      ctx.userId,
      recordStatementInput.parse({ cardId: a.id, closingDate: a.closing, minimumPayment: 20_000 }),
    );
    const b = await cardWithCut("B", 3, 15, 90_000, 2_000_000);
    const c = await cardWithCut("C", 5, 1, 50_000);
    await recordStatement(
      ctx.userId,
      recordStatementInput.parse({ cardId: c.id, closingDate: c.closing, minimumPayment: 10_000 }),
    );
    const { id: debit } = await createCard(
      ctx.userId,
      createCardInput.parse({
        kind: "DEBIT",
        name: "Débito",
        accountId: (await db.account.create({ data: { userId: ctx.userId, type: "BANK", name: "Banco" } })).id,
      }),
    );

    const overview = await getCardsOverview(ctx.userId);
    const pending = (id: string) => overview.cards.find((card) => card.id === id)?.pendingStatement;
    expect(overview.cards.map((card) => card.name).sort()).toEqual(["A", "B", "C"]);
    expect(overview.cards.some((card) => card.id === debit)).toBe(false);
    expect(overview.totalDebt).toBe(200_000 + 90_000 + 50_000);
    expect(overview.totalLimit).toBe(3_000_000);

    expect(pending(a.id)).toMatchObject({
      closingDate: a.closing,
      dueDate: addDays(a.closing, 15),
      estimated: false,
      state: { status: "PENDING", minimumRemaining: 20_000 },
    });
    expect(pending(b.id)).toMatchObject({
      closingDate: b.closing,
      statementBalance: 90_000,
      estimated: true,
      state: { minimumRemaining: null, remaining: 90_000 },
    });
    expect(pending(c.id)?.state.status).toBe("OVERDUE");
    expect(overview.overdueCount).toBe(1);

    // El más cercano es el vencido (su fecha límite ya pasó): primero lo urgente.
    expect(overview.nextPayment).toEqual({
      cardId: c.id,
      name: "C",
      dueDate: addDays(c.closing, 1),
      amount: 10_000,
      isMinimum: true,
      status: "OVERDUE",
    });
  });
});
