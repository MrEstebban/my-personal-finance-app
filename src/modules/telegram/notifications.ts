import "server-only";
import { db } from "@/lib/db";
import { addDays, formatDate, fromDbDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { formatMoney, toNumber } from "@/lib/money";
import { env } from "@/lib/env";
import { cardReminderKind } from "@/modules/cards/domain/reminders";
import { listCards } from "@/modules/cards/queries";
import { loanReminderKind } from "@/modules/loans/domain/reminders";
import { listLoanReminderCandidates } from "@/modules/loans/queries";
import { LOAN_ACCOUNT_TYPES } from "@/modules/transactions/domain/ledger";
import { getBot, isBotConfigured } from "./bot";
import {
  cardReminderText,
  escapeHtml,
  loanReminderText,
  type CardReminderItem,
  type LoanReminderItem,
} from "./messages";
import { DRAFT_TTL_MINUTES } from "./schemas";

/**
 * Recordatorios enviados por el cron diario: CDTs que vencen hoy, en 3 días
 * o que ya vencieron y siguen activos (falta liquidarlos en la app).
 */

type CdtReminder = {
  userId: string;
  name: string;
  institution: string | null;
  principal: number;
  currency: "COP" | "USD";
  maturityDate: IsoDate;
};

export function cdtReminderText(cdts: CdtReminder[], today: IsoDate, appUrl: string): string {
  const inThree = addDays(today, 3);
  const line = (c: CdtReminder) => {
    const where = c.institution ? ` (${escapeHtml(c.institution)})` : "";
    return `• ${escapeHtml(c.name)}${where}: ${escapeHtml(formatMoney(c.principal, c.currency))}`;
  };
  const overdue = cdts.filter((c) => c.maturityDate < today);
  const dueToday = cdts.filter((c) => c.maturityDate === today);
  const soon = cdts.filter((c) => c.maturityDate === inThree);
  const blocks: string[] = ["<b>🔔 Recordatorio de CDTs</b>"];
  if (dueToday.length) blocks.push(`<b>Vencen hoy</b>\n${dueToday.map(line).join("\n")}`);
  if (soon.length) blocks.push(`<b>Vencen en 3 días (${formatDate(inThree)})</b>\n${soon.map(line).join("\n")}`);
  if (overdue.length) {
    blocks.push(
      `<b>Ya vencieron y siguen activos</b>\n${overdue.map((c) => `${line(c)} · venció el ${formatDate(c.maturityDate)}`).join("\n")}`,
    );
  }
  blocks.push(`Abre la app para liquidarlos o renovarlos: ${escapeHtml(`${appUrl.replace(/\/$/, "")}/cdts`)}`);
  return blocks.join("\n\n");
}

export async function sendCdtReminders(today: IsoDate = todayIso()) {
  const result = { users: 0, messagesSent: 0, alreadySent: 0, errors: 0 };
  if (!isBotConfigured()) return result;

  const inThree = addDays(today, 3);
  const cdts = await db.cdtDetails.findMany({
    where: {
      status: "ACTIVE",
      OR: [{ maturityDate: { lte: toDbDate(today) } }, { maturityDate: toDbDate(inThree) }],
    },
    select: {
      principal: true,
      maturityDate: true,
      account: {
        select: { userId: true, name: true, currency: true, archived: true, institution: { select: { name: true } } },
      },
    },
    orderBy: { maturityDate: "asc" },
  });

  const byUser = new Map<string, CdtReminder[]>();
  for (const c of cdts) {
    if (c.account.archived) continue;
    const list = byUser.get(c.account.userId) ?? [];
    list.push({
      userId: c.account.userId,
      name: c.account.name,
      institution: c.account.institution?.name ?? null,
      principal: toNumber(c.principal),
      currency: c.account.currency,
      maturityDate: fromDbDate(c.maturityDate),
    });
    byUser.set(c.account.userId, list);
  }
  if (!byUser.size) return result;

  const links = await db.telegramLink.findMany({ where: { userId: { in: [...byUser.keys()] } } });
  const api = getBot().api;
  const appUrl = env().APP_URL;
  result.users = new Set(links.map((l) => l.userId)).size;

  for (const link of links) {
    // Se "reclama" el día antes de enviar: si Vercel repite la llamada (puede pasar),
    // la segunda corrida no encuentra nada que reclamar y no duplica el mensaje.
    const day = toDbDate(today);
    const claimed = await db.telegramLink.updateMany({
      where: { id: link.id, OR: [{ lastCdtReminderOn: null }, { lastCdtReminderOn: { lt: day } }] },
      data: { lastCdtReminderOn: day },
    });
    if (!claimed.count) {
      result.alreadySent++;
      continue;
    }
    const text = cdtReminderText(byUser.get(link.userId) ?? [], today, appUrl);
    try {
      await api.sendMessage(link.chatId, text, { parse_mode: "HTML", link_preview_options: { is_disabled: true } });
      result.messagesSent++;
    } catch (error) {
      // Ej. el usuario bloqueó el bot: no debe frenar el resto. Se libera el día para reintentar.
      result.errors++;
      console.error(`[cron] no se pudo enviar recordatorio al chat ${link.id}`, error);
      await db.telegramLink
        .update({ where: { id: link.id }, data: { lastCdtReminderOn: link.lastCdtReminderOn } })
        .catch(() => undefined);
    }
  }
  return result;
}

/**
 * Recordatorios de pago de tarjetas (paso 18.9): por cada usuario con Telegram vinculado y recordatorios activos
 * (`User.cardReminderDays`), revisa el último extracto cerrado de cada tarjeta de crédito y avisa lo que vence pronto,
 * hoy o ya venció sin cubrir el mínimo (`cardReminderKind`). Cada extracto se marca (`lastReminderOn`) antes de
 * enviar: si Vercel repite la llamada no se duplica; si el envío falla, se libera para reintentar.
 * Corre después de `closeDueStatements`, para que el extracto del último corte ya exista.
 */
export async function sendCardReminders(today: IsoDate = todayIso()) {
  const result = { users: 0, reminders: 0, messagesSent: 0, alreadySent: 0, errors: 0 };
  if (!isBotConfigured()) return result;

  const links = await db.telegramLink.findMany({
    where: { user: { cardReminderDays: { not: null }, cards: { some: { kind: "CREDIT", archived: false } } } },
    select: { id: true, chatId: true, userId: true, user: { select: { cardReminderDays: true } } },
  });
  const byUser = new Map<string, { daysBefore: number; chats: { id: string; chatId: string }[] }>();
  for (const link of links) {
    const entry = byUser.get(link.userId) ?? { daysBefore: link.user.cardReminderDays!, chats: [] };
    entry.chats.push({ id: link.id, chatId: link.chatId });
    byUser.set(link.userId, entry);
  }
  if (!byUser.size) return result;
  const api = getBot().api;
  const appUrl = env().APP_URL;

  for (const [userId, { daysBefore, chats }] of byUser) {
    result.users++;
    const cards = (await listCards(userId)).filter((c) => c.credit?.lastStatement);
    const statementIds = cards.map((c) => c.credit!.lastStatement!.id);
    const marks = new Map(
      (
        await db.cardStatement.findMany({
          where: { id: { in: statementIds } },
          select: { id: true, lastReminderOn: true },
        })
      ).map((s) => [s.id, s.lastReminderOn]),
    );

    const due: { statementId: string; previous: Date | null; item: CardReminderItem }[] = [];
    for (const card of cards) {
      const s = card.credit!.lastStatement!;
      const previous = marks.get(s.id) ?? null;
      const kind = cardReminderKind({
        status: s.state.status,
        dueDate: s.dueDate,
        lastReminderOn: previous ? fromDbDate(previous) : null,
        daysBefore,
        today,
      });
      if (!kind) continue;
      due.push({
        statementId: s.id,
        previous,
        item: {
          kind,
          cardName: card.name,
          dueDate: s.dueDate,
          minimumRemaining: s.state.minimumRemaining,
          remaining: s.state.remaining,
        },
      });
    }

    // Se reclama cada extracto antes de enviar (como el recordatorio de CDTs).
    const day = toDbDate(today);
    const claimed: typeof due = [];
    for (const d of due) {
      const ok = await db.cardStatement.updateMany({
        where: { id: d.statementId, OR: [{ lastReminderOn: null }, { lastReminderOn: { lt: day } }] },
        data: { lastReminderOn: day },
      });
      if (ok.count) claimed.push(d);
    }
    if (!claimed.length) {
      if (due.length) result.alreadySent++;
      continue;
    }
    result.reminders += claimed.length;

    const text = cardReminderText(
      claimed.map((d) => d.item),
      today,
      appUrl,
    );
    let sent = 0;
    for (const chat of chats) {
      try {
        await api.sendMessage(chat.chatId, text, { parse_mode: "HTML", link_preview_options: { is_disabled: true } });
        sent++;
      } catch (error) {
        result.errors++;
        console.error(`[cron] no se pudo enviar el recordatorio de tarjetas al chat ${chat.id}`, error);
      }
    }
    result.messagesSent += sent;
    if (!sent) {
      // Nadie lo recibió: se libera para reintentar en la próxima corrida.
      for (const d of claimed) {
        await db.cardStatement
          .update({ where: { id: d.statementId }, data: { lastReminderOn: d.previous } })
          .catch(() => undefined);
      }
    }
  }
  return result;
}

/**
 * Recordatorios de cobro y de pago de préstamos (paso 19.8, D-34): por cada usuario con Telegram vinculado y
 * recordatorios activos (`User.loanReminderDays`), avisa las cuotas o fechas acordadas de hoy, de los próximos días y
 * las atrasadas (`loanReminderKind`). Cada préstamo se marca (`LoanDetails.lastReminderOn`) antes de enviar: si Vercel
 * repite la llamada no se duplica; si nadie recibe el mensaje, se libera para reintentar.
 */
export async function sendLoanReminders(today: IsoDate = todayIso()) {
  const result = { users: 0, reminders: 0, messagesSent: 0, alreadySent: 0, errors: 0 };
  if (!isBotConfigured()) return result;

  const links = await db.telegramLink.findMany({
    where: {
      user: {
        loanReminderDays: { not: null },
        accounts: { some: { type: { in: [...LOAN_ACCOUNT_TYPES] }, archived: false } },
      },
    },
    select: { id: true, chatId: true, userId: true, user: { select: { loanReminderDays: true } } },
  });
  const byUser = new Map<string, { daysBefore: number; chats: { id: string; chatId: string }[] }>();
  for (const link of links) {
    const entry = byUser.get(link.userId) ?? { daysBefore: link.user.loanReminderDays!, chats: [] };
    entry.chats.push({ id: link.id, chatId: link.chatId });
    byUser.set(link.userId, entry);
  }
  if (!byUser.size) return result;
  const api = getBot().api;
  const appUrl = env().APP_URL;

  for (const [userId, { daysBefore, chats }] of byUser) {
    result.users++;
    const due: { loanId: string; previous: IsoDate | null; item: LoanReminderItem }[] = [];
    for (const loan of await listLoanReminderCandidates(userId, today)) {
      const kind = loanReminderKind({ due: loan.due, lastReminderOn: loan.lastReminderOn, daysBefore, today });
      if (!kind) continue;
      due.push({
        loanId: loan.id,
        previous: loan.lastReminderOn,
        item: {
          kind,
          direction: loan.direction,
          counterparty: loan.counterparty,
          upcoming: loan.due.upcoming,
          overdue: loan.due.overdue,
        },
      });
    }

    // Se reclama cada préstamo antes de enviar (como los extractos de tarjetas).
    const day = toDbDate(today);
    const claimed: typeof due = [];
    for (const d of due) {
      const ok = await db.loanDetails.updateMany({
        where: { accountId: d.loanId, OR: [{ lastReminderOn: null }, { lastReminderOn: { lt: day } }] },
        data: { lastReminderOn: day },
      });
      if (ok.count) claimed.push(d);
    }
    if (!claimed.length) {
      if (due.length) result.alreadySent++;
      continue;
    }
    result.reminders += claimed.length;

    const text = loanReminderText(
      claimed.map((d) => d.item),
      today,
      appUrl,
    );
    let sent = 0;
    for (const chat of chats) {
      try {
        await api.sendMessage(chat.chatId, text, { parse_mode: "HTML", link_preview_options: { is_disabled: true } });
        sent++;
      } catch (error) {
        result.errors++;
        console.error(`[cron] no se pudo enviar el recordatorio de préstamos al chat ${chat.id}`, error);
      }
    }
    result.messagesSent += sent;
    if (!sent) {
      // Nadie lo recibió: se libera para reintentar en la próxima corrida.
      for (const d of claimed) {
        await db.loanDetails
          .update({
            where: { accountId: d.loanId },
            data: { lastReminderOn: d.previous ? toDbDate(d.previous) : null },
          })
          .catch(() => undefined);
      }
    }
  }
  return result;
}

/** Limpia códigos de vinculación y borradores vencidos. */
export async function cleanupTelegramData() {
  const [codes, drafts] = await Promise.all([
    db.telegramLinkCode.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    db.telegramDraft.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - DRAFT_TTL_MINUTES * 60_000) } } }),
  ]);
  return { expiredCodes: codes.count, expiredDrafts: drafts.count };
}
