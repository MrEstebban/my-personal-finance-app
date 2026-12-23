import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { todayIso } from "@/lib/dates";
import { balanceOf, setupTestUser } from "@/test/integration/fixtures";
import { getLoanDetail, listLoans } from "@/modules/loans/queries";
import {
  confirmDraft,
  draftLoanFromText,
  getChatLoans,
  undoLastTelegramTransaction,
  undoTelegramLoanMovement,
} from "./service";

/** El bot con préstamos (paso 19.7): borrador → confirmar → deshacer, /deshacer, /prestamos y errores. */
const ctx = setupTestUser();
const CHAT = "chat-prestamos";

describe("Telegram: préstamos", () => {
  const today = todayIso();
  let bankId = "";
  let nequiId = "";
  let juanId = "";

  const confirm = async (outcome: Awaited<ReturnType<typeof draftLoanFromText>>) => {
    if (outcome?.kind !== "draft") throw new Error(`Se esperaba un borrador: ${JSON.stringify(outcome)}`);
    const done = await confirmDraft(ctx.userId, CHAT, outcome.draftId);
    if (done.kind !== "loan_recorded") throw new Error(`Se esperaba loan_recorded: ${done.kind}`);
    return done;
  };

  it("le presté a juan: borrador de un préstamo nuevo y, al confirmar, sale de la cuenta", async () => {
    bankId = (
      await db.account.create({ data: { userId: ctx.userId, type: "BANK", name: "Nómina", openingBalance: 5_000_000 } })
    ).id;
    nequiId = (
      await db.account.create({ data: { userId: ctx.userId, type: "WALLET", name: "Nequi", openingBalance: 100_000 } })
    ).id;
    await db.user.update({ where: { id: ctx.userId }, data: { defaultAccountId: bankId } });

    const draft = await draftLoanFromText(ctx.userId, CHAT, "le presté 500k a juan", today);
    expect(draft).toMatchObject({
      kind: "draft",
      summary: {
        kind: "LEND",
        isNew: true,
        counterparty: "Juan",
        amount: 500_000,
        accountName: "Nómina",
        terms: "Sin interés",
      },
    });
    // Nada se registra hasta confirmar.
    expect(await listLoans(ctx.userId)).toEqual([]);

    const done = await confirm(draft);
    expect(done.summary).toMatchObject({ kind: "LEND", isNew: true, owedAfter: 500_000 });
    const [loan] = await listLoans(ctx.userId);
    juanId = loan.id;
    expect(loan).toMatchObject({
      name: "Préstamo a Juan",
      counterparty: "Juan",
      direction: "RECEIVABLE",
      owed: 500_000,
    });
    expect(await balanceOf(ctx.userId, bankId)).toBe(4_500_000);
    const transfer = await db.transaction.findUniqueOrThrow({ where: { id: done.transactionId } });
    expect(transfer.source).toBe("TELEGRAM");
    // Confirmar dos veces no duplica.
    expect((await confirmDraft(ctx.userId, CHAT, (draft as { draftId: string }).draftId)).kind).toBe("expired");
  });

  it("prestarle más a juan usa el mismo préstamo (la tasa no cambia) y juan me pagó es un abono", async () => {
    const more = await draftLoanFromText(ctx.userId, CHAT, "le presté 100k a Juan al 3% @nequi", today);
    expect(more).toMatchObject({
      kind: "draft",
      notes: ["La tasa no cambia: el préstamo ya existe (cámbiala en la app)."],
      summary: { kind: "LEND", isNew: false, accountName: "Nequi", owedAfter: 600_000 },
    });
    await confirm(more);

    const pay = await draftLoanFromText(ctx.userId, CHAT, "juan me pagó 200k", today);
    expect(pay).toMatchObject({
      kind: "draft",
      summary: { kind: "PAYMENT_IN", split: { toInterest: 0, toPrincipal: 200_000 }, owedAfter: 400_000 },
    });
    const done = await confirm(pay);
    expect(done.summary).toMatchObject({ kind: "PAYMENT_IN", owedAfter: 400_000 });
    expect((await getLoanDetail(ctx.userId, juanId))?.owed).toBe(400_000);
    expect(await balanceOf(ctx.userId, nequiId)).toBe(0);

    // "↩️ Deshacer" del abono: vuelve a deber 600.000.
    const undone = await undoTelegramLoanMovement(ctx.userId, done.transactionId);
    expect(undone).toMatchObject({ kind: "PAYMENT_IN", isNew: false, owedAfter: null });
    expect((await getLoanDetail(ctx.userId, juanId))?.owed).toBe(600_000);
  });

  it("mamá me prestó al 2 %: préstamo que debo, con su tasa; /deshacer borra el último (el préstamo nuevo)", async () => {
    const draft = await draftLoanFromText(ctx.userId, CHAT, "mamá me prestó 1M al 2% @nomina", today);
    expect(draft).toMatchObject({
      kind: "draft",
      summary: { kind: "BORROW", isNew: true, counterparty: "Mamá", terms: "2 % mensual sobre el saldo" },
    });
    await confirm(draft);
    const mama = (await listLoans(ctx.userId)).find((l) => l.counterparty === "Mamá")!;
    expect(mama).toMatchObject({ direction: "PAYABLE", owed: 1_000_000, terms: { monthlyRatePct: 2 } });
    expect(await balanceOf(ctx.userId, bankId)).toBe(5_500_000);

    const undone = await undoLastTelegramTransaction(ctx.userId);
    expect(undone).toMatchObject({ kind: "loan", summary: { kind: "BORROW", isNew: true } });
    expect((await listLoans(ctx.userId)).some((l) => l.counterparty === "Mamá")).toBe(false);
    expect(await balanceOf(ctx.userId, bankId)).toBe(4_500_000);
  });

  it("un abono a alguien sin préstamo es un movimiento normal; errores claros", async () => {
    expect(await draftLoanFromText(ctx.userId, CHAT, "le pagué a la señora 20k", today)).toBeNull();
    // Dinero que llega de alguien sin préstamo: no se adivina (antes quedaba como gasto).
    expect(await draftLoanFromText(ctx.userId, CHAT, "pedro me pagó 50k", today)).toEqual({
      kind: "error",
      message:
        'No encontré un préstamo de “pedro” que te deba. Revisa el nombre en /prestamos o, si es un ingreso, empieza con "i" (i pedro me pagó 50k).',
    });
    expect(await draftLoanFromText(ctx.userId, CHAT, "juan carlos me pagó 50k", today)).toMatchObject({
      kind: "error",
    });
    expect(await draftLoanFromText(ctx.userId, CHAT, "25000 almuerzo", today)).toBeNull();
    expect(await draftLoanFromText(ctx.userId, CHAT, "le presté 500k", today)).toEqual({ kind: "help" });
    expect(await draftLoanFromText(ctx.userId, CHAT, "juan me pagó 9M", today)).toMatchObject({
      kind: "error",
      message: expect.stringMatching(/^El abono supera lo que se debe/),
    });
    expect(await draftLoanFromText(ctx.userId, CHAT, "juan me pagó 10k @davivienda", today)).toEqual({
      kind: "error",
      message: "No encontré la cuenta “@davivienda”.",
    });
    expect(await draftLoanFromText(ctx.userId, CHAT, "juan me pagó 10k 31/12/2999", today)).toEqual({
      kind: "error",
      message: "La fecha no puede ser futura.",
    });
  });

  it("dos préstamos con la misma persona: pregunta cuál", async () => {
    const second = await draftLoanFromText(ctx.userId, CHAT, "le presté 50k a Juan Pablo", today);
    await confirm(second);
    await db.account.update({
      where: { id: (await listLoans(ctx.userId)).find((l) => l.counterparty === "Juan Pablo")!.id },
      data: { name: "Préstamo a Juan" },
    });
    await db.loanDetails.updateMany({ where: { counterparty: "Juan Pablo" }, data: { counterparty: "Juan" } });
    expect(await draftLoanFromText(ctx.userId, CHAT, "juan me pagó 10k", today)).toMatchObject({
      kind: "choose_loan",
      loans: ["Préstamo a Juan", "Préstamo a Juan"],
    });
  });

  it("/prestamos lista los préstamos con saldo", async () => {
    const lines = await getChatLoans(ctx.userId);
    expect(lines.map((l) => [l.counterparty, l.owed, l.rate])).toEqual(
      expect.arrayContaining([
        ["Juan", 600_000, "Sin interés"],
        ["Juan", 50_000, "Sin interés"],
      ]),
    );
  });
});
