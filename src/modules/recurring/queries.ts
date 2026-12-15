import "server-only";
import type {
  RecurrenceFrequency,
  TransactionType,
} from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { fromDbDate, type IsoDate } from "@/lib/dates";
import { toNumber, type CurrencyCode } from "@/lib/money";
import { resolveAnchorDay, upcomingDates } from "./domain/schedule";

export type RecurringRuleSummary = {
  id: string;
  name: string;
  type: Extract<TransactionType, "INCOME" | "EXPENSE">;
  amount: number;
  currency: CurrencyCode;
  account: { id: string; name: string; archived: boolean };
  category: { id: string; name: string } | null;
  frequency: RecurrenceFrequency;
  nextDate: IsoDate;
  endDate: IsoDate | null;
  active: boolean;
  /** Terminó por su fecha final (a diferencia de pausada a mano). */
  finished: boolean;
  /** Próximas 3 fechas (vacío si está pausada o terminó). */
  upcoming: IsoDate[];
  generatedCount: number;
  lastGenerated: IsoDate | null;
};

/** Reglas del usuario: activas primero (por próxima fecha), luego pausadas y terminadas. */
export async function listRecurringRules(
  userId: string,
): Promise<RecurringRuleSummary[]> {
  const rules = await db.recurringRule.findMany({
    where: { userId },
    include: {
      account: {
        select: { id: true, name: true, archived: true, currency: true },
      },
      category: { select: { id: true, name: true } },
      transactions: { select: { date: true }, orderBy: { date: "asc" } },
    },
  });
  return rules
    .map((r): RecurringRuleSummary => {
      const nextDate = fromDbDate(r.nextDate);
      const endDate = r.endDate ? fromDbDate(r.endDate) : null;
      const dates = r.transactions.map((t) => fromDbDate(t.date));
      const anchorDay =
        r.frequency === "MONTHLY"
          ? resolveAnchorDay(
              nextDate,
              dates.length ? Number(dates[0].slice(8, 10)) : null,
            )
          : undefined;
      const finished = !r.active && endDate !== null && nextDate > endDate;
      return {
        id: r.id,
        name: r.name,
        type: r.type as RecurringRuleSummary["type"],
        amount: toNumber(r.amount),
        currency: r.account.currency,
        account: {
          id: r.account.id,
          name: r.account.name,
          archived: r.account.archived,
        },
        category: r.category,
        frequency: r.frequency,
        nextDate,
        endDate,
        active: r.active,
        finished,
        upcoming: r.active
          ? upcomingDates(
              { nextDate, endDate, frequency: r.frequency, anchorDay },
              3,
            )
          : [],
        generatedCount: dates.length,
        lastGenerated: dates.at(-1) ?? null,
      };
    })
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        a.nextDate.localeCompare(b.nextDate),
    );
}
