import Link from "next/link";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Amount } from "@/components/amount";
import { formatDate, formatMonth, formatMonthShort, addMonths, todayIso, type MonthKey } from "@/lib/dates";
import { formatMoney, formatPct } from "@/lib/money";
import { GoalBar } from "@/modules/pockets/components/goal-bar";
import { goalProgress } from "@/modules/pockets/domain/goal";
import type { TransactionRow } from "@/modules/transactions/queries";
import type { CardsOverview } from "@/modules/cards/queries";
import type { LoansOverview } from "@/modules/loans/queries";
import { accountDelta, TRANSACTION_TYPE_LABELS } from "@/modules/transactions/domain/ledger";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function monthTitle(month: MonthKey) {
  return capitalize(formatMonth(month));
}

/** Mes anterior / siguiente con enlaces (no se puede pasar del mes actual). */
export function MonthPicker({ month, current }: { month: MonthKey; current: MonthKey }) {
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);
  return (
    <nav className="flex items-center gap-1" aria-label="Cambiar de mes">
      <Button asChild size="icon-sm" variant="outline">
        <Link href={`/resumen?mes=${prev}`} aria-label={`Ver ${formatMonth(prev)}`}>
          <ChevronLeft />
        </Link>
      </Button>
      <span className="min-w-36 text-center text-sm font-medium">{monthTitle(month)}</span>
      {month < current ? (
        <Button asChild size="icon-sm" variant="outline">
          <Link href={next === current ? "/resumen" : `/resumen?mes=${next}`} aria-label={`Ver ${formatMonth(next)}`}>
            <ChevronRight />
          </Link>
        </Button>
      ) : (
        <Button size="icon-sm" variant="outline" disabled aria-label="No hay meses siguientes">
          <ChevronRight />
        </Button>
      )}
    </nav>
  );
}

/** "+12 % vs nov 26": cambio contra el mes anterior, con signo en texto (no solo color). */
export function versus(current: number, previous: number, previousMonth: MonthKey) {
  const label = formatMonthShort(previousMonth);
  if (previous === 0) return current === 0 ? `Igual que ${label}` : `${label}: ${formatMoney(0)}`;
  const change = ((current - previous) / Math.abs(previous)) * 100;
  if (Math.abs(change) < 0.5) return `Igual que ${label}`;
  return `${change > 0 ? "+" : "−"}${formatPct(Math.abs(change), 0)} vs ${label}`;
}

/** Diferencia de la tasa de ahorro en puntos porcentuales. */
export function versusPoints(current: number | null, previous: number | null, previousMonth: MonthKey) {
  const label = formatMonthShort(previousMonth);
  if (current === null || previous === null)
    return previous === null ? `${label}: sin ingresos` : `${label}: ${formatPct(previous, 1)}`;
  const diff = Math.round((current - previous) * 10) / 10;
  if (diff === 0) return `Igual que ${label}`;
  return `${diff > 0 ? "+" : "−"}${Math.abs(diff).toLocaleString("es-CO")} pts vs ${label}`;
}

/** Aviso de montos en USD omitidos por falta de TRM. */
export function MissingRateNote() {
  return (
    <p
      role="status"
      className="mb-6 flex items-start gap-2 rounded-lg bg-accent px-3 py-2 text-xs text-accent-foreground"
    >
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>
        Hay montos en dólares sin TRM registrada: no se incluyen en algunos totales.{" "}
        <Link href="/inversiones" className="font-medium underline">
          Registra la TRM en Inversiones
        </Link>
        .
      </span>
    </p>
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
  if (!items.length) return <p className="text-sm text-muted-foreground">Ningún CDT vence en los próximos 60 días.</p>;
  return (
    <ul className="divide-y">
      {items.map((c) => (
        <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{c.name}</p>
            <p className="text-xs text-muted-foreground">
              {c.daysLeft <= 0 ? (
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <TriangleAlert className="size-3" aria-hidden /> Vencido — pendiente por liquidar
                </span>
              ) : (
                <>
                  Vence el {formatDate(c.maturityDate)} ·{" "}
                  {c.daysLeft === 1 ? "falta 1 día" : `faltan ${c.daysLeft} días`}
                </>
              )}
            </p>
          </div>
          <div className="text-right text-sm">
            <Amount value={c.principal + c.netInterest} />
            <p className="text-xs text-muted-foreground">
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
    return goal && p.goalAmount ? [{ ...p, goal, goalAmount: p.goalAmount }] : [];
  });
  if (!withGoal.length) {
    return (
      <p className="text-sm text-muted-foreground">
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
            <Link href={`/cajitas/${p.id}`} className="truncate text-sm font-medium hover:underline">
              {p.name}
            </Link>
            <GoalBar goal={p.goal} goalAmount={p.goalAmount} goalDate={p.goalDate} />
          </li>
        ))}
    </ul>
  );
}

export function RecentTransactionsList({ rows }: { rows: TransactionRow[] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Aún no hay movimientos.</p>;
  return (
    <ul className="divide-y">
      {rows.map((t) => {
        const title =
          t.type === "TRANSFER"
            ? `${t.account.name} → ${t.counterpartAccount?.name ?? "otra cuenta"}`
            : (t.category?.name ?? TRANSACTION_TYPE_LABELS[t.type]);
        return (
          <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDate(t.date)}
                {t.type !== "TRANSFER" ? ` · ${t.account.name}` : ""}
                {t.note ? ` · ${t.note}` : ""}
              </p>
            </div>
            {t.type === "TRANSFER" ? (
              <Amount value={t.amount} currency={t.account.currency} className="text-sm text-muted-foreground" />
            ) : (
              <Amount value={accountDelta(t.type, t.amount)} currency={t.account.currency} signed className="text-sm" />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Widget "Tarjetas": deuda total, próximo pago (mínimo o total) y extractos vencidos (texto + ícono). */
export function CardsWidget({ overview }: { overview: CardsOverview }) {
  const { cards, totalDebt, nextPayment, overdueCount } = overview;
  const withDebt = cards.filter((c) => c.debt > 0).length;
  return (
    <div className="grid gap-4">
      <div>
        <p className="text-xs text-muted-foreground">
          {withDebt === 0
            ? "No debes nada en tus tarjetas"
            : `Debes en ${withDebt === 1 ? "1 tarjeta" : `${withDebt} tarjetas`}`}
        </p>
        <Amount value={totalDebt} className="text-2xl font-semibold tracking-tight" />
      </div>
      {overdueCount ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {overdueCount === 1
            ? "1 extracto vencido sin cubrir el mínimo"
            : `${overdueCount} extractos vencidos sin cubrir el mínimo`}
        </p>
      ) : null}
      {nextPayment ? (
        <div className="rounded-lg border p-3 text-sm">
          <p className="text-xs text-muted-foreground">Próximo pago</p>
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <Link href={`/tarjetas/${nextPayment.cardId}`} className="font-medium hover:underline">
              {nextPayment.name}
            </Link>
            <Amount value={nextPayment.amount} className="font-semibold" />
          </p>
          <p className="text-xs text-muted-foreground">
            {nextPayment.isMinimum ? "Pago mínimo" : "Total del extracto"}{" "}
            {nextPayment.status === "OVERDUE"
              ? `vencido el ${formatDate(nextPayment.dueDate)}`
              : `antes del ${formatDate(nextPayment.dueDate)}`}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Sin pagos pendientes: tus extractos están al día.</p>
      )}
    </div>
  );
}

/** Un próximo cobro o pago de un préstamo (cuota o fecha esperada). */
function LoanDue({ title, due }: { title: string; due: NonNullable<LoansOverview["nextCollection"]> }) {
  const today = todayIso();
  return (
    <div className="rounded-lg border p-3 text-sm">
      <p className="text-xs text-muted-foreground">{title}</p>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <Link href={`/prestamos/${due.loanId}`} className="font-medium hover:underline">
          {due.name}
        </Link>
        <Amount value={due.amount} className="font-semibold" />
      </p>
      <p className="text-xs text-muted-foreground">
        {due.installment !== null ? `Cuota ${due.installment}` : "Fecha esperada"}{" "}
        {due.date < today ? `vencida el ${formatDate(due.date)}` : `el ${formatDate(due.date)}`}
      </p>
    </div>
  );
}

/** Préstamos (paso 19.6): lo que me deben, lo que debo, atrasados y el próximo cobro y pago. */
export function LoansWidget({ overview }: { overview: LoansOverview }) {
  const { receivable, payable, nextCollection, nextPayment, overdueCount } = overview;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Te deben</p>
          <Amount value={receivable.total} className="text-xl font-semibold tracking-tight" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Debes</p>
          <Amount value={payable.total} className="text-xl font-semibold tracking-tight" />
        </div>
      </div>
      {overdueCount ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {overdueCount === 1 ? "1 préstamo atrasado" : `${overdueCount} préstamos atrasados`}
        </p>
      ) : null}
      {nextCollection ? <LoanDue title="Próximo cobro" due={nextCollection} /> : null}
      {nextPayment ? <LoanDue title="Próximo pago" due={nextPayment} /> : null}
      {!nextCollection && !nextPayment ? (
        <p className="text-sm text-muted-foreground">Ningún préstamo con cuotas o fecha esperada.</p>
      ) : null}
    </div>
  );
}
