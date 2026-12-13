import { Target } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { formatDate, type IsoDate } from "@/lib/dates";
import { formatMoney, formatPct } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { GoalProgress } from "../domain/goal";

/** Barra de avance hacia la meta, con el detalle en texto (nunca solo color). */
export function GoalBar({
  goal,
  goalAmount,
  goalDate,
  className,
}: {
  goal: GoalProgress;
  goalAmount: number;
  goalDate: IsoDate | null;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground flex items-center gap-1">
          <Target className="size-3.5" /> Meta {formatMoney(goalAmount)}
        </span>
        <span className="tabular font-medium">{formatPct(goal.pct, goal.pct % 1 ? 1 : 0)}</span>
      </div>
      <Progress value={goal.pct} className="bg-quaternary/50 h-2" aria-label={`Avance de la meta: ${goal.pct} %`} />
      <p className="text-muted-foreground text-xs">
        {goal.reached ? (
          "¡Meta alcanzada!"
        ) : (
          <>
            Faltan {formatMoney(goal.remaining)}
            {goalDate ? <> · para el {formatDate(goalDate)}</> : null}
            {goal.monthlyNeeded ? <> · ≈ {formatMoney(goal.monthlyNeeded)}/mes</> : null}
            {goal.daysLeft !== null && goal.daysLeft <= 0 ? <> · la fecha meta ya pasó</> : null}
          </>
        )}
      </p>
    </div>
  );
}
