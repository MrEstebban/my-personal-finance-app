import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addMonths, monthKey, todayIso, toDbDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { getNetWorth } from "@/modules/dashboard/queries";
import { createTransaction, deleteTransaction } from "@/modules/transactions/service";
import { transactionInput } from "@/modules/transactions/schemas";
import { loadLoan, syncLoanInterest } from "./ledger";
import { getLoanDetail, getLoansOverview, listLoans } from "./queries";
import { createLoanInput, loanMovementInput, updateLoanInput, writeOffLoanInput } from "./schemas";
import {
  createLoan,
  deleteLoan,
  lendMore,
  recordLoanPayment,
  setLoanArchived,
  undoLoanWriteOff,
  updateLoan,
  writeOffLoan,
} from "./service";

/**
 * Préstamos (paso 19.3) contra la BD: crear (con cuenta o como saldo inicial), intereses causados una sola vez y
 * recalculados por movimientos con fecha anterior, abonos que pagan primero intereses, las dos bases, cuotas fijas y
 * atrasos, cerrar y deshacer, archivar y borrar, validaciones, atomicidad y otro usuario.
 */
const ctx = setupTestUser();
const today = todayIso();

const create = (input: Record<string, unknown>) =>
  createLoan(ctx.userId, createLoanInput.parse({ direction: "RECEIVABLE", monthlyRatePct: 2, ...input }));
const pay = (id: string, accountId: string, amount: number, date: string) =>
  recordLoanPayment(ctx.userId, loanMovementInput.parse({ id, accountId, amount, date }));
const detail = async (id: string) => (await getLoanDetail(ctx.userId, id))!;

/** Intereses registrados de un préstamo (movimientos del sistema), en orden. */
const interests = async (loanId: string) =>
  (
    await db.transaction.findMany({
      where: { accountId: loanId, type: { in: ["YIELD", "FEE"] }, source: "SYSTEM" },
      orderBy: { date: "asc" },
      select: { date: true, amount: true, type: true, note: true },
    })
  ).map((t) => ({ date: t.date.toISOString().slice(0, 10), amount: toNumber(t.amount), type: t.type, note: t.note }));

describe("Préstamos: servicio", () => {
  let bankId = "";
  let juan = "";
  let juanPayment = "";

  it("prestar desde el banco: la plata sale del banco y los intereses de los meses cerrados se causan una vez", async () => {
    bankId = await createBankAccount(ctx.userId, { name: "Nómina", openingBalance: 10_000_000 });
    ({ id: juan } = await create({ counterparty: "Juan", amount: 1_000_000, date: "2026-09-05", accountId: bankId }));
    expect(await balanceOf(ctx.userId, bankId)).toBe(9_000_000);

    const first = await interests(juan);
    expect(first.slice(0, 3)).toEqual([
      { date: "2026-10-05", amount: 20_000, type: "YIELD", note: "Intereses al 05/10/2026 · Juan" },
      { date: "2026-11-05", amount: 20_000, type: "YIELD", note: "Intereses al 05/11/2026 · Juan" },
      { date: "2026-12-05", amount: 20_000, type: "YIELD", note: "Intereses al 05/12/2026 · Juan" },
    ]);
    const loan = await detail(juan);
    expect(loan).toMatchObject({
      name: "Préstamo a Juan",
      direction: "RECEIVABLE",
      counterparty: "Juan",
      unrecordedInterest: 0,
    });
    expect(loan.terms).toMatchObject({ interestDay: 5, interestBase: "OUTSTANDING", repayment: "FLEXIBLE" });
    // Lo que se debe sale del libro: el saldo de la cuenta del préstamo.
    expect(loan.owed).toBe(await balanceOf(ctx.userId, juan));
  });

  it("un abono con fecha pasada paga primero los intereses y recalcula los meses siguientes", async () => {
    const result = await pay(juan, bankId, 420_000, "2026-10-20");
    juanPayment = result.id;
    expect(result).toMatchObject({ toInterest: 20_000, toPrincipal: 400_000 });
    // El abono del 20/10 cuenta desde el periodo que empieza el 5/11: 600.000 × 2 %.
    expect((await interests(juan)).slice(0, 3).map((i) => i.amount)).toEqual([20_000, 20_000, 12_000]);
    const loan = await detail(juan);
    expect(loan).toMatchObject({ principal: 600_000, paid: 420_000 });
    expect(loan.payments[0]).toMatchObject({ id: juanPayment, toInterest: 20_000, toPrincipal: 400_000 });
    expect(loan.owed).toBe(await balanceOf(ctx.userId, juan));
    expect(await balanceOf(ctx.userId, bankId)).toBe(9_420_000);
  });

  it("borrar el abono desde Movimientos recalcula; un interés borrado a mano no vuelve", async () => {
    await deleteTransaction(ctx.userId, juanPayment);
    expect((await interests(juan)).slice(0, 3).map((i) => i.amount)).toEqual([20_000, 20_000, 20_000]);

    const november = await db.transaction.findFirstOrThrow({
      where: { accountId: juan, type: "YIELD", date: toDbDate("2026-11-05") },
    });
    await deleteTransaction(ctx.userId, november.id);
    await pay(juan, bankId, 50_000, "2026-12-01");
    expect((await interests(juan)).some((i) => i.date === "2026-11-05")).toBe(false);
    expect((await detail(juan)).owed).toBe(await balanceOf(ctx.userId, juan));
  });

  it("un abono menor que los intereses pendientes no baja el capital", async () => {
    const { id } = await create({ counterparty: "Pedro", amount: 500_000, date: "2026-10-01", accountId: bankId });
    const result = await pay(id, bankId, 5_000, "2026-11-10");
    expect(result).toMatchObject({ toInterest: 5_000, toPrincipal: 0 });
    expect((await detail(id)).principal).toBe(500_000);
  });

  it("sobre el monto prestado: el interés no baja con los abonos", async () => {
    const { id } = await create({
      counterparty: "Ana",
      amount: 1_000_000,
      date: "2026-09-05",
      accountId: bankId,
      interestBase: "ORIGINAL",
    });
    await pay(id, bankId, 420_000, "2026-10-20");
    expect((await interests(id)).slice(0, 3).map((i) => i.amount)).toEqual([20_000, 20_000, 20_000]);
  });

  it("sin interés y con fecha esperada: no se causa nada y pasada la fecha queda atrasado; prestar más sube el capital", async () => {
    const { id } = await create({
      counterparty: "Luis",
      amount: 300_000,
      date: "2026-09-01",
      accountId: bankId,
      monthlyRatePct: 0,
      expectedPayoffDate: "2026-12-01",
    });
    expect(await interests(id)).toEqual([]);
    expect(await detail(id)).toMatchObject({
      owed: 300_000,
      status: "OVERDUE",
      nextDue: { date: "2026-12-01", amount: 300_000, installment: null },
    });
    await lendMore(ctx.userId, loanMovementInput.parse({ id, accountId: bankId, amount: 100_000, date: "2026-12-10" }));
    expect(await detail(id)).toMatchObject({ owed: 400_000, disbursed: 400_000 });
  });

  it("debo: me prestan a mi cuenta, los intereses son gasto financiero (FEE) y el saldo es una deuda", async () => {
    const before = await balanceOf(ctx.userId, bankId);
    const { id } = await createLoan(
      ctx.userId,
      createLoanInput.parse({
        direction: "PAYABLE",
        counterparty: "Mamá",
        amount: 2_000_000,
        date: "2026-10-10",
        accountId: bankId,
        monthlyRatePct: 1,
      }),
    );
    expect(await balanceOf(ctx.userId, bankId)).toBe(before + 2_000_000);
    expect((await interests(id)).slice(0, 2)).toMatchObject([
      { date: "2026-11-10", amount: 20_000, type: "FEE" },
      { date: "2026-12-10", amount: 20_000, type: "FEE" },
    ]);
    const result = await pay(id, bankId, 500_000, "2026-12-15");
    expect(result).toMatchObject({ toInterest: 40_000, toPrincipal: 460_000 });
    const loan = await detail(id);
    expect(loan).toMatchObject({ name: "Deuda con Mamá", direction: "PAYABLE", principal: 1_540_000 });
    expect(loan.owed).toBe(-(await balanceOf(ctx.userId, id)));
    expect((await getNetWorth(ctx.userId)).liabilities).toBeGreaterThanOrEqual(loan.owed);
  });

  it("un préstamo que ya existía entra como saldo inicial (sin mover el banco)", async () => {
    const before = await balanceOf(ctx.userId, bankId);
    const { id } = await create({ counterparty: "Carlos", amount: 250_000, date: "2026-12-01", monthlyRatePct: 0 });
    expect(await balanceOf(ctx.userId, bankId)).toBe(before);
    expect(await balanceOf(ctx.userId, id)).toBe(250_000);
    expect((await detail(id)).owed).toBe(250_000);
  });

  it("cuotas fijas: atrasado con cuotas vencidas; al pagarlas queda al día y la próxima es la siguiente", async () => {
    const month = monthKey(today);
    const { id } = await create({
      counterparty: "Sofía",
      amount: 1_200_000,
      date: `${addMonths(month, -3)}-15`,
      accountId: bankId,
      monthlyRatePct: 0,
      repayment: "INSTALLMENTS",
      installments: 4,
      firstDueDate: `${addMonths(month, -2)}-01`,
    });
    const before = await detail(id);
    expect(before.installments.map((i) => i.payment)).toEqual([300_000, 300_000, 300_000, 300_000]);
    expect(before.overdueInstallments).toBeGreaterThanOrEqual(2);
    expect(before).toMatchObject({ status: "OVERDUE", nextDue: { installment: 1, amount: 300_000 } });

    await pay(id, bankId, 900_000, today);
    const after = await detail(id);
    expect(after.installments.map((i) => i.status)).toEqual(["PAID", "PAID", "PAID", "PENDING"]);
    expect(after).toMatchObject({
      status: "CURRENT",
      nextDue: { installment: 4, amount: 300_000, date: `${addMonths(month, 1)}-01` },
    });
  });

  it("dar por perdido cierra el saldo con un gasto en Préstamos incobrables; se puede deshacer", async () => {
    const { id } = await create({ counterparty: "Rosa", amount: 400_000, date: "2026-10-01", accountId: bankId });
    const { amount } = await writeOffLoan(ctx.userId, writeOffLoanInput.parse({ id, date: "2026-12-10" }));
    // 400.000 + intereses del 1/11 y del 1/12 (8.000 cada uno).
    expect(amount).toBe(416_000);
    const loss = await db.transaction.findFirstOrThrow({
      where: { accountId: id, type: "EXPENSE" },
      include: { category: true },
    });
    expect(loss.category?.name).toBe("Préstamos incobrables");
    expect(await detail(id)).toMatchObject({ owed: 0, status: "WRITTEN_OFF", writtenOffAt: "2026-12-10" });
    expect((await interests(id)).every((i) => i.date <= "2026-12-10")).toBe(true);
    // Los meses siguientes no reabren el préstamo: el periodo en curso al cerrarlo ya no se causa.
    const later = await db.$transaction(async (tx) =>
      syncLoanInterest(tx, (await loadLoan(tx, ctx.userId, id))!, "2027-03-01"),
    );
    expect(later).toBe(0);
    await expect(writeOffLoan(ctx.userId, writeOffLoanInput.parse({ id, date: "2026-12-11" }))).rejects.toThrow(
      "ya está cerrado",
    );

    await undoLoanWriteOff(ctx.userId, id);
    expect(await db.transaction.count({ where: { id: loss.id } })).toBe(0);
    expect(await detail(id)).toMatchObject({ owed: await balanceOf(ctx.userId, id), writtenOffAt: null });

    // Borrar el movimiento del cierre desde Movimientos también reabre el préstamo.
    const { id: lossId } = await writeOffLoan(ctx.userId, writeOffLoanInput.parse({ id, date: "2026-12-10" }));
    await deleteTransaction(ctx.userId, lossId);
    expect(await detail(id)).toMatchObject({ writtenOffAt: null, status: expect.not.stringMatching("WRITTEN_OFF") });
    expect((await detail(id)).owed).toBeGreaterThan(0);
  });

  it("me la perdonaron (debo): ingreso en Deudas perdonadas", async () => {
    const { id } = await createLoan(
      ctx.userId,
      createLoanInput.parse({ direction: "PAYABLE", counterparty: "Tío", amount: 150_000, date: "2026-12-01" }),
    );
    await writeOffLoan(ctx.userId, writeOffLoanInput.parse({ id, date: today }));
    const gift = await db.transaction.findFirstOrThrow({
      where: { accountId: id, type: "INCOME" },
      include: { category: true },
    });
    expect(gift.category).toMatchObject({ name: "Deudas perdonadas", kind: "INCOME" });
    expect(await detail(id)).toMatchObject({ owed: 0, status: "WRITTEN_OFF" });
  });

  it("editar las condiciones recalcula los intereses desde el inicio", async () => {
    const { id } = await create({ counterparty: "Elena", amount: 1_000_000, date: "2026-10-05", accountId: bankId });
    expect((await interests(id))[0].amount).toBe(20_000);
    await updateLoan(
      ctx.userId,
      updateLoanInput.parse({ id, counterparty: "Elena", name: "Préstamo a Elena", monthlyRatePct: 3 }),
    );
    expect((await interests(id)).map((i) => i.amount).slice(0, 2)).toEqual([30_000, 30_000]);
  });

  it("un movimiento hecho desde Movimientos hacia el préstamo cuenta como prestar más", async () => {
    const { id } = await create({ counterparty: "Diego", amount: 1_000_000, date: "2026-10-05", accountId: bankId });
    await createTransaction(
      ctx.userId,
      transactionInput.parse({
        type: "TRANSFER",
        accountId: bankId,
        counterpartAccountId: id,
        amount: 500_000,
        date: "2026-10-20",
      }),
    );
    expect((await interests(id)).slice(0, 2).map((i) => i.amount)).toEqual([20_000, 30_000]);
  });

  it("archivar solo sin saldo; borrar solo sin abonos (y se lleva la transferencia inicial)", async () => {
    await expect(setLoanArchived(ctx.userId, juan, true)).rejects.toThrow("aún tiene saldo");
    await expect(deleteLoan(ctx.userId, juan)).rejects.toThrow("ya tiene abonos");

    const before = await balanceOf(ctx.userId, bankId);
    const { id } = await create({ counterparty: "Error", amount: 70_000, date: today, accountId: bankId });
    expect(await balanceOf(ctx.userId, bankId)).toBe(before - 70_000);
    await deleteLoan(ctx.userId, id);
    expect(await balanceOf(ctx.userId, bankId)).toBe(before);

    const { id: paidOff } = await create({
      counterparty: "Saldado",
      amount: 10_000,
      date: today,
      accountId: bankId,
      monthlyRatePct: 0,
    });
    await pay(paidOff, bankId, 10_000, today);
    expect((await detail(paidOff)).status).toBe("SETTLED");
    await setLoanArchived(ctx.userId, paidOff, true);
    expect((await listLoans(ctx.userId)).some((l) => l.id === paidOff)).toBe(false);
    expect((await listLoans(ctx.userId, { includeArchived: true })).some((l) => l.id === paidOff)).toBe(true);
  });

  it("validaciones: abono por encima de lo que se debe, fechas, cuentas y condiciones", async () => {
    await expect(pay(juan, bankId, 99_000_000, today)).rejects.toThrow("supera lo que se debe");
    await expect(pay(juan, bankId, 1_000, "2999-01-01")).rejects.toThrow("no puede ser futura");
    await expect(pay(juan, bankId, 1_000, "2026-09-01")).rejects.toThrow("El préstamo empezó el 05/09/2026");

    const usd = await createBankAccount(ctx.userId, { name: "USD", currency: "USD" });
    await expect(pay(juan, usd, 1_000, today)).rejects.toThrow("en pesos");
    const [other] = (await listLoans(ctx.userId)).filter((l) => l.id !== juan);
    await expect(pay(juan, other.id, 1_000, today)).rejects.toThrow("banco, billetera, efectivo o cajita");

    expect(() =>
      createLoanInput.parse({
        direction: "RECEIVABLE",
        counterparty: "X",
        amount: 1,
        date: "2026-10-01",
        repayment: "INSTALLMENTS",
        installments: 3,
      }),
    ).toThrow("Escribe la fecha de la primera cuota");
    expect(() =>
      createLoanInput.parse({
        direction: "RECEIVABLE",
        counterparty: "X",
        amount: 1,
        date: "2026-10-01",
        monthlyRatePct: 80,
      }),
    ).toThrow("Revisa la tasa");
  });

  it("nada a medias si algo falla; otro usuario no ve ni toca los préstamos", async () => {
    const loansBefore = await db.account.count({
      where: { userId: ctx.userId, type: { in: ["LOAN_RECEIVABLE", "LOAN_PAYABLE"] } },
    });
    await expect(create({ counterparty: "Nadie", amount: 1_000, date: today, accountId: "no-existe" })).rejects.toThrow(
      "La cuenta no existe",
    );
    expect(
      await db.account.count({ where: { userId: ctx.userId, type: { in: ["LOAN_RECEIVABLE", "LOAN_PAYABLE"] } } }),
    ).toBe(loansBefore);

    const other = await db.user.create({
      data: { username: `itest-otro-${Date.now()}`, displayName: "Otro", passwordHash: "x" },
    });
    try {
      await expect(
        recordLoanPayment(other.id, loanMovementInput.parse({ id: juan, accountId: bankId, amount: 1, date: today })),
      ).rejects.toThrow("El préstamo no existe");
      expect(await getLoanDetail(other.id, juan)).toBeNull();
      expect(await listLoans(other.id)).toEqual([]);
    } finally {
      await db.user.delete({ where: { id: other.id } });
    }
  });

  it("resumen: me deben, debo, próximos cobro y pago y atrasados", async () => {
    const overview = await getLoansOverview(ctx.userId);
    const loans = (await listLoans(ctx.userId)).filter((l) => l.owed > 0);
    const sum = (d: string) =>
      Math.round(loans.filter((l) => l.direction === d).reduce((s, l) => s + l.owed, 0) * 100) / 100;
    expect(overview.receivable).toEqual({
      total: sum("RECEIVABLE"),
      count: loans.filter((l) => l.direction === "RECEIVABLE").length,
    });
    expect(overview.payable.total).toBe(sum("PAYABLE"));
    expect(overview.overdueCount).toBeGreaterThanOrEqual(1);
    expect(overview.nextCollection).toMatchObject({ name: expect.any(String), amount: expect.any(Number) });
  });
});
