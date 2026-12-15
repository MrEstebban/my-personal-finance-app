import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { fromDbDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { createTransaction } from "@/modules/transactions/service";
import { transactionInput } from "@/modules/transactions/schemas";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { getFundDetail } from "./queries";
import { createFund, deleteFund, deleteFundSnapshot, resyncFund, saveFundSnapshot } from "./service";
import { fundInput, fundSnapshotInput } from "./schemas";

/**
 * Extractos de un fondo contra la BD: cada extracto genera (o ajusta) un YIELD
 * para que el saldo de la app cuadre con el del extracto, también al editar,
 * borrar o registrar movimientos con fecha anterior.
 */
const ctx = setupTestUser();

async function snapshotYields(fundId: string) {
  const rows = await db.fundSnapshot.findMany({
    where: { fundId },
    orderBy: { date: "asc" },
    include: { yieldTransaction: true },
  });
  return Object.fromEntries(
    rows.map((s) => [fromDbDate(s.date), s.yieldTransaction ? toNumber(s.yieldTransaction.amount) : 0]),
  );
}

const snapshot = (fundId: string, date: string, balance: number, originalDate?: string) =>
  fundSnapshotInput.parse({ fundId, date, balance, originalDate });

const transfer = (from: string, to: string, amount: number, date: string) =>
  transactionInput.parse({ type: "TRANSFER", accountId: from, counterpartAccountId: to, amount, date });

describe("Fondos: extractos y rendimientos", () => {
  let bankId = "";
  let fundId = "";

  it("cada extracto registra el rendimiento por la diferencia (también negativo)", async () => {
    bankId = await createBankAccount(ctx.userId, { openingBalance: 5_000_000 });
    ({ id: fundId } = await createFund(
      ctx.userId,
      fundInput.parse({ name: "Fondo de prueba", openingBalance: 1_000_000, openingDate: "2026-01-01" }),
    ));

    expect((await saveFundSnapshot(ctx.userId, snapshot(fundId, "2026-01-31", 1_010_000))).yieldAmount).toBe(10_000);
    await createTransaction(ctx.userId, transfer(bankId, fundId, 500_000, "2026-02-10"));
    expect((await saveFundSnapshot(ctx.userId, snapshot(fundId, "2026-02-28", 1_522_000))).yieldAmount).toBe(12_000);
    expect((await saveFundSnapshot(ctx.userId, snapshot(fundId, "2026-03-31", 1_500_000))).yieldAmount).toBe(-22_000);

    expect(await balanceOf(ctx.userId, fundId)).toBe(1_500_000);
    expect(await balanceOf(ctx.userId, bankId)).toBe(4_500_000);
    expect(await snapshotYields(fundId)).toEqual({ "2026-01-31": 10_000, "2026-02-28": 12_000, "2026-03-31": -22_000 });
  });

  it("guardar de nuevo el mismo extracto no duplica el rendimiento", async () => {
    await saveFundSnapshot(ctx.userId, snapshot(fundId, "2026-02-28", 1_522_000));
    const yields = await db.transaction.count({ where: { accountId: fundId, type: "YIELD" } });
    expect(yields).toBe(3);
    expect(await balanceOf(ctx.userId, fundId)).toBe(1_500_000);
  });

  it("editar un extracto intermedio reajusta los siguientes", async () => {
    await saveFundSnapshot(ctx.userId, snapshot(fundId, "2026-01-31", 1_015_000, "2026-01-31"));
    expect(await snapshotYields(fundId)).toEqual({ "2026-01-31": 15_000, "2026-02-28": 7_000, "2026-03-31": -22_000 });
    expect(await balanceOf(ctx.userId, fundId)).toBe(1_500_000);
  });

  it("cambiar la fecha de un extracto mueve su rendimiento", async () => {
    await saveFundSnapshot(ctx.userId, snapshot(fundId, "2026-03-30", 1_500_000, "2026-03-31"));
    expect(await snapshotYields(fundId)).toEqual({ "2026-01-31": 15_000, "2026-02-28": 7_000, "2026-03-30": -22_000 });
    const moved = await db.transaction.findFirstOrThrow({
      where: { accountId: fundId, type: "YIELD", amount: -22_000 },
    });
    expect(fromDbDate(moved.date)).toBe("2026-03-30");
  });

  it("borrar un extracto borra su rendimiento y recalcula el siguiente", async () => {
    const jan = await db.fundSnapshot.findFirstOrThrow({ where: { fundId, date: new Date("2026-01-31") } });
    await deleteFundSnapshot(ctx.userId, jan.id);
    expect(await snapshotYields(fundId)).toEqual({ "2026-02-28": 22_000, "2026-03-30": -22_000 });
    expect(await balanceOf(ctx.userId, fundId)).toBe(1_500_000);
  });

  it("un retiro con fecha anterior descuadra y resyncFund lo corrige", async () => {
    await createTransaction(ctx.userId, transfer(fundId, bankId, 100_000, "2026-02-15"));
    let detail = await getFundDetail(ctx.userId, fundId);
    expect(detail?.outOfSyncDates).toEqual(["2026-02-28", "2026-03-30"]);
    expect(await balanceOf(ctx.userId, fundId)).toBe(1_400_000);

    await resyncFund(ctx.userId, fundId);
    detail = await getFundDetail(ctx.userId, fundId);
    expect(detail?.outOfSyncDates).toEqual([]);
    expect(await snapshotYields(fundId)).toEqual({ "2026-02-28": 122_000, "2026-03-30": -22_000 });
    expect(await balanceOf(ctx.userId, fundId)).toBe(1_500_000);
  });

  it("valida fechas y no borra un fondo con aportes o retiros", async () => {
    await expect(saveFundSnapshot(ctx.userId, snapshot(fundId, "2025-12-31", 1))).rejects.toThrow(
      "anterior a la apertura",
    );
    await expect(saveFundSnapshot(ctx.userId, snapshot(fundId, "2999-01-31", 1))).rejects.toThrow(
      "no puede ser futura",
    );
    await expect(deleteFund(ctx.userId, fundId)).rejects.toThrow("Archívalo");
  });

  it("un fondo abierto por transferencia descuenta la cuenta de origen", async () => {
    const before = await balanceOf(ctx.userId, bankId);
    const { id } = await createFund(
      ctx.userId,
      fundInput.parse({
        name: "Fondo fondeado",
        openingMode: "transfer",
        openingDate: "2026-04-01",
        fundingAccountId: bankId,
        fundingAmount: 300_000,
      }),
    );
    expect(await balanceOf(ctx.userId, id)).toBe(300_000);
    expect(await balanceOf(ctx.userId, bankId)).toBe(before - 300_000);
  });
});
