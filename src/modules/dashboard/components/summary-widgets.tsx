import Link from "next/link";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Amount } from "@/components/amount";
import {
  formatDate,
  formatMonth,
  formatMonthShort,
  addMonths,
  todayIso,
  type MonthKey,
} from "@/lib/dates";
import { formatMoney, formatPct } from "@/lib/money";
import { GoalBar } from "@/modules/pockets/components/goal-bar";
import { goalProgress } from "@/modules/pockets/domain/goal";
import type { TransactionRow } from "@/modules/transactions/queries";
import {
  accountDelta,
  TRANSACTION_TYPE_LABELS,
} from "@/modules/transactions/domain/ledger";

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

export function monthTitle(month: MonthKey) {
  return capitalize(formatMonth(month));
}

/** Mes anterior / siguiente con enlaces (no se puede pasar del mes actual). */
export function MonthPicker({
  month,
  current,
}: {
  month: MonthKey;
  current: MonthKey;
}) {
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);
  return (
    <nav className="flex items-center gap-1" aria-label="Cambiar de mes">
      <Button asChild size="icon-sm" variant="outline">
        <Link
          href={`/resumen?mes=${prev}`}
          aria-label={`Ver ${formatMonth(prev)}`}
        >
          <ChevronLeft />
        </Link>
      </Button>
      <span className="min-w-36 text-center text-sm font-medium">
        {monthTitle(month)}
      </span>
      {month < current ? (
        <Button asChild size="icon-sm" variant="outline">
          <Link
            href={next === current ? "/resumen" : `/resumen?mes=${next}`}
            aria-label={`Ver ${formatMonth(next)}`}
          >
            <ChevronRight />
          </Link>
        </Button>
      ) : (
        <Button
          size="icon-sm"
          variant="outline"
          disabled
          aria-label="No hay meses siguientes"
        >
          <ChevronRight />
        </Button>
      )}
    </nav>
  );
}

/** "+12 % vs nov 26": cambio contra el mes anterior, con signo en texto (no solo color). */
export function versus(
  current: number,
  previous: number,
  previousMonth: MonthKey,
) {
  const label = formatMonthShort(previousMonth);
  if (previous === 0)
    return current === 0 ? `Igual que ${label}` : `${label}: ${formatMoney(0)}`;
  const change = ((current - previous) / Math.abs(previous)) * 100;
  if (Math.abs(change) < 0.5) return `Igual que ${label}`;
  return `${change > 0 ? "+" : "−"}${formatPct(Math.abs(change), 0)} vs ${label}`;
}

/** Diferencia de la tasa de ahorro en puntos porcentuales. */
export function versusPoints(
  current: number | null,
  previous: number | null,
  previousMonth: MonthKey,
) {
  const label = formatMonthShort(previousMonth);
  if (current === null || previous === null)
    return previous === null
      ? `${label}: sin ingresos`
      : `${label}: ${formatPct(previous, 1)}`;
  const diff = Math.round((current - previous) * 10) / 10;
  if (diff === 0) return `Igual que ${label}`;
  return `${diff > 0 ? "+" : "−"}${Math.abs(diff).toLocaleString("es-CO")} pts vs ${label}`;
}

/** Aviso de montos en USD omitidos por falta de TRM. */
export function MissingRateNote() {
  return (
    <p
      role="status"
      className="bg-accent text-accent-foreground mb-6 flex items-start gap-2 rounded-lg px-3 py-2 text-xs"
    >
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>
        Hay montos en dólares sin TRM registrada: no se incluyen en algunos
        totales.{" "}
        <Link href="/inversiones" className="font-medium underline">
          Registra la TRM en Inversiones
        </Link>
        .
      </span>
    </p>
  );
}

/** Vista de tabla de una serie mensual (alternativa accesible a la gráfica). */
export function MonthlyTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: string[];
  rows: { month: MonthKey; values: number[] }[];
}) {
  return (
    <details className="text-sm">
      <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-xs">
        Ver como tabla
      </summary>
      <table className="mt-2 w-full">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-muted-foreground text-xs">
          <tr className="border-b">
            <th scope="col" className="py-1 text-left font-medium">
              Mes
            </th>
            {columns.map((c) => (
              <th key={c} scope="col" className="py-1 text-right font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.month}>
              <th scope="row" className="py-1 text-left font-normal">
                {monthTitle(r.month)}
              </th>
              {r.values.map((v, i) => (
                <td key={i} className="tabular py-1 text-right">
                  {formatMoney(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export function UpcomingMaturitiesList({
  items,
}: {
  items: {
    id: string;
    name: string;
    institution: string | null;
    maturityDate: string;
    netInterest: number;
    principal: number;
    daysLeft: number;
  }[];
}) {
  if (!items.length)
    return (
      <p className="text-muted-foreground text-sm">
        Ningún CDT vence en los próximos 60 días.
      </p>
    );
  return (
    <ul className="divide-y">
      {items.map((c) => (
        <li
          key={c.id}
          className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{c.name}</p>
            <p className="text-muted-foreground text-xs">
              {c.daysLeft <= 0 ? (
                <span className="text-foreground inline-flex items-center gap-1 font-medium">
                  <TriangleAlert className="size-3" aria-hidden /> Vencido —
                  pendiente por liquidar
                </span>
              ) : (
                <>
                  Vence el {formatDate(c.maturityDate)} ·{" "}
                  {c.daysLeft === 1
                    ? "falta 1 día"
                    : `faltan ${c.daysLeft} días`}
                </>
              )}
            </p>
          </div>
          <div className="text-right text-sm">
            <Amount value={c.principal + c.netInterest} />
            <p className="text-muted-foreground text-xs">
              netos <Amount value={c.netInterest} signed />
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PocketGoalsList({
  pockets,
}: {
  pockets: {
    id: string;
    name: string;
    balance: number;
    goalAmount: number | null;
    goalDate: string | null;
  }[];
}) {
  const today = todayIso();
  const withGoal = pockets.flatMap((p) => {
    const goal = goalProgress({
      balance: p.balance,
      goalAmount: p.goalAmount,
      goalDate: p.goalDate,
      today,
    });
    return goal && p.goalAmount
      ? [{ ...p, goal, goalAmount: p.goalAmount }]
      : [];
  });
  if (!withGoal.length) {
    return (
      <p className="text-muted-foreground text-sm">
        Ninguna cajita tiene meta. Ponle una desde{" "}
        <Link href="/cajitas" className="underline">
          Cajitas
        </Link>
        .
      </p>
    );
  }
  return (
    <ul className="grid gap-4">
      {withGoal
        .sort((a, b) => a.goal.pct - b.goal.pct)
        .map((p) => (
          <li key={p.id} className="grid gap-1">
            <Link
              href={`/cajitas/${p.id}`}
              className="truncate text-sm font-medium hover:underline"
            >
              {p.name}
            </Link>
            <GoalBar
              goal={p.goal}
              goalAmount={p.goalAmount}
              goalDate={p.goalDate}
            />
          </li>
        ))}
    </ul>
  );
}

export function RecentTransactionsList({ rows }: { rows: TransactionRow[] }) {
  if (!rows.length)
    return (
      <p className="text-muted-foreground text-sm">Aún no hay movimientos.</p>
    );
  return (
    <ul className="divide-y">
      {rows.map((t) => {
        const title =
          t.type === "TRANSFER"
            ? `${t.account.name} → ${t.counterpartAccount?.name ?? "otra cuenta"}`
            : (t.category?.name ?? TRANSACTION_TYPE_LABELS[t.type]);
        return (
          <li
            key={t.id}
            className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{title}</p>
              <p className="text-muted-foreground truncate text-xs">
                {formatDate(t.date)}
                {t.type !== "TRANSFER" ? ` · ${t.account.name}` : ""}
                {t.note ? ` · ${t.note}` : ""}
              </p>
            </div>
            {t.type === "TRANSFER" ? (
              <Amount
                value={t.amount}
                currency={t.account.currency}
                className="text-muted-foreground text-sm"
              />
            ) : (
              <Amount
                value={accountDelta(t.type, t.amount)}
                currency={t.account.currency}
                signed
                className="text-sm"
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
