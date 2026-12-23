import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { toDbDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { getNetWorth } from "@/modules/dashboard/queries";

/**
 * Modelo de datos de préstamos (paso 19.1) contra la BD: lo que se debe sale del mismo libro contable (desembolsos y
 * abonos son transferencias, intereses `YIELD`/`FEE`), restricciones únicas y qué pasa al borrar. Los servicios
 * llegan en 19.3; aquí se escribe directo con Prisma para probar el esquema.
 */
const ctx = setupTestUser();

async function loanAccount(type: "LOAN_RECEIVABLE" | "LOAN_PAYABLE", counterparty: string, openingBalance = 0) {
  return db.account.create({
    data: {
      userId: ctx.userId,
      type,
      name: `${type === "LOAN_RECEIVABLE" ? "Préstamo a" : "Deuda con"} ${counterparty}`,
      openingBalance,
      openingDate: toDbDate("2026-10-05"),
      loan: { create: { counterparty, startDate: toDbDate("2026-10-05"), interestDay: 5 } },
    },
    include: { loan: true },
  });
}

const tx = (data: {
  type: "TRANSFER" | "YIELD" | "FEE" | "INCOME" | "EXPENSE";
  accountId: string;
  amount: number;
  date: string;
  counterpartAccountId?: string;
}) =>
  db.transaction.create({
    data: {
      userId: ctx.userId,
      ...data,
      date: toDbDate(data.date),
      source: data.type === "TRANSFER" ? "WEB" : "SYSTEM",
    },
  });

describe("Préstamos: esquema de datos", () => {
  let bankId = "";

  it("me deben: prestar y abonar son transferencias e interés es un rendimiento; las condiciones toman sus valores por defecto", async () => {
    bankId = await createBankAccount(ctx.userId, { name: "Nómina", openingBalance: 3_000_000 });
    const juan = await loanAccount("LOAN_RECEIVABLE", "Juan");
    expect(juan.loan).toMatchObject({ interestBase: "OUTSTANDING", repayment: "FLEXIBLE", installments: null });
    expect(toNumber(juan.loan!.monthlyRate)).toBe(0);

    await tx({
      type: "TRANSFER",
      accountId: bankId,
      counterpartAccountId: juan.id,
      amount: 1_000_000,
      date: "2026-10-05",
    });
    await tx({ type: "YIELD", accountId: juan.id, amount: 20_000, date: "2026-11-05" });
    await tx({
      type: "TRANSFER",
      accountId: juan.id,
      counterpartAccountId: bankId,
      amount: 300_000,
      date: "2026-11-10",
    });

    expect(await balanceOf(ctx.userId, juan.id)).toBe(720_000);
    expect(await balanceOf(ctx.userId, bankId)).toBe(2_300_000);
  });

  it("debo: el saldo es negativo, los intereses lo hacen más negativo y los abonos lo acercan a 0", async () => {
    const mama = await loanAccount("LOAN_PAYABLE", "Mamá", -2_000_000);
    await tx({ type: "FEE", accountId: mama.id, amount: 40_000, date: "2026-11-05" });
    await tx({
      type: "TRANSFER",
      accountId: bankId,
      counterpartAccountId: mama.id,
      amount: 500_000,
      date: "2026-11-20",
    });
    expect(await balanceOf(ctx.userId, mama.id)).toBe(-1_540_000);
  });

  it("patrimonio: lo que me deben suma como activo y lo que debo resta como pasivo", async () => {
    const nw = await getNetWorth(ctx.userId);
    // Banco 1.800.000 (3.000.000 − 1.000.000 + 300.000 − 500.000) + me deben 720.000 − debo 1.540.000.
    expect(nw.total).toBe(980_000);
    expect(nw.liabilities).toBe(1_540_000);
    expect(nw.byType.find((t) => t.type === "LOAN_RECEIVABLE")?.value).toBe(720_000);
  });

  it("un interés por préstamo y periodo; borrar su movimiento deja la marca (no se vuelve a causar)", async () => {
    const pedro = await loanAccount("LOAN_RECEIVABLE", "Pedro");
    const interest = await tx({ type: "YIELD", accountId: pedro.id, amount: 10_000, date: "2026-11-05" });
    const charge = await db.loanInterestCharge.create({
      data: { accountId: pedro.id, periodEnd: toDbDate("2026-11-05"), transactionId: interest.id },
    });
    await expect(
      db.loanInterestCharge.create({ data: { accountId: pedro.id, periodEnd: toDbDate("2026-11-05") } }),
    ).rejects.toThrow();
    // El mismo movimiento no puede ser el interés de dos periodos.
    await expect(
      db.loanInterestCharge.create({
        data: { accountId: pedro.id, periodEnd: toDbDate("2026-12-05"), transactionId: interest.id },
      }),
    ).rejects.toThrow();

    await db.transaction.delete({ where: { id: interest.id } });
    expect(await db.loanInterestCharge.findUnique({ where: { id: charge.id } })).toMatchObject({ transactionId: null });
  });

  it("dar por perdido enlaza el gasto; borrarlo deja el préstamo sin ese enlace", async () => {
    const ana = await loanAccount("LOAN_RECEIVABLE", "Ana", 200_000);
    const loss = await tx({ type: "EXPENSE", accountId: ana.id, amount: 200_000, date: "2026-12-01" });
    await db.loanDetails.update({
      where: { accountId: ana.id },
      data: { writtenOffAt: toDbDate("2026-12-01"), writeOffTransactionId: loss.id },
    });
    expect(await balanceOf(ctx.userId, ana.id)).toBe(0);

    await db.transaction.delete({ where: { id: loss.id } });
    expect(await db.loanDetails.findUniqueOrThrow({ where: { accountId: ana.id } })).toMatchObject({
      writeOffTransactionId: null,
    });
  });

  it("borrar la cuenta del préstamo borra la ficha, sus intereses causados y sus movimientos", async () => {
    const luis = await loanAccount("LOAN_RECEIVABLE", "Luis");
    await tx({
      type: "TRANSFER",
      accountId: bankId,
      counterpartAccountId: luis.id,
      amount: 100_000,
      date: "2026-12-01",
    });
    const interest = await tx({ type: "YIELD", accountId: luis.id, amount: 2_000, date: "2026-12-05" });
    await db.loanInterestCharge.create({
      data: { accountId: luis.id, periodEnd: toDbDate("2026-12-05"), transactionId: interest.id },
    });

    await db.account.delete({ where: { id: luis.id } });
    expect(await db.loanDetails.count({ where: { accountId: luis.id } })).toBe(0);
    expect(await db.loanInterestCharge.count({ where: { accountId: luis.id } })).toBe(0);
    expect(
      await db.transaction.count({ where: { OR: [{ accountId: luis.id }, { counterpartAccountId: luis.id }] } }),
    ).toBe(0);
  });

  it("la preferencia de recordatorios de préstamos empieza en 3 días", async () => {
    const user = await db.user.findUniqueOrThrow({ where: { id: ctx.userId } });
    expect(user.loanReminderDays).toBe(3);
  });
});
