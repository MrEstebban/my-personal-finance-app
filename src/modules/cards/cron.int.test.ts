import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { addDays, fromDbDate, todayIso } from "@/lib/dates";
import { setupTestUser } from "@/test/integration/fixtures";
import { createTransaction } from "@/modules/transactions/service";
import { transactionInput } from "@/modules/transactions/schemas";
import { closedPeriodsBetween } from "./domain/cycle";
import { createCardInput, payCardInput, recordStatementInput } from "./schemas";
import { createCard, setCardArchived, setCardReminderDays } from "./service";
import { AUTO_CLOSE_LOOKBACK_DAYS, closeDueStatements, payCard, recordStatement } from "./statements";

// El bot se simula: se prueba qué se envía y cuándo, sin red.
const sendMessage = vi.fn<(chatId: string, text: string) => Promise<unknown>>();
vi.mock("@/modules/telegram/bot", () => ({
  isBotConfigured: () => true,
  getBot: () => ({ api: { sendMessage: (chatId: string, text: string) => sendMessage(chatId, text) } }),
}));
const { sendCardReminders } = await import("@/modules/telegram/notifications");

/** Cron de tarjetas (paso 18.9): cierre automático de extractos y recordatorios de pago por Telegram. */
const ctx = setupTestUser();

describe("Tarjetas: cron diario", () => {
  const today = todayIso();
  afterEach(() => sendMessage.mockReset());

  /** Tarjeta de crédito con corte hace `daysAgo` días, `dueValue` días de plazo y una compra antes del corte. */
  async function cardWithCut(name: string, daysAgo: number, dueValue: number, startDaysAgo = 40) {
    const closing = addDays(today, -daysAgo);
    const { id } = await createCard(
      ctx.userId,
      createCardInput.parse({
        kind: "CREDIT",
        name,
        startDate: addDays(today, -startDaysAgo),
        closingDay: Number(closing.slice(8)),
        dueMode: "DAYS_AFTER",
        dueValue,
      }),
    );
    const accountId = (await db.card.findUniqueOrThrow({ where: { id } })).accountId;
    await createTransaction(
      ctx.userId,
      transactionInput.parse({ type: "EXPENSE", accountId, amount: 100_000, date: addDays(closing, -1), cardId: id }),
    );
    return { id, accountId, closing };
  }

  const statementsOf = (cardId: string) =>
    db.cardStatement.findMany({ where: { cardId }, orderBy: { closingDate: "asc" } });

  it("cierra los cortes que faltan (hasta ~3 meses atrás), sin duplicar y respetando los datos del banco", async () => {
    // Registrada hace 200 días: solo se cierran los cortes de la ventana, no toda la historia.
    const old = await cardWithCut("Antigua", 5, 15, 200);
    const first = await closeDueStatements({ userId: ctx.userId, today });
    const cycles = (await db.cardCycle.findMany({ where: { cardId: old.id } })).map((c) => ({
      effectiveFrom: fromDbDate(c.effectiveFrom),
      closingDay: c.closingDay,
      dueDay: c.dueDay,
      dueDaysAfterClosing: c.dueDaysAfterClosing,
    }));
    const expected = closedPeriodsBetween(cycles, addDays(today, -AUTO_CLOSE_LOOKBACK_DAYS), today);
    const created = await statementsOf(old.id);
    expect(created.map((s) => fromDbDate(s.closingDate))).toEqual(expected.map((p) => p.closingDate));
    expect(created.at(-1) && fromDbDate(created.at(-1)!.closingDate)).toBe(old.closing);
    expect(first).toMatchObject({ created: expected.length, recalculated: 0, errors: [] });

    // Repetir no duplica: recalcula los automáticos (aquí, una compra registrada tarde).
    await createTransaction(
      ctx.userId,
      transactionInput.parse({
        type: "EXPENSE",
        accountId: old.accountId,
        amount: 5_000,
        date: addDays(old.closing, -2),
        cardId: old.id,
      }),
    );
    await recordStatement(
      ctx.userId,
      recordStatementInput.parse({ cardId: old.id, closingDate: expected[0].closingDate, statementBalance: 1 }),
    );
    const second = await closeDueStatements({ userId: ctx.userId, today });
    expect(second).toMatchObject({ created: 0, recalculated: expected.length - 1 });
    const after = await statementsOf(old.id);
    expect(after).toHaveLength(expected.length);
    expect(Number(after.at(-1)!.statementBalance)).toBe(105_000);
    // El que se copió del banco no se toca.
    expect(Number(after[0].statementBalance)).toBe(1);

    // Las archivadas no se cierran.
    await setCardArchived(ctx.userId, old.id, true);
    expect((await closeDueStatements({ userId: ctx.userId, today })).cards).toBe(0);
  });

  it("recordatorios: pronto, hoy y vencido, una vez por extracto; no si ya se pagó", async () => {
    await db.telegramLink.create({ data: { userId: ctx.userId, chatId: "chat-cron" } });
    await cardWithCut("Pronto", 5, 7); // vence en 2 días
    await cardWithCut("Hoy", 10, 10); // vence hoy
    await cardWithCut("Vencida", 20, 5); // venció hace 15 días
    const paid = await cardWithCut("Pagada", 5, 15);
    const bank = await db.account.create({
      data: { userId: ctx.userId, type: "BANK", name: "Nómina", openingBalance: 1_000_000 },
    });
    await closeDueStatements({ userId: ctx.userId, today });
    await payCard(
      ctx.userId,
      payCardInput.parse({ cardId: paid.id, kind: "FULL_BALANCE", fromAccountId: bank.id, date: today }),
    );

    sendMessage.mockResolvedValue({});
    const run = await sendCardReminders(today);
    expect(run).toMatchObject({ reminders: 3, messagesSent: 1, errors: 0 });
    expect(sendMessage).toHaveBeenCalledTimes(1);
    const [chat, text] = sendMessage.mock.calls[0];
    expect(chat).toBe("chat-cron");
    expect(text).toContain("<b>Vencen hoy</b>\n• Hoy:");
    expect(text).toContain("<b>Vencen pronto</b>\n• Pronto:");
    expect(text).toContain("• Vencida:");
    expect(text).not.toContain("Pagada");

    // Si Vercel repite la llamada el mismo día, no se envía otra vez.
    sendMessage.mockClear();
    expect(await sendCardReminders(today)).toMatchObject({ reminders: 0, messagesSent: 0 });
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("si el envío falla se libera para reintentar; con los recordatorios apagados no se envía nada", async () => {
    await db.cardStatement.updateMany({ where: { card: { userId: ctx.userId } }, data: { lastReminderOn: null } });
    sendMessage.mockRejectedValue(new Error("bot bloqueado"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await sendCardReminders(today)).toMatchObject({ reminders: 3, messagesSent: 0, errors: 1 });
    const marked = await db.cardStatement.count({
      where: { card: { userId: ctx.userId }, lastReminderOn: { not: null } },
    });
    expect(marked).toBe(0);

    // Dos corridas a la vez (Vercel puede repetir la llamada): la marca condicional hace que cada extracto se avise
    // una sola vez (las dos corridas pueden repartirse los extractos, pero nunca repetirlos).
    sendMessage.mockReset();
    sendMessage.mockResolvedValue({});
    const [a, b] = await Promise.all([sendCardReminders(today), sendCardReminders(today)]);
    expect(a.reminders + b.reminders).toBe(3);
    const sent = sendMessage.mock.calls.map(([, text]) => text).join("\n");
    for (const name of ["Hoy", "Pronto", "Vencida"]) expect(sent.split(`• ${name}:`)).toHaveLength(2);

    sendMessage.mockReset();
    sendMessage.mockResolvedValue({});
    await db.cardStatement.updateMany({ where: { card: { userId: ctx.userId } }, data: { lastReminderOn: null } });
    await setCardReminderDays(ctx.userId, null);
    expect(await sendCardReminders(today)).toMatchObject({ users: 0, reminders: 0 });
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
