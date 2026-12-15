import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { toDbDate, todayIso } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { statementPeriodFor } from "./domain/cycle";
import { getCardDetail, listCards } from "./queries";
import {
  createCard,
  deleteCard,
  deleteCardCycle,
  recordCardCharge,
  setCardArchived,
  setCardCycle,
  updateCard,
} from "./service";
import { cardChargeInput, cardCycleInput, createCardInput, updateCardInput } from "./schemas";

/** Servicio de tarjetas (paso 18.3) contra la BD: crear, ciclo con historial, cargos, editar, archivar y borrar. */
const ctx = setupTestUser();

const credit = (overrides: Record<string, unknown> = {}) =>
  createCardInput.parse({
    kind: "CREDIT",
    name: "Visa Oro",
    network: "VISA",
    last4: "4321",
    institutionId: ctx.institutionId,
    creditLimit: 5_000_000,
    currentDebt: 800_000,
    startDate: "2026-11-01",
    closingDay: 15,
    dueMode: "DAYS_AFTER",
    dueValue: 15,
    ...overrides,
  });

const card = async (id: string) => (await listCards(ctx.userId, { includeArchived: true })).find((c) => c.id === id)!;

describe("Tarjetas: servicio", () => {
  let visaId = "";
  let bankId = "";

  it("una tarjeta de crédito crea su cuenta de deuda con la deuda inicial, el cupo y la primera fecha de corte", async () => {
    ({ id: visaId } = await createCard(ctx.userId, credit()));
    const visa = await card(visaId);
    expect(visa).toMatchObject({ kind: "CREDIT", name: "Visa Oro", network: "VISA", last4: "4321" });
    expect(visa.account.name).toBe("Visa Oro");
    expect(await balanceOf(ctx.userId, visa.account.id)).toBe(-800_000);
    expect(visa.credit).toMatchObject({
      balance: -800_000,
      debt: 800_000,
      creditLimit: 5_000_000,
      available: 4_200_000,
    });
    expect(visa.credit?.cycle).toEqual({
      effectiveFrom: "2026-11-01",
      closingDay: 15,
      dueDay: null,
      dueDaysAfterClosing: 15,
    });
    // El periodo abierto hoy sale del mismo dominio (corte el 15, pago 15 días después).
    expect(visa.credit?.currentPeriod).toEqual(statementPeriodFor([visa.credit!.cycle!], todayIso()));
    const account = await db.account.findUniqueOrThrow({ where: { id: visa.account.id } });
    expect(account.type).toBe("CREDIT_CARD");
  });

  it("valida el ciclo, los últimos 4 dígitos y que el nombre no se repita", async () => {
    expect(createCardInput.safeParse({ ...credit(), dueMode: "DAY", dueValue: 32 }).success).toBe(false);
    expect(createCardInput.safeParse({ ...credit(), closingDay: 0 }).success).toBe(false);
    expect(createCardInput.safeParse({ ...credit(), last4: "12a4" }).success).toBe(false);
    expect(createCardInput.safeParse({ ...credit(), currentDebt: -1 }).success).toBe(false);
    await expect(createCard(ctx.userId, credit({ name: "visa oro" }))).rejects.toThrow(
      "Ya tienes una tarjeta con ese nombre",
    );
  });

  it("una tarjeta de débito se liga a una cuenta de banco o billetera activa", async () => {
    bankId = await createBankAccount(ctx.userId, { name: "Ahorros" });
    const { id } = await createCard(
      ctx.userId,
      createCardInput.parse({ kind: "DEBIT", name: "Débito Ahorros", network: "MASTERCARD", accountId: bankId }),
    );
    const debit = await card(id);
    expect(debit).toMatchObject({ kind: "DEBIT", credit: null, debit: { spentThisMonth: 0 } });
    expect(debit.account.id).toBe(bankId);

    const cash = await db.account.create({ data: { userId: ctx.userId, type: "CASH", name: "Efectivo" } });
    await expect(
      createCard(ctx.userId, createCardInput.parse({ kind: "DEBIT", name: "Débito efectivo", accountId: cash.id })),
    ).rejects.toThrow("cuenta de banco o billetera");
    const archived = await createBankAccount(ctx.userId, { name: "Vieja" });
    await db.account.update({ where: { id: archived }, data: { archived: true } });
    await expect(
      createCard(ctx.userId, createCardInput.parse({ kind: "DEBIT", name: "Débito viejo", accountId: archived })),
    ).rejects.toThrow("archivada");
  });

  it("el gasto del mes de una tarjeta de débito cuenta solo lo hecho con ella", async () => {
    const debit = (await listCards(ctx.userId)).find((c) => c.kind === "DEBIT")!;
    await db.transaction.create({
      data: {
        userId: ctx.userId,
        type: "EXPENSE",
        date: toDbDate(todayIso()),
        amount: 45_000,
        accountId: bankId,
        cardId: debit.id,
      },
    });
    await db.transaction.create({
      data: { userId: ctx.userId, type: "EXPENSE", date: toDbDate(todayIso()), amount: 10_000, accountId: bankId },
    });
    expect((await card(debit.id)).debit).toEqual({ spentThisMonth: 45_000 });
  });

  it("intereses y cuota de manejo suben la deuda (FEE); una devolución la baja (INCOME en Reembolsos)", async () => {
    const refunds = await db.category.create({ data: { userId: ctx.userId, kind: "INCOME", name: "Reembolsos" } });
    const charge = (kind: string, amount: number) =>
      recordCardCharge(ctx.userId, cardChargeInput.parse({ cardId: visaId, kind, amount, date: "2026-12-01" }));
    await charge("INTEREST", 25_000);
    await charge("HANDLING_FEE", 30_000);
    const { id: refundId } = await charge("REFUND", 50_000);

    const visa = await card(visaId);
    expect(visa.credit?.debt).toBe(800_000 + 25_000 + 30_000 - 50_000);
    const refund = await db.transaction.findUniqueOrThrow({ where: { id: refundId } });
    expect(refund).toMatchObject({
      type: "INCOME",
      categoryId: refunds.id,
      cardId: visaId,
      note: "Devolución o reverso · Visa Oro",
    });
    const fees = await db.transaction.findMany({ where: { cardId: visaId, type: "FEE" }, orderBy: { amount: "asc" } });
    expect(fees.map((f) => [toNumber(f.amount), f.note])).toEqual([
      [25_000, "Intereses · Visa Oro"],
      [30_000, "Cuota de manejo · Visa Oro"],
    ]);
  });

  it("los cargos son solo para tarjetas de crédito y no con fecha futura", async () => {
    const debit = (await listCards(ctx.userId)).find((c) => c.kind === "DEBIT")!;
    await expect(
      recordCardCharge(
        ctx.userId,
        cardChargeInput.parse({ cardId: debit.id, kind: "INTEREST", amount: 1, date: "2026-12-01" }),
      ),
    ).rejects.toThrow("solo para tarjetas de crédito");
    await expect(
      recordCardCharge(
        ctx.userId,
        cardChargeInput.parse({ cardId: visaId, kind: "INTEREST", amount: 1, date: "2999-01-01" }),
      ),
    ).rejects.toThrow("no puede ser futura");
  });

  it("cambiar la fecha de corte agrega una regla al historial; la misma fecha la reemplaza", async () => {
    const cycle = (effectiveFrom: string, closingDay: number, dueValue = 5) =>
      cardCycleInput.parse({ cardId: visaId, effectiveFrom, closingDay, dueMode: "DAY", dueValue });
    await setCardCycle(ctx.userId, cycle("2027-01-01", 25));
    await setCardCycle(ctx.userId, cycle("2027-01-01", 28, 10));
    const detail = (await getCardDetail(ctx.userId, visaId))!;
    expect(detail.cycles.map((c) => [c.effectiveFrom, c.closingDay, c.dueDay, c.dueDaysAfterClosing])).toEqual([
      ["2027-01-01", 28, 10, null],
      ["2026-11-01", 15, null, 15],
    ]);
    // Hoy sigue vigente la regla vieja.
    expect(detail.credit?.cycle?.closingDay).toBe(15);
  });

  it("la nueva fecha no puede aplicar antes del inicio de la tarjeta ni en un extracto ya cerrado", async () => {
    const cycle = (effectiveFrom: string) =>
      cardCycleInput.parse({ cardId: visaId, effectiveFrom, closingDay: 20, dueMode: "DAYS_AFTER", dueValue: 12 });
    await expect(setCardCycle(ctx.userId, cycle("2026-10-01"))).rejects.toThrow("se registra desde el 01/11/2026");
    await db.cardStatement.create({
      data: {
        cardId: visaId,
        periodStart: toDbDate("2026-11-01"),
        closingDate: toDbDate("2026-11-15"),
        dueDate: toDbDate("2026-11-30"),
        statementBalance: 800_000,
      },
    });
    await expect(setCardCycle(ctx.userId, cycle("2026-11-15"))).rejects.toThrow("extracto cerrado el 15/11/2026");
    await setCardCycle(ctx.userId, cycle("2026-11-16"));
    expect((await getCardDetail(ctx.userId, visaId))!.cycles).toHaveLength(3);
  });

  it("borrar reglas: no la primera ni la única, ni una que ya cerró extractos", async () => {
    const detail = (await getCardDetail(ctx.userId, visaId))!;
    const [jan, nov16, first] = detail.cycles;
    await expect(deleteCardCycle(ctx.userId, visaId, first.id)).rejects.toThrow("primera fecha de corte");
    await deleteCardCycle(ctx.userId, visaId, jan.id);
    await deleteCardCycle(ctx.userId, visaId, nov16.id);
    expect((await getCardDetail(ctx.userId, visaId))!.cycles).toHaveLength(1);
    await expect(deleteCardCycle(ctx.userId, visaId, first.id)).rejects.toThrow("al menos una fecha de corte");
  });

  it("el detalle trae el último extracto con su estado y los movimientos de la tarjeta", async () => {
    const detail = (await getCardDetail(ctx.userId, visaId))!;
    expect(detail.statements).toHaveLength(1);
    expect(detail.credit?.lastStatement).toMatchObject({
      closingDate: "2026-11-15",
      statementBalance: 800_000,
      state: { status: "OVERDUE", paid: 0, remaining: 800_000 },
    });
    expect(detail.transactions.map((t) => t.type).sort()).toEqual(["FEE", "FEE", "INCOME"]);
  });

  it("editar renombra también la cuenta de la tarjeta y cambia el cupo", async () => {
    await updateCard(
      ctx.userId,
      updateCardInput.parse({
        id: visaId,
        name: "Visa Platino",
        network: "VISA",
        last4: "9876",
        institutionId: ctx.institutionId,
        creditLimit: 8_000_000,
      }),
    );
    const visa = await card(visaId);
    expect(visa).toMatchObject({ name: "Visa Platino", last4: "9876", account: { name: "Visa Platino" } });
    expect(visa.credit?.available).toBe(8_000_000 - 805_000);
  });

  it("archivar una tarjeta de crédito archiva su cuenta; reactivarla la devuelve", async () => {
    await setCardArchived(ctx.userId, visaId, true);
    let visa = await card(visaId);
    expect([visa.archived, visa.account.archived]).toEqual([true, true]);
    expect((await listCards(ctx.userId)).some((c) => c.id === visaId)).toBe(false);
    await setCardArchived(ctx.userId, visaId, false);
    visa = await card(visaId);
    expect([visa.archived, visa.account.archived]).toEqual([false, false]);
  });

  it("solo se borran tarjetas sin movimientos (la de crédito con su cuenta)", async () => {
    await expect(deleteCard(ctx.userId, visaId)).rejects.toThrow("Archívala");
    const debit = (await listCards(ctx.userId)).find((c) => c.kind === "DEBIT")!;
    await expect(deleteCard(ctx.userId, debit.id)).rejects.toThrow("Archívala");

    const { id: fresh } = await createCard(ctx.userId, credit({ name: "Nueva", currentDebt: 0 }));
    const accountId = (await card(fresh)).account.id;
    await deleteCard(ctx.userId, fresh);
    expect(await db.card.count({ where: { id: fresh } })).toBe(0);
    expect(await db.account.count({ where: { id: accountId } })).toBe(0);

    const { id: freshDebit } = await createCard(
      ctx.userId,
      createCardInput.parse({ kind: "DEBIT", name: "Débito sin uso", accountId: bankId }),
    );
    await deleteCard(ctx.userId, freshDebit);
    expect(await db.account.count({ where: { id: bankId } })).toBe(1);
  });
});
