import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { todayIso } from "@/lib/dates";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { listAccountOptions } from "@/modules/accounts/queries";
import { getNetWorth, getNetWorthHistory } from "@/modules/dashboard/queries";
import { createRecurringRule } from "@/modules/recurring/service";
import { recurringRuleInput } from "@/modules/recurring/schemas";
import { createTransaction } from "@/modules/transactions/service";
import { transactionInput } from "@/modules/transactions/schemas";
import { getLoanDetail } from "./queries";
import { createLoanInput } from "./schemas";
import { createLoan } from "./service";

/**
 * Préstamos en el resto de la app (paso 19.5): selectores de cuentas, Movimientos (solo transferencias), patrimonio
 * (me deben = activo en su propio grupo, debo = pasivo) e historial, y recurrentes (sin préstamos).
 */
const ctx = setupTestUser();
const today = todayIso();

describe("Préstamos: integración con lo existente", () => {
  let bankId = "";
  let lentId = "";
  let owedId = "";

  it("los selectores de cuentas no ofrecen préstamos, salvo en Movimientos y Registrar", async () => {
    bankId = await createBankAccount(ctx.userId, { name: "Nómina", openingBalance: 5_000_000 });
    ({ id: lentId } = await createLoan(
      ctx.userId,
      createLoanInput.parse({
        direction: "RECEIVABLE",
        counterparty: "Juan",
        amount: 800_000,
        date: today,
        accountId: bankId,
      }),
    ));
    ({ id: owedId } = await createLoan(
      ctx.userId,
      createLoanInput.parse({ direction: "PAYABLE", counterparty: "Mamá", amount: 1_500_000, date: today }),
    ));
    const plain = (await listAccountOptions(ctx.userId)).map((a) => a.id);
    expect(plain).toContain(bankId);
    expect(plain).not.toContain(lentId);
    expect(plain).not.toContain(owedId);
    const withLoans = await listAccountOptions(ctx.userId, { includeLoans: true });
    expect(withLoans.find((a) => a.id === lentId)?.type).toBe("LOAN_RECEIVABLE");
    expect(withLoans.find((a) => a.id === owedId)?.type).toBe("LOAN_PAYABLE");
  });

  it("Movimientos: un préstamo recibe transferencias (prestar o abonar) pero no ingresos ni gastos", async () => {
    await createTransaction(
      ctx.userId,
      transactionInput.parse({
        type: "TRANSFER",
        accountId: bankId,
        counterpartAccountId: lentId,
        amount: 200_000,
        date: today,
      }),
    );
    expect((await getLoanDetail(ctx.userId, lentId))?.disbursed).toBe(1_000_000);
    await createTransaction(
      ctx.userId,
      transactionInput.parse({
        type: "TRANSFER",
        accountId: bankId,
        counterpartAccountId: owedId,
        amount: 500_000,
        date: today,
      }),
    );
    expect((await getLoanDetail(ctx.userId, owedId))?.owed).toBe(1_000_000);

    for (const type of ["INCOME", "EXPENSE"] as const) {
      await expect(
        createTransaction(ctx.userId, transactionInput.parse({ type, accountId: lentId, amount: 1_000, date: today })),
      ).rejects.toThrow("Un préstamo no lleva ingresos ni gastos");
    }
  });

  it("patrimonio: me deben es un activo en su propio grupo; debo es un pasivo; el historial cuadra", async () => {
    const nw = await getNetWorth(ctx.userId);
    const bank = await balanceOf(ctx.userId, bankId);
    // Banco + me deben 1.000.000 − debo 1.000.000.
    expect(nw.total).toBe(bank + 1_000_000 - 1_000_000);
    expect(nw.liabilities).toBe(1_000_000);
    expect(nw.byType.find((t) => t.type === "LOAN_RECEIVABLE")?.value).toBe(1_000_000);
    expect(nw.byType.find((t) => t.type === "LOAN_PAYABLE")?.value).toBe(-1_000_000);
    expect(nw.byInstitution.find((i) => i.key === "loans")).toMatchObject({
      name: "Préstamos que me deben",
      value: 1_000_000,
    });
    expect(nw.byInstitution.some((i) => i.name === "Sin entidad" && i.value < 0)).toBe(false);

    const { points } = await getNetWorthHistory(ctx.userId, { count: 2 });
    const last = points.at(-1)!;
    expect(last.total).toBe(nw.total);
    expect(last.byType.LOAN_RECEIVABLE).toBe(1_000_000);
    expect(last.byType.LOAN_PAYABLE).toBe(-1_000_000);
  });

  it("recurrentes: un préstamo no puede tener ingresos ni gastos recurrentes", async () => {
    await expect(
      createRecurringRule(
        ctx.userId,
        recurringRuleInput.parse({
          name: "Cuota a mamá",
          type: "EXPENSE",
          amount: 100_000,
          accountId: owedId,
          frequency: "MONTHLY",
          nextDate: today,
        }),
      ),
    ).rejects.toThrow("Tipo de cuenta no válido");
    expect(await db.recurringRule.count({ where: { userId: ctx.userId } })).toBe(0);
  });
});
