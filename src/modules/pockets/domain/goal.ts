import { diffDays, type IsoDate } from "@/lib/dates";
import { round2 } from "@/lib/money";

export type GoalProgress = {
  /** Porcentaje alcanzado (0–100, tope 100). */
  pct: number;
  remaining: number;
  reached: boolean;
  /** Días que faltan para la fecha meta (negativo si ya pasó). Null sin fecha. */
  daysLeft: number | null;
  /** Ahorro mensual necesario para llegar a tiempo. Null si no aplica. */
  monthlyNeeded: number | null;
};

const DAYS_PER_MONTH = 365 / 12;

/** Avance hacia la meta de una cajita. Null si la cajita no tiene meta. */
export function goalProgress({
  balance,
  goalAmount,
  goalDate,
  today,
}: {
  balance: number;
  goalAmount: number | null;
  goalDate: IsoDate | null;
  today: IsoDate;
}): GoalProgress | null {
  if (!goalAmount || goalAmount <= 0) return null;
  const pct = Math.min(100, Math.max(0, Math.round((balance / goalAmount) * 1000) / 10));
  const remaining = round2(Math.max(0, goalAmount - balance));
  const reached = remaining === 0;
  const daysLeft = goalDate ? diffDays(today, goalDate) : null;
  const monthlyNeeded =
    daysLeft !== null && daysLeft > 0 && !reached
      ? round2(remaining / Math.max(1, Math.ceil(daysLeft / DAYS_PER_MONTH)))
      : null;
  return { pct, remaining, reached, daysLeft, monthlyNeeded };
}
