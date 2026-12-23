import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { addDays, todayIso } from "@/lib/dates";
import { createBankAccount, setupTestUser } from "@/test/integration/fixtures";
import { createLoanInput, loanMovementInput, type CreateLoanInput } from "./schemas";
import { accrueDueLoanInterest, createLoan, recordLoanPayment, setLoanReminderDays } from "./service";

// El bot se simula: se prueba qué se envía y cuándo, sin red.
const sendMessage = vi.fn<(chatId: string, text: string) => Promise<unknown>>();
vi.mock("@/modules/telegram/bot", () => ({
  isBotConfigured: () => true,
  getBot: () => ({ api: { sendMessage: (chatId: string, text: string) => sendMessage(chatId, text) } }),
}));
const { sendLoanReminders } = await import("@/modules/telegram/notifications");

/** Cron de préstamos (paso 19.8): intereses del día y recordatorios de cobro y de pago por Telegram. */
const ctx = setupTestUser();

describe("Préstamos: cron diario", () => {
  const today = todayIso();
  afterEach(() => sendMessage.mockReset());

  const newLoan = (input: Partial<CreateLoanInput>) =>
    createLoan(
      ctx.userId,
      createLoanInput.parse({ direction: "RECEIVABLE", amount: 300_000, date: addDays(today, -30), ...input }),
    );

  const interestCharges = (loanId: string) =>
    db.loanInterestCharge.findMany({ where: { accountId: loanId }, select: { transactionId: true } });

  it("causa los intereses de los periodos cerrados que falten, sin duplicar al repetir", async () => {
    const { id } = await newLoan({
      counterparty: "Interés",
      amount: 1_000_000,
      date: addDays(today, -100),
      monthlyRatePct: 2,
    });
    const charges = await interestCharges(id);
    expect(charges.length).toBeGreaterThanOrEqual(2);
    // Como si el cron no hubiera corrido esos días: no hay intereses registrados.
    await db.loanInterestCharge.deleteMany({ where: { accountId: id } });
    await db.transaction.deleteMany({ where: { id: { in: charges.map((c) => c.transactionId!) } } });

    expect(await accrueDueLoanInterest({ userId: ctx.userId, today })).toEqual({
      loans: 1,
      created: charges.length,
      errors: [],
    });
    expect(await accrueDueLoanInterest({ userId: ctx.userId, today })).toMatchObject({ created: 0, errors: [] });
    const interest = await db.transaction.findMany({ where: { accountId: id, type: "YIELD", source: "SYSTEM" } });
    expect(interest).toHaveLength(charges.length);
    expect(interest.every((t) => Number(t.amount) === 20_000)).toBe(true);
  });

  it("recordatorios: hoy, pronto y atrasado, de cobro y de pago, una vez; no si está pagado o falta mucho", async () => {
    await db.telegramLink.create({ data: { userId: ctx.userId, chatId: "chat-prestamos-cron" } });
    const bankId = await createBankAccount(ctx.userId, { name: "Nómina", openingBalance: 1_000_000 });
    await newLoan({ counterparty: "Juan", expectedPayoffDate: addDays(today, 2) }); // pronto
    await newLoan({
      direction: "PAYABLE",
      counterparty: "Mamá",
      date: addDays(today, -20),
      repayment: "INSTALLMENTS",
      installments: 3,
      firstDueDate: today, // la primera cuota es hoy
    });
    await newLoan({ counterparty: "Pedro", expectedPayoffDate: addDays(today, -5) }); // atrasado
    await newLoan({ counterparty: "Lejos", expectedPayoffDate: addDays(today, 10) });
    const paid = await newLoan({ counterparty: "Saldado", expectedPayoffDate: addDays(today, 1) });
    await recordLoanPayment(
      ctx.userId,
      loanMovementInput.parse({ id: paid.id, accountId: bankId, amount: 300_000, date: today }),
    );

    sendMessage.mockResolvedValue({});
    expect(await sendLoanReminders(today)).toMatchObject({ users: 1, reminders: 3, messagesSent: 1, errors: 0 });
    expect(sendMessage).toHaveBeenCalledTimes(1);
    const [chat, text] = sendMessage.mock.calls[0];
    expect(chat).toBe("chat-prestamos-cron");
    expect(text).toMatch(/<b>Hoy<\/b>\n• Pagar a Mamá: \$\s?100\.000 \(cuota 1\)/);
    expect(text).toMatch(/<b>Pronto<\/b>\n• Cobrar a Juan: \$\s?300\.000 \(fecha acordada\)/);
    expect(text).toMatch(/<b>⚠️ Atrasados<\/b>\n• Cobrar a Pedro: \$\s?300\.000 · venció el/);
    expect(text).not.toContain("Lejos");
    expect(text).not.toContain("Saldado");
    expect(text).not.toContain("Interés");

    // Si Vercel repite la llamada el mismo día, no se envía otra vez.
    sendMessage.mockClear();
    expect(await sendLoanReminders(today)).toMatchObject({ reminders: 0, messagesSent: 0 });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("si el envío falla se libera para reintentar; dos corridas a la vez no repiten; apagados no se envían", async () => {
    const clearMarks = () =>
      db.loanDetails.updateMany({ where: { account: { userId: ctx.userId } }, data: { lastReminderOn: null } });
    await clearMarks();
    sendMessage.mockRejectedValue(new Error("bot bloqueado"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await sendLoanReminders(today)).toMatchObject({ reminders: 3, messagesSent: 0, errors: 1 });
    expect(
      await db.loanDetails.count({ where: { account: { userId: ctx.userId }, lastReminderOn: { not: null } } }),
    ).toBe(0);

    sendMessage.mockReset();
    sendMessage.mockResolvedValue({});
    const [a, b] = await Promise.all([sendLoanReminders(today), sendLoanReminders(today)]);
    expect(a.reminders + b.reminders).toBe(3);
    const sent = sendMessage.mock.calls.map(([, text]) => text).join("\n");
    for (const name of ["Mamá", "Juan", "Pedro"]) expect(sent.split(`a ${name}:`)).toHaveLength(2);

    sendMessage.mockReset();
    sendMessage.mockResolvedValue({});
    await clearMarks();
    await setLoanReminderDays(ctx.userId, null);
    expect(await sendLoanReminders(today)).toMatchObject({ users: 0, reminders: 0 });
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
