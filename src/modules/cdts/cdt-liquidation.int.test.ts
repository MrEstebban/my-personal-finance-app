import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { fromDbDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";
import { balanceOf, createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { createCdt, deleteCdt, liquidateCdt, renewCdt, revertCdtLiquidation } from "./service";
import { createCdtInput, liquidateCdtInput, renewCdtInput } from "./schemas";

/**
 * Ciclo completo de un CDT contra la BD: apertura fondeada desde una cuenta,
 * liquidación (intereses, retención, traslado y archivo), reversión y renovación.
 */
const ctx = setupTestUser();

const OPENING_BANK = 20_000_000;
const PRINCIPAL = 10_000_000;
const GROSS = 450_000;
const WITHHOLDING = 18_000;
const NET = PRINCIPAL + GROSS - WITHHOLDING; // 10.432.000

function cdtFields(fundingAccountId: string | null) {
  return createCdtInput.parse({
    institutionId: ctx.institutionId,
    principal: PRINCIPAL,
    startDate: "2026-01-15",
    termDays: 180,
    rateEa: 9.5,
    fundingAccountId,
  });
}

async function systemMovements(cdtId: string) {
  const rows = await db.transaction.findMany({
    where: { userId: ctx.userId, OR: [{ accountId: cdtId }, { counterpartAccountId: cdtId }] },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((t) => ({ type: t.type, amount: toNumber(t.amount), date: fromDbDate(t.date), source: t.source }));
}

describe("CDT: apertura, liquidación, reversión y renovación", () => {
  let bankId = "";
  let cdtId = "";

  it("la apertura fondeada mueve el principal del banco al CDT", async () => {
    bankId = await createBankAccount(ctx.userId, { openingBalance: OPENING_BANK });
    ({ id: cdtId } = await createCdt(ctx.userId, cdtFields(bankId)));

    expect(await balanceOf(ctx.userId, bankId)).toBe(OPENING_BANK - PRINCIPAL);
    expect(await balanceOf(ctx.userId, cdtId)).toBe(PRINCIPAL);
    const details = await db.cdtDetails.findUniqueOrThrow({ where: { accountId: cdtId } });
    expect(fromDbDate(details.maturityDate)).toBe("2026-07-14");
    expect(await systemMovements(cdtId)).toEqual([
      { type: "TRANSFER", amount: PRINCIPAL, date: "2026-01-15", source: "SYSTEM" },
    ]);
  });

  it("liquidar registra intereses y retención, traslada el neto y archiva el CDT", async () => {
    const result = await liquidateCdt(
      ctx.userId,
      liquidateCdtInput.parse({
        cdtId,
        destinationAccountId: bankId,
        date: "2026-07-14",
        grossInterest: GROSS,
        withholding: WITHHOLDING,
      }),
    );
    expect(result.amount).toBe(NET);

    expect(await balanceOf(ctx.userId, cdtId)).toBe(0);
    expect(await balanceOf(ctx.userId, bankId)).toBe(OPENING_BANK - PRINCIPAL + NET);
    const movements = (await systemMovements(cdtId)).filter((m) => m.date === "2026-07-14");
    expect(movements).toEqual([
      { type: "YIELD", amount: GROSS, date: "2026-07-14", source: "SYSTEM" },
      { type: "TAX", amount: WITHHOLDING, date: "2026-07-14", source: "SYSTEM" },
      { type: "TRANSFER", amount: NET, date: "2026-07-14", source: "SYSTEM" },
    ]);
    const account = await db.account.findUniqueOrThrow({ where: { id: cdtId }, include: { cdt: true } });
    expect(account.archived).toBe(true);
    expect(account.cdt?.status).toBe("LIQUIDATED");
  });

  it("no deja liquidar dos veces ni eliminar un CDT liquidado", async () => {
    const again = liquidateCdtInput.parse({
      cdtId,
      destinationAccountId: bankId,
      date: "2026-07-14",
      grossInterest: GROSS,
      withholding: WITHHOLDING,
    });
    await expect(liquidateCdt(ctx.userId, again)).rejects.toThrow("Este CDT ya fue liquidado");
    await expect(deleteCdt(ctx.userId, cdtId)).rejects.toThrow("Revierte la liquidación");
  });

  it("revertir borra los movimientos de la liquidación y devuelve los saldos", async () => {
    await revertCdtLiquidation(ctx.userId, cdtId);
    expect(await balanceOf(ctx.userId, cdtId)).toBe(PRINCIPAL);
    expect(await balanceOf(ctx.userId, bankId)).toBe(OPENING_BANK - PRINCIPAL);
    expect((await systemMovements(cdtId)).map((m) => m.type)).toEqual(["TRANSFER"]);
    const account = await db.account.findUniqueOrThrow({ where: { id: cdtId }, include: { cdt: true } });
    expect(account.archived).toBe(false);
    expect(account.cdt?.status).toBe("ACTIVE");
  });

  it("renovar crea un CDT nuevo fondeado con lo liquidado y bloquea revertir el anterior", async () => {
    await liquidateCdt(
      ctx.userId,
      liquidateCdtInput.parse({
        cdtId,
        destinationAccountId: bankId,
        date: "2026-07-14",
        grossInterest: GROSS,
        withholding: WITHHOLDING,
      }),
    );
    const renewed = await renewCdt(
      ctx.userId,
      renewCdtInput.parse({
        previousCdtId: cdtId,
        institutionId: ctx.institutionId,
        principal: NET,
        startDate: "2026-07-14",
        termDays: 90,
        rateEa: 9,
        fundingAccountId: bankId,
      }),
    );

    expect(await balanceOf(ctx.userId, renewed.id)).toBe(NET);
    expect(await balanceOf(ctx.userId, bankId)).toBe(OPENING_BANK - PRINCIPAL);
    const previous = await db.cdtDetails.findUniqueOrThrow({ where: { accountId: cdtId } });
    expect(previous.renewedToId).toBe(renewed.id);
    await expect(revertCdtLiquidation(ctx.userId, cdtId)).rejects.toThrow("Elimina primero ese CDT");

    // Al eliminar el renovado (activo) se libera el anterior y la apertura vuelve al banco.
    await deleteCdt(ctx.userId, renewed.id);
    expect((await db.cdtDetails.findUniqueOrThrow({ where: { accountId: cdtId } })).renewedToId).toBeNull();
    expect(await balanceOf(ctx.userId, bankId)).toBe(OPENING_BANK - PRINCIPAL + NET);
  });

  it("valida fechas y la cuenta destino", async () => {
    const { id: otherId } = await createCdt(ctx.userId, cdtFields(null));
    const usdId = await createBankAccount(ctx.userId, { name: "Dólares", currency: "USD" });
    const base = { cdtId: otherId, destinationAccountId: bankId, grossInterest: 0, withholding: 0 };

    await expect(liquidateCdt(ctx.userId, liquidateCdtInput.parse({ ...base, date: "2026-01-01" }))).rejects.toThrow(
      "anterior a la apertura",
    );
    await expect(liquidateCdt(ctx.userId, liquidateCdtInput.parse({ ...base, date: "2999-01-01" }))).rejects.toThrow(
      "no puede ser futura",
    );
    await expect(
      liquidateCdt(ctx.userId, liquidateCdtInput.parse({ ...base, destinationAccountId: usdId, date: "2026-07-14" })),
    ).rejects.toThrow("debe estar en pesos");
    // Nada de lo anterior dejó movimientos a medias: el CDT sin fondeo abrió con saldo = principal.
    expect(await balanceOf(ctx.userId, otherId)).toBe(PRINCIPAL);
    expect(await systemMovements(otherId)).toEqual([]);
  });
});
