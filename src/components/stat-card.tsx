import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Tarjeta KPI: un número protagonista con etiqueta e ícono (estilo de la referencia). */
export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = "primary",
  className,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  hint?: ReactNode;
  tone?: "primary" | "income" | "expense" | "neutral";
  className?: string;
}) {
  const toneClass = {
    primary: "bg-accent text-accent-foreground",
    income: "bg-income/10 text-income",
    expense: "bg-expense/10 text-expense",
    neutral: "bg-secondary text-secondary-foreground",
  }[tone];

  return (
    <Card className={cn("flex-row items-center gap-3.5 px-4 py-4", className)}>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", toneClass)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
        <p className="tabular truncate text-lg font-semibold tracking-tight">{value}</p>
        {hint ? <p className="truncate text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    </Card>
  );
}
