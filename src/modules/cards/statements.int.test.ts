import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addDays, todayIso } from "@/lib/dates";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { createTransaction, deleteTransaction, updateTransaction } from "@/modules/transactions/service";
import { transactionInput } from "@/modules/transactions/schemas";
import { getCardDetail, getCardsOverview, listCards } from "./queries";
import { cardCycleInput, createCardInput, payCardInput, recordStatementInput } from "./schemas";
import { createCard, setCardArchived, setCardCycle } from "./service";
import { closeStatement, payCard, recordStatement, undoCardPayment } from "./statements";

/** Extractos y pagos (paso 18.4) contra la BD: compra → corte → mínimo → abono → total, enlaces y atomicidad. */
const ctx = setupTestUser();

const creditCard = (name: string, overrides: Record<string, unknown> = {}) =>
  createCard(
    ctx.userId,
    createCardInput.parse({
      kind: "CREDIT",
      name,
      network: "VISA",
      creditLimit: 3_000_000,
      startDate: "2026-09-01",
      closingDay: 15,
      dueMode: "DAYS_AFTER",
      dueValue: 15,
      ...overrides,
    }),
  );

const accountOf = async (cardId: string) => (await db.card.findUniqueOrThrow({ where: { id: cardId } })).accountId;
const debtOf = async (cardId: string) => (await listCards(ctx.userId)).find((c) => c.id === cardId)!.credit!.debt;

const expense = (accountId: string, amount: number, date: string) =>
  createTransaction(ctx.userId, transactionInput.parse({ type: "EXPENSE", accountId, amount, date }));

const pay = (cardId: string, fromAccountId: string, kind: string, date: string, amount?: number) =>
  payCard(ctx.userId, payCardInput.parse({ cardId, fromAccountId, kind, date, amount }));

const statementOn = async (cardId: string, closingDate: string) =>
  (await getCardDetail(ctx.userId, cardId))!.statements.find((s) => s.closingDate === closingDate);

const counts = async () => ({
  transactions: await db.transaction.count({ where: { userId: ctx.userId } }),
  payments: await db.cardPayment.count({ where: { transaction: { userId: ctx.userId } } }),
  statements: await db.cardStatement.count({ where: { card: { userId: ctx.userId } } }),
});

describe("Tarjetas: extractos y pagos", () => {
  let visaId = "";
  let visaAccount = "";
  let bankId = "";

  it("el extracto toma la deuda al corte (incluida la compra del día de corte) y cerrarlo de nuevo no lo duplica", async () => {
    bankId = await createBankAccount(ctx.userId, { name: "Nómina", openingBalance: 5_000_000 });
    ({ id: visaId } = await creditCard("Visa"));
    visaAccount = await accountOf(visaId);
    await expense(visaAccount, 300_000, "2026-09-10");
    await expense(visaAccount, 200_000, "2026-09-15");
    await expense(visaAccount, 100_000, "2026-09-16");

    const first = await closeStatement(ctx.userId, visaId, "2026-09-15");
    const again = await closeStatement(ctx.userId, visaId, "2026-09-15");
    expect([first.created, again.created, again.id]).toEqual([true, false, first.id]);
    expect(await statementOn(visaId, "2026-09-15")).toMatchObject({
      periodStart: "2026-09-01",
      dueDate: "2026-09-30",
      statementBalance: 500_000,
      minimumPayment: null,
      source: "SYSTEM",
    });

    // Una compra registrada tarde: el extracto automático se recalcula al cerrarlo otra vez.
    await expense(visaAccount, 50_000, "2026-09-14");
    await closeStatement(ctx.userId, visaId, "2026-09-15");
    expect((await statementOn(visaId, "2026-09-15"))?.statementBalance).toBe(550_000);

    await expect(closeStatement(ctx.userId, visaId, "2026-09-20")).rejects.toThrow("no es una fecha de corte");
    await expect(closeStatement(ctx.userId, visaId, "2999-01-15")).rejects.toThrow("día siguiente al corte");
    // El día de corte el periodo sigue abierto: ese extracto se cierra desde mañana.
    const today = todayIso();
    const { id: cutsToday } = await creditCard("Corta hoy", {
      startDate: addDays(today, -40),
      closingDay: Number(today.slice(8)),
    });
    await expect(closeStatement(ctx.userId, cutsToday, today)).rejects.toThrow("día siguiente al corte");
    await setCardArchived(ctx.userId, cutsToday, true);
  });

  it("los datos del banco (saldo y mínimo) mandan sobre el cálculo; si el mínimo no cuadra no queda nada", async () => {
    const record = (closingDate: string, minimumPayment: number, statementBalance?: number) =>
      recordStatement(
        ctx.userId,
        recordStatementInput.parse({ cardId: visaId, closingDate, minimumPayment, statementBalance }),
      );
    await expect(record("2026-09-15", 600_000)).rejects.toThrow("no puede ser mayor que el saldo");
    expect(await statementOn(visaId, "2026-09-15")).toMatchObject({ minimumPayment: null, source: "SYSTEM" });

    await record("2026-09-15", 56_000, 560_000);
    await closeStatement(ctx.userId, visaId, "2026-09-15");
    expect(await statementOn(visaId, "2026-09-15")).toMatchObject({
      statementBalance: 560_000,
      minimumPayment: 56_000,
      source: "WEB",
    });

    // El corte de octubre no existía: se crea dentro de la misma transacción y se deshace con el error.
    const before = await counts();
    await expect(record("2026-10-15", 700_000)).rejects.toThrow("no puede ser mayor que el saldo");
    expect(await counts()).toEqual(before);
  });

  it("pago mínimo → abono → pago total del extracto → pago total de la deuda", async () => {
    const minimum = await pay(visaId, bankId, "MINIMUM", "2026-09-20");
    expect(minimum).toMatchObject({ amount: 56_000, warning: null });
    expect((await statementOn(visaId, "2026-09-15"))?.state).toMatchObject({
      status: "MINIMUM_COVERED",
      paid: 56_000,
      minimumRemaining: 0,
    });
    const transfer = await db.transaction.findUniqueOrThrow({
      where: { id: minimum.id },
      include: { cardPayment: true },
    });
    expect(transfer).toMatchObject({
      type: "TRANSFER",
      accountId: bankId,
      counterpartAccountId: visaAccount,
      cardId: visaId,
      note: "Pago mínimo · Visa",
      cardPayment: { kind: "MINIMUM", statementId: minimum.statementId },
    });
    expect(await balanceOf(ctx.userId, bankId)).toBe(5_000_000 - 56_000);
    expect(await debtOf(visaId)).toBe(650_000 - 56_000);

    expect((await pay(visaId, bankId, "PARTIAL", "2026-09-22", 100_000)).warning).toBeNull();
    const total = await pay(visaId, bankId, "STATEMENT_TOTAL", "2026-09-25");
    expect(total.amount).toBe(560_000 - 156_000);
    expect((await statementOn(visaId, "2026-09-15"))?.state).toMatchObject({ status: "PAID", remaining: 0 });
    await expect(pay(visaId, bankId, "STATEMENT_TOTAL", "2026-09-26")).rejects.toThrow("ya está pagado");
    await expect(pay(visaId, bankId, "MINIMUM", "2026-09-26")).rejects.toThrow("ya está cubierto");

    // Queda la compra del 16/09 (periodo siguiente): el pago total de la deuda no se enlaza al extracto pagado.
    const full = await pay(visaId, bankId, "FULL_BALANCE", "2026-09-28");
    expect(full).toMatchObject({ amount: 90_000, statementId: null });
    expect(await debtOf(visaId)).toBe(0);
    await expect(pay(visaId, bankId, "PARTIAL", "2026-09-29", 1)).rejects.toThrow("no tiene deuda");

    await undoCardPayment(ctx.userId, full.id);
    expect(await debtOf(visaId)).toBe(90_000);
    expect(await db.transaction.count({ where: { id: full.id } })).toBe(0);
    await expect(undoCardPayment(ctx.userId, full.id)).rejects.toThrow("El pago no existe");
  });

  it("un pago que no se puede hacer no deja nada a medias (ni el extracto que habría cerrado)", async () => {
    const before = await counts();
    await expect(pay(visaId, bankId, "PARTIAL", "2026-10-20", 1_000_000)).rejects.toThrow("supera la deuda");
    // Cierra el extracto del 15/10 dentro de la transacción y falla porque no tiene mínimo: se deshace todo.
    await expect(pay(visaId, bankId, "MINIMUM", "2026-10-20")).rejects.toThrow(
      "Registra el pago mínimo del extracto del 15/10/2026",
    );
    expect(await counts()).toEqual(before);
    expect(await statementOn(visaId, "2026-10-15")).toBeUndefined();
  });

  it("valida la tarjeta, la cuenta de origen y la fecha", async () => {
    const { id: fresh } = await creditCard("Sin cortes", { startDate: "2026-12-01", closingDay: 28 });
    await expect(pay(fresh, bankId, "MINIMUM", "2026-12-02")).rejects.toThrow("aún no tiene un extracto cerrado");
    await expect(pay(visaId, visaAccount, "PARTIAL", "2026-10-20", 1)).rejects.toThrow("Paga desde una cuenta");
    await expect(pay(visaId, await accountOf(fresh), "PARTIAL", "2026-10-20", 1)).rejects.toThrow(
      "Paga desde una cuenta",
    );
    const dollars = await createBankAccount(ctx.userId, { name: "Dólares", currency: "USD" });
    await expect(pay(visaId, dollars, "PARTIAL", "2026-10-20", 1)).rejects.toThrow("moneda de la tarjeta");
    await expect(pay(visaId, bankId, "PARTIAL", "2999-01-01", 1)).rejects.toThrow("no puede ser futura");
    expect(
      payCardInput.safeParse({ cardId: visaId, fromAccountId: bankId, kind: "PARTIAL", date: "2026-10-20" }),
    ).toMatchObject({ success: false });

    const { id: debit } = await createCard(
      ctx.userId,
      createCardInput.parse({ kind: "DEBIT", name: "Débito", accountId: bankId }),
    );
    await expect(pay(debit, bankId, "FULL_BALANCE", "2026-10-20")).rejects.toThrow("solo para tarjetas de crédito");
  });

  it("pagar cierra el extracto que faltaba; un abono por debajo del mínimo avisa sin impedirlo", async () => {
    const partial = await pay(visaId, bankId, "PARTIAL", "2026-10-20", 30_000);
    expect(partial.warning).toBeNull();
    const october = await statementOn(visaId, "2026-10-15");
    expect(october).toMatchObject({ id: partial.statementId, statementBalance: 90_000, source: "SYSTEM" });

    await recordStatement(
      ctx.userId,
      recordStatementInput.parse({ cardId: visaId, closingDate: "2026-10-15", minimumPayment: 50_000 }),
    );
    const low = await pay(visaId, bankId, "PARTIAL", "2026-10-21", 10_000);
    expect(low.warning).toContain("menos que el pago mínimo pendiente");
    expect((await statementOn(visaId, "2026-10-15"))?.state).toMatchObject({ paid: 40_000, minimumRemaining: 10_000 });
  });

  it("una transferencia hacia la tarjeta hecha desde Movimientos es un abono; si deja de serlo pierde el enlace", async () => {
    const transfer = (counterpartAccountId: string, date: string) =>
      transactionInput.parse({ type: "TRANSFER", accountId: bankId, counterpartAccountId, amount: 50_000, date });
    const { id } = await createTransaction(ctx.userId, transfer(visaAccount, "2026-10-22"));
    const october = await statementOn(visaId, "2026-10-15");
    let row = await db.transaction.findUniqueOrThrow({ where: { id }, include: { cardPayment: true } });
    expect(row).toMatchObject({ cardId: visaId, cardPayment: { kind: "PARTIAL", statementId: october!.id } });
    expect(october?.state.status).toBe("PAID");

    // Con fecha antes del corte paga el extracto de septiembre, que ya estaba pagado: queda sin extracto.
    await updateTransaction(ctx.userId, id, transfer(visaAccount, "2026-10-10"));
    row = await db.transaction.findUniqueOrThrow({ where: { id }, include: { cardPayment: true } });
    expect(row.cardPayment).toMatchObject({ kind: "PARTIAL", statementId: null });

    const savings = await createBankAccount(ctx.userId, { name: "Ahorros" });
    await updateTransaction(ctx.userId, id, transfer(savings, "2026-10-22"));
    row = await db.transaction.findUniqueOrThrow({ where: { id }, include: { cardPayment: true } });
    expect([row.cardId, row.cardPayment]).toEqual([null, null]);
    await deleteTransaction(ctx.userId, id);

    // Un avance (de la tarjeta a una cuenta) no es un pago.
    const advance = await createTransaction(
      ctx.userId,
      transactionInput.parse({
        type: "TRANSFER",
        accountId: visaAccount,
        counterpartAccountId: bankId,
        amount: 20_000,
        date: "2026-11-02",
      }),
    );
    expect(await db.cardPayment.count({ where: { transactionId: advance.id } })).toBe(0);
    await deleteTransaction(ctx.userId, advance.id);
  });

  it("cambiar la fecha de corte: el extracto siguiente corta con la regla nueva", async () => {
    const { id } = await creditCard("Amex", { network: "AMEX", startDate: "2026-08-01" });
    const account = await accountOf(id);
    await expense(account, 100_000, "2026-08-10");
    await closeStatement(ctx.userId, id, "2026-08-15");
    await setCardCycle(
      ctx.userId,
      cardCycleInput.parse({ cardId: id, effectiveFrom: "2026-08-20", closingDay: 25, dueMode: "DAY", dueValue: 5 }),
    );
    await expense(account, 40_000, "2026-08-22");
    await closeStatement(ctx.userId, id, "2026-08-25");
    // El saldo facturado es toda la deuda al corte (no se pagó el anterior).
    expect(await statementOn(id, "2026-08-25")).toMatchObject({
      periodStart: "2026-08-16",
      dueDate: "2026-09-05",
      statementBalance: 140_000,
    });
    await expect(closeStatement(ctx.userId, id, "2026-09-15")).rejects.toThrow("no es una fecha de corte");
    expect((await closeStatement(ctx.userId, id, "2026-09-25")).created).toBe(true);
    await expect(
      setCardCycle(
        ctx.userId,
        cardCycleInput.parse({ cardId: id, effectiveFrom: "2026-09-20", closingDay: 10, dueMode: "DAY", dueValue: 20 }),
      ),
    ).rejects.toThrow("extracto cerrado el 25/09/2026");
  });

  it("una compra con tarjeta de débito sale de su cuenta y no crea deuda", async () => {
    const debit = (await listCards(ctx.userId)).find((c) => c.kind === "DEBIT")!;
    const creditAccounts = await db.account.count({ where: { userId: ctx.userId, type: "CREDIT_CARD" } });
    const bankBefore = await balanceOf(ctx.userId, bankId);
    await db.transaction.create({
      data: {
        userId: ctx.userId,
        type: "EXPENSE",
        date: new Date("2026-11-03"),
        amount: 70_000,
        accountId: bankId,
        cardId: debit.id,
      },
    });
    expect(await balanceOf(ctx.userId, bankId)).toBe(bankBefore - 70_000);
    expect(await db.account.count({ where: { userId: ctx.userId, type: "CREDIT_CARD" } })).toBe(creditAccounts);
    expect((await getCardsOverview(ctx.userId)).cards.some((c) => c.id === debit.id)).toBe(false);
  });

  it("el resumen suma la deuda de las tarjetas de crédito y muestra el pago más cercano y los vencidos", async () => {
    const { id: master } = await creditCard("Master", {
      network: "MASTERCARD",
      creditLimit: 1_000_000,
      currentDebt: 200_000,
      startDate: "2026-10-01",
      closingDay: 5,
      dueValue: 10,
    });
    await recordStatement(
      ctx.userId,
      recordStatementInput.parse({ cardId: master, closingDate: "2026-10-05", minimumPayment: 20_000 }),
    );
    const overview = await getCardsOverview(ctx.userId);
    const cards = (await listCards(ctx.userId)).filter((c) => c.kind === "CREDIT");
    expect(overview.cards.map((c) => c.name).sort()).toEqual(["Amex", "Master", "Sin cortes", "Visa"]);
    expect(overview.totalDebt).toBe(cards.reduce((sum, c) => sum + c.credit!.debt, 0));
    expect(overview.totalLimit).toBe(4 * 3_000_000 - 2_000_000);
    // Pendientes y vencidos: Amex (25/09, sin mínimo: todo, límite 05/10), Master (mínimo, límite 15/10) y Visa
    // (15/10, 10.000 del mínimo, límite 30/10). El más cercano es el de Amex.
    const pending = (name: string) => overview.cards.find((c) => c.name === name)?.pendingStatement;
    expect(overview.nextPayment).toMatchObject({ name: "Amex", dueDate: "2026-10-05", amount: 140_000 });
    expect(pending("Master")).toMatchObject({ dueDate: "2026-10-15", state: { minimumRemaining: 20_000 } });
    expect(pending("Visa")).toMatchObject({ dueDate: "2026-10-30", state: { minimumRemaining: 10_000 } });
    expect(pending("Sin cortes")).toBeNull();
    expect(overview.overdueCount).toBe(3);
  });
});
