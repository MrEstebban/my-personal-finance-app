import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { todayIso } from "@/lib/dates";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { createRecurringRule } from "@/modules/recurring/service";
import { recurringRuleInput } from "@/modules/recurring/schemas";
import { listTransactions } from "@/modules/transactions/queries";
import { createTransaction, updateTransaction } from "@/modules/transactions/service";
import { transactionFiltersSchema, transactionInput } from "@/modules/transactions/schemas";
import { listCards } from "./queries";
import { adjustCardDebtInput, createCardInput } from "./schemas";
import { adjustCardDebt, createCard, setCardArchived } from "./service";

/** Tarjetas integradas con movimientos, Movimientos, recurrentes y cuadre de deuda (paso 18.6). */
const ctx = setupTestUser();

const expense = (accountId: string, amount: number, extra: Record<string, unknown> = {}) =>
  transactionInput.parse({ type: "EXPENSE", accountId, amount, date: "2026-12-01", ...extra });

const cardIdOf = async (id: string) => (await db.transaction.findUniqueOrThrow({ where: { id } })).cardId;
const debtOf = async (cardId: string) => (await listCards(ctx.userId)).find((c) => c.id === cardId)!.credit!.debt;

describe("Tarjetas: integración con movimientos", () => {
  let bankId = "";
  let visaId = "";
  let visaAccount = "";
  let debitId = "";

  it("un gasto con tarjeta de débito sale de su cuenta y guarda la tarjeta", async () => {
    bankId = await createBankAccount(ctx.userId, { name: "Nómina", openingBalance: 2_000_000 });
    ({ id: debitId } = await createCard(
      ctx.userId,
      createCardInput.parse({ kind: "DEBIT", name: "Débito", last4: "1111", accountId: bankId }),
    ));
    const { id } = await createTransaction(ctx.userId, expense(bankId, 40_000, { cardId: debitId, date: todayIso() }));
    expect(await cardIdOf(id)).toBe(debitId);
    expect(await balanceOf(ctx.userId, bankId)).toBe(2_000_000 - 40_000);
    expect((await listCards(ctx.userId)).find((c) => c.id === debitId)?.debit).toEqual({ spentThisMonth: 40_000 });
  });

  it("un gasto con tarjeta de crédito sube su deuda; sobre la cuenta de la tarjeta, la tarjeta se deduce", async () => {
    ({ id: visaId } = await createCard(
      ctx.userId,
      createCardInput.parse({
        kind: "CREDIT",
        name: "Visa",
        startDate: "2026-11-01",
        closingDay: 15,
        dueMode: "DAYS_AFTER",
        dueValue: 15,
      }),
    ));
    visaAccount = (await db.card.findUniqueOrThrow({ where: { id: visaId } })).accountId;
    const chosen = await createTransaction(ctx.userId, expense(visaAccount, 100_000, { cardId: visaId }));
    const deduced = await createTransaction(ctx.userId, expense(visaAccount, 50_000));
    expect([await cardIdOf(chosen.id), await cardIdOf(deduced.id)]).toEqual([visaId, visaId]);
    expect(await debtOf(visaId)).toBe(150_000);
    // El banco no cambia: pagar con la tarjeta no es salir de la cuenta.
    expect(await balanceOf(ctx.userId, bankId)).toBe(2_000_000 - 40_000);
  });

  it("valida que la tarjeta sea propia, activa y de esa cuenta", async () => {
    await expect(createTransaction(ctx.userId, expense(bankId, 1, { cardId: visaId }))).rejects.toThrow(
      "no corresponde a esa cuenta",
    );
    await expect(createTransaction(ctx.userId, expense(bankId, 1, { cardId: "no-existe" }))).rejects.toThrow(
      "La tarjeta no existe",
    );
    const { id: old } = await createCard(
      ctx.userId,
      createCardInput.parse({ kind: "DEBIT", name: "Vieja", accountId: bankId }),
    );
    await setCardArchived(ctx.userId, old, true);
    await expect(createTransaction(ctx.userId, expense(bankId, 1, { cardId: old }))).rejects.toThrow("archivada");
  });

  it("editar cambia o quita la tarjeta; un avance (transferencia desde la tarjeta) queda con la tarjeta", async () => {
    const { id } = await createTransaction(ctx.userId, expense(bankId, 10_000, { cardId: debitId }));
    await updateTransaction(ctx.userId, id, expense(bankId, 10_000));
    expect(await cardIdOf(id)).toBeNull();
    await updateTransaction(ctx.userId, id, expense(visaAccount, 10_000, { cardId: visaId }));
    expect(await cardIdOf(id)).toBe(visaId);

    const advance = await createTransaction(
      ctx.userId,
      transactionInput.parse({
        type: "TRANSFER",
        accountId: visaAccount,
        counterpartAccountId: bankId,
        amount: 30_000,
        date: "2026-12-02",
      }),
    );
    expect(await cardIdOf(advance.id)).toBe(visaId);
    expect(await debtOf(visaId)).toBe(150_000 + 10_000 + 30_000);
  });

  it("Movimientos filtra por tarjeta y muestra la tarjeta en la fila", async () => {
    const { rows } = await listTransactions(ctx.userId, transactionFiltersSchema.parse({ cards: debitId }));
    expect(rows.map((r) => [r.amount, r.card?.name, r.card?.last4])).toEqual([[40_000, "Débito", "1111"]]);
    const both = await listTransactions(ctx.userId, transactionFiltersSchema.parse({ cards: `${debitId},${visaId}` }));
    expect(both.total).toBe(5);
  });

  it("un gasto recurrente cargado a la tarjeta de crédito queda con la tarjeta; un ingreso no se permite", async () => {
    const rule = (type: string) =>
      recurringRuleInput.parse({
        name: "Streaming",
        type,
        amount: 25_000,
        accountId: visaAccount,
        frequency: "MONTHLY",
        nextDate: "2026-11-20",
        endDate: "2026-12-20",
      });
    const { id, created } = await createRecurringRule(ctx.userId, rule("EXPENSE"));
    expect(created).toBeGreaterThanOrEqual(1);
    const generated = await db.transaction.findMany({ where: { recurringRuleId: id } });
    expect(generated.every((t) => t.cardId === visaId && t.accountId === visaAccount)).toBe(true);
    await expect(createRecurringRule(ctx.userId, rule("INCOME"))).rejects.toThrow("solo se cargan gastos");
  });

  it("cuadrar la deuda con la del banco crea un ajuste por la diferencia", async () => {
    // La deuda de hoy (con todo lo que generaron los recurrentes hasta hoy) se cuadra a la fecha de hoy.
    const today = todayIso();
    const before = await debtOf(visaId);
    const up = await adjustCardDebt(
      ctx.userId,
      adjustCardDebtInput.parse({ cardId: visaId, debt: before + 12_000, date: today }),
    );
    expect(up.debtChange).toBe(12_000);
    expect(await debtOf(visaId)).toBe(before + 12_000);
    const adjustment = await db.transaction.findFirstOrThrow({
      where: { accountId: visaAccount, type: "ADJUSTMENT" },
    });
    expect(adjustment.note).toBe("Ajuste de deuda · Visa");

    const down = await adjustCardDebt(ctx.userId, adjustCardDebtInput.parse({ cardId: visaId, debt: 0, date: today }));
    expect(down.debtChange).toBe(-(before + 12_000));
    expect(await debtOf(visaId)).toBe(0);
    await expect(
      adjustCardDebt(ctx.userId, adjustCardDebtInput.parse({ cardId: visaId, debt: 0, date: today })),
    ).rejects.toThrow("ya coincide");
    await expect(
      adjustCardDebt(ctx.userId, adjustCardDebtInput.parse({ cardId: debitId, debt: 1, date: today })),
    ).rejects.toThrow("solo para tarjetas de crédito");
  });
});
