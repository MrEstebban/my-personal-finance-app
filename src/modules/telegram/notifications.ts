import "server-only";
import { db } from "@/lib/db";
import { addDays, formatDate, fromDbDate, todayIso, toDbDate, type IsoDate } from "@/lib/dates";
import { formatMoney, toNumber } from "@/lib/money";
import { env } from "@/lib/env";
import { getBot, isBotConfigured } from "./bot";
import { escapeHtml } from "./messages";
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

/** Limpia códigos de vinculación y borradores vencidos. */
export async function cleanupTelegramData() {
  const [codes, drafts] = await Promise.all([
    db.telegramLinkCode.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    db.telegramDraft.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - DRAFT_TTL_MINUTES * 60_000) } } }),
  ]);
  return { expiredCodes: codes.count, expiredDrafts: drafts.count };
}
