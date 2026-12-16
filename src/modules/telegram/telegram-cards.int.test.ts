import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addDays, todayIso } from "@/lib/dates";
import { setupTestUser } from "@/test/integration/fixtures";
import { createCard } from "@/modules/cards/service";
import { createCardInput } from "@/modules/cards/schemas";
import { listCards } from "@/modules/cards/queries";
import {
  confirmDraft,
  draftCardPaymentFromText,
  getChatCards,
  recordFromText,
  undoLastTelegramTransaction,
  undoTelegramCardPayment,
} from "./service";

/** El bot con tarjetas (paso 18.8): @tarjeta al registrar, /tarjetas y pagar desde el chat con confirmación. */
const ctx = setupTestUser();
const CHAT = "chat-prueba";

describe("Telegram: tarjetas", () => {
  const today = todayIso();
  const closing = addDays(today, -5);
  let bankId = "";
  let visaId = "";
  let visaAccount = "";
  let debitId = "";

  const debtOf = async (id: string) => (await listCards(ctx.userId)).find((c) => c.id === id)!.credit!.debt;

  it("@tarjeta: por últimos 4 dígitos (débito, en su cuenta) o franquicia (crédito, en su cuenta de deuda)", async () => {
    bankId = (
      await db.account.create({
        data: { userId: ctx.userId, type: "BANK", name: "Nómina", openingBalance: 2_000_000 },
      })
    ).id;
    await db.user.update({ where: { id: ctx.userId }, data: { defaultAccountId: bankId } });
    ({ id: debitId } = await createCard(
      ctx.userId,
      createCardInput.parse({ kind: "DEBIT", name: "Débito Nómina", last4: "1111", accountId: bankId }),
    ));
    ({ id: visaId } = await createCard(
      ctx.userId,
      createCardInput.parse({
        kind: "CREDIT",
        name: "Visa Oro",
        network: "VISA",
        last4: "4321",
        creditLimit: 3_000_000,
        startDate: addDays(today, -40),
        closingDay: Number(closing.slice(8)),
        dueMode: "DAYS_AFTER",
        dueValue: 15,
      }),
    ));
    visaAccount = (await db.card.findUniqueOrThrow({ where: { id: visaId } })).accountId;

    const debit = await recordFromText(ctx.userId, CHAT, "25000 almuerzo @1111", today);
    expect(debit).toMatchObject({
      kind: "recorded",
      summary: { accountName: "Nómina", cardLabel: "Débito Nómina •••• 1111" },
    });
    const credit = await recordFromText(
      ctx.userId,
      CHAT,
      `g 300k mercado @visa ${closing.slice(8, 10)}/${closing.slice(5, 7)}`,
      today,
    );
    expect(credit).toMatchObject({
      kind: "recorded",
      summary: { accountName: "Visa Oro", cardLabel: "Visa Oro •••• 4321" },
    });

    const rows = await db.transaction.findMany({
      where: { userId: ctx.userId, source: "TELEGRAM" },
      orderBy: { createdAt: "asc" },
    });
    expect(rows.map((r) => [r.accountId, r.cardId])).toEqual([
      [bankId, debitId],
      [visaAccount, visaId],
    ]);
    expect(await debtOf(visaId)).toBe(300_000);
  });

  it("la cuenta gana si coincide mejor que la tarjeta; sin pista se usa la predeterminada (no una tarjeta)", async () => {
    const byAccount = await recordFromText(ctx.userId, CHAT, "10000 pan @nomina", today);
    const byDefault = await recordFromText(ctx.userId, CHAT, "8000 tinto", today);
    const refund = await recordFromText(ctx.userId, CHAT, "ingreso 20000 devolución @visa", today);
    expect(byAccount).toMatchObject({ summary: { accountName: "Nómina", cardLabel: null } });
    expect(byDefault).toMatchObject({ summary: { accountName: "Nómina", cardLabel: null } });
    // Un ingreso con @tarjeta de crédito es una devolución: entra a la cuenta de la tarjeta.
    expect(refund).toMatchObject({ summary: { type: "INCOME", accountName: "Visa Oro" } });
    expect(await debtOf(visaId)).toBe(280_000);
  });

  it("/tarjetas muestra la deuda y el extracto estimado del último corte", async () => {
    const [visa, debit] = await getChatCards(ctx.userId, today);
    expect(visa).toMatchObject({
      name: "Visa Oro",
      label: "Visa •••• 4321",
      debt: 280_000,
      available: 2_720_000,
      statement: { closingDate: closing, balance: 300_000, minimumPayment: null, estimated: true },
    });
    expect(debit).toMatchObject({ name: "Débito Nómina", kind: "DEBIT", accountName: "Nómina" });
  });

  it("pagar desde el chat: borrador, confirmación y deshacer", async () => {
    const draft = await draftCardPaymentFromText(ctx.userId, CHAT, "pago tarjeta visa total @nomina", today);
    expect(draft).toMatchObject({
      kind: "draft",
      summary: {
        cardName: "Visa Oro",
        kindLabel: "Pago total del extracto",
        // El extracto es de 300.000, pero la devolución bajó la deuda a 280.000: nunca más que la deuda.
        amount: 280_000,
        fromAccountName: "Nómina",
      },
    });
    // Nada se paga hasta confirmar.
    expect(await debtOf(visaId)).toBe(280_000);

    const confirmed = await confirmDraft(ctx.userId, CHAT, (draft as { draftId: string }).draftId);
    expect(confirmed).toMatchObject({ kind: "payment_recorded", summary: { amount: 280_000 } });
    const paymentId = (confirmed as { transactionId: string }).transactionId;
    const payment = await db.transaction.findUniqueOrThrow({
      where: { id: paymentId },
      include: { cardPayment: true },
    });
    expect(payment).toMatchObject({
      type: "TRANSFER",
      source: "TELEGRAM",
      accountId: bankId,
      counterpartAccountId: visaAccount,
      cardPayment: { kind: "STATEMENT_TOTAL" },
    });
    expect(await debtOf(visaId)).toBe(0);
    // Un doble toque no paga dos veces.
    expect(await confirmDraft(ctx.userId, CHAT, (draft as { draftId: string }).draftId)).toEqual({ kind: "expired" });

    const undone = await undoLastTelegramTransaction(ctx.userId);
    expect(undone).toMatchObject({ kind: "payment", summary: { cardName: "Visa Oro", amount: 280_000 } });
    expect(await debtOf(visaId)).toBe(280_000);
    expect(await undoTelegramCardPayment(ctx.userId, paymentId)).toBeNull();
  });

  it("abono con monto; avisa lo que no se puede y pide la tarjeta si no es claro", async () => {
    const partial = await draftCardPaymentFromText(ctx.userId, CHAT, "pagué la tarjeta 4321 50k", today);
    expect(partial).toMatchObject({ kind: "draft", summary: { kindLabel: "Abono", amount: 50_000 } });
    const done = await confirmDraft(ctx.userId, CHAT, (partial as { draftId: string }).draftId);
    expect(done).toMatchObject({ kind: "payment_recorded", summary: { amount: 50_000 } });

    expect(await draftCardPaymentFromText(ctx.userId, CHAT, "pago tarjeta visa minimo", today)).toMatchObject({
      kind: "error",
      message: expect.stringContaining("Registra el pago mínimo"),
    });
    expect(await draftCardPaymentFromText(ctx.userId, CHAT, "pago tarjeta visa 9 millones", today)).toMatchObject({
      kind: "error",
      message: expect.stringContaining("supera la deuda"),
    });
    expect(await draftCardPaymentFromText(ctx.userId, CHAT, "pago tarjeta visa total @xyz", today)).toMatchObject({
      kind: "error",
      message: expect.stringContaining("@xyz"),
    });
    expect(await draftCardPaymentFromText(ctx.userId, CHAT, "pago tarjeta visa", today)).toEqual({ kind: "no_kind" });
    // Con una sola tarjeta de crédito no hace falta decir cuál.
    expect(await draftCardPaymentFromText(ctx.userId, CHAT, "pago tarjeta deuda", today)).toMatchObject({
      kind: "draft",
      summary: { cardName: "Visa Oro", kindLabel: "Pago total de la deuda", amount: 230_000 },
    });
    await createCard(
      ctx.userId,
      createCardInput.parse({
        kind: "CREDIT",
        name: "Master",
        network: "MASTERCARD",
        startDate: today,
        closingDay: 20,
        dueMode: "DAYS_AFTER",
        dueValue: 15,
      }),
    );
    expect(await draftCardPaymentFromText(ctx.userId, CHAT, "pago tarjeta deuda", today)).toEqual({
      kind: "choose_card",
      cards: ["Master", "Visa Oro •••• 4321"],
    });
    // Un texto que no es un pago sigue su camino como movimiento.
    expect(await draftCardPaymentFromText(ctx.userId, CHAT, "pagué 12000 parqueadero", today)).toBeNull();
  });
});
