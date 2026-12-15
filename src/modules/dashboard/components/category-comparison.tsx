import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Minus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { addMonths, formatMonth, monthKey, type IsoDate } from "@/lib/dates";
import { formatMoney, formatPct } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { CategoryComparisonRow, CompareMode } from "../domain/compare";
import type { CategoryComparison } from "../queries";
import { CategoryComparisonChart } from "./category-comparison-chart";
import { MissingRateNote } from "./summary-widgets";

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

export type ComparisonKind = "EXPENSE" | "INCOME";

export type ComparisonParams = {
  mode: CompareMode;
  kind: ComparisonKind;
  period: string;
};

const MODE_PARAM: Record<CompareMode, string> = { month: "mes", year: "anio" };
const KIND_PARAM: Record<ComparisonKind, string> = {
  EXPENSE: "gastos",
  INCOME: "ingresos",
};

/** Lee y valida `?comparar=mes|anio&tipo=gastos|ingresos&periodo=AAAA-MM|AAAA` (por defecto: gastos, mes actual). */
export function parseComparisonParams(
  raw: Record<string, string | string[] | undefined>,
  today: IsoDate,
): ComparisonParams {
  const one = (key: string) =>
    typeof raw[key] === "string" ? (raw[key] as string) : undefined;
  const mode: CompareMode = one("comparar") === "anio" ? "year" : "month";
  const kind: ComparisonKind =
    one("tipo") === "ingresos" ? "INCOME" : "EXPENSE";
  const currentMonth = monthKey(today);
  const currentYear = today.slice(0, 4);
  const period = one("periodo");
  if (mode === "month") {
    const ok =
      period &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(period) &&
      period <= currentMonth &&
      period >= "2000-01";
    return { mode, kind, period: ok ? period : currentMonth };
  }
  const ok =
    period &&
    /^\d{4}$/.test(period) &&
    period <= currentYear &&
    period >= "2000";
  return { mode, kind, period: ok ? period : currentYear };
}

/** Parámetros de la comparación en la URL (para combinarlos con los de otras secciones). */
export function comparisonQuery(p: ComparisonParams) {
  return `comparar=${MODE_PARAM[p.mode]}&tipo=${KIND_PARAM[p.kind]}&periodo=${p.period}`;
}

/** `extraQuery` conserva los parámetros de otras secciones de la página (p. ej. el rango del flujo de caja). */
export function comparisonHref(p: ComparisonParams, extraQuery = "") {
  return `/tableros?${comparisonQuery(p)}${extraQuery ? `&${extraQuery}` : ""}`;
}

function Segmented({
  options,
}: {
  options: { label: string; href: string; active: boolean }[];
}) {
  return (
    <div className="bg-muted inline-flex rounded-lg p-0.5" role="group">
      {options.map((o) => (
        <Link
          key={o.label}
          href={o.href}
          scroll={false}
          aria-current={o.active ? "true" : undefined}
          className={cn(
            "rounded-md px-3 py-1 text-sm font-medium transition-colors",
            o.active
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}

/** Controles en una fila: tipo de comparación, gastos/ingresos y período (anterior / siguiente). */
export function ComparisonControls({
  params,
  today,
  label,
  extraQuery = "",
}: {
  params: ComparisonParams;
  today: IsoDate;
  label: string;
  extraQuery?: string;
}) {
  const { mode, kind, period } = params;
  const isMonth = mode === "month";
  const prev = isMonth ? addMonths(period, -1) : String(Number(period) - 1);
  const next = isMonth ? addMonths(period, 1) : String(Number(period) + 1);
  const hasNext = isMonth ? next <= monthKey(today) : next <= today.slice(0, 4);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        options={[
          {
            label: "Mes vs mes",
            href: comparisonHref(
              {
                mode: "month",
                kind,
                period: monthKey(today),
              },
              extraQuery,
            ),
            active: isMonth,
          },
          {
            label: "Año vs año",
            href: comparisonHref(
              {
                mode: "year",
                kind,
                period: today.slice(0, 4),
              },
              extraQuery,
            ),
            active: !isMonth,
          },
        ]}
      />
      <Segmented
        options={[
          {
            label: "Gastos",
            href: comparisonHref({ ...params, kind: "EXPENSE" }, extraQuery),
            active: kind === "EXPENSE",
          },
          {
            label: "Ingresos",
            href: comparisonHref({ ...params, kind: "INCOME" }, extraQuery),
            active: kind === "INCOME",
          },
        ]}
      />
      <nav
        className="flex items-center gap-1 sm:ml-auto"
        aria-label="Cambiar de período"
      >
        <Button asChild size="icon-sm" variant="outline">
          <Link
            href={comparisonHref({ ...params, period: prev }, extraQuery)}
            scroll={false}
            aria-label="Período anterior"
          >
            <ChevronLeft />
          </Link>
        </Button>
        <span className="min-w-40 text-center text-sm font-medium">
          {label}
        </span>
        {hasNext ? (
          <Button asChild size="icon-sm" variant="outline">
            <Link
              href={comparisonHref({ ...params, period: next }, extraQuery)}
              scroll={false}
              aria-label="Período siguiente"
            >
              <ChevronRight />
            </Link>
          </Button>
        ) : (
          <Button
            size="icon-sm"
            variant="outline"
            disabled
            aria-label="No hay períodos siguientes"
          >
            <ChevronRight />
          </Button>
        )}
      </nav>
    </div>
  );
}

/** Diferencia en texto con flecha y signo; color neutro (en gastos "subir" no es bueno). */
function DiffCell({ diff, pct }: { diff: number; pct: number | null }) {
  const Icon = diff > 0 ? ArrowUp : diff < 0 ? ArrowDown : Minus;
  return (
    <span className="inline-flex items-center justify-end gap-1">
      <Icon className="text-muted-foreground size-3.5" aria-hidden />
      <span className="tabular">
        {diff > 0 ? "+" : diff < 0 ? "−" : ""}
        {formatMoney(Math.abs(diff))}
      </span>
      <span className="text-muted-foreground text-xs">
        {pct === null
          ? diff === 0
            ? ""
            : "(nuevo)"
          : `(${pct > 0 ? "+" : pct < 0 ? "−" : ""}${formatPct(Math.abs(pct), 0)})`}
      </span>
    </span>
  );
}

export function CategoryComparisonTable({
  rows,
  totals,
  currentLabel,
  previousLabel,
}: {
  rows: CategoryComparisonRow[];
  totals: {
    current: number;
    previous: number;
    diff: number;
    diffPct: number | null;
  };
  currentLabel: string;
  previousLabel: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-sm">
        <caption className="sr-only">
          Comparación por categoría: {currentLabel} contra {previousLabel}
        </caption>
        <thead className="text-muted-foreground text-xs">
          <tr className="border-b">
            <th scope="col" className="py-2 text-left font-medium">
              Categoría
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              {currentLabel}
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              {previousLabel}
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              Diferencia
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.categoryId ?? "none"}>
              <th scope="row" className="py-2 pr-2 text-left font-normal">
                {r.name}
              </th>
              <td className="tabular py-2 text-right font-medium">
                {formatMoney(r.current)}
              </td>
              <td className="tabular text-muted-foreground py-2 text-right">
                {formatMoney(r.previous)}
              </td>
              <td className="py-2 text-right">
                <DiffCell diff={r.diff} pct={r.diffPct} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t font-semibold">
            <th scope="row" className="py-2 text-left">
              Total
            </th>
            <td className="tabular py-2 text-right">
              {formatMoney(totals.current)}
            </td>
            <td className="tabular py-2 text-right">
              {formatMoney(totals.previous)}
            </td>
            <td className="py-2 text-right">
              <DiffCell diff={totals.diff} pct={totals.diffPct} />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Filas máximas en la gráfica; la tabla muestra todas. */
const CHART_ROWS = 8;

/** Sección completa: controles, gráfica (8 mayores) y tabla con todas las categorías. */
export function CategoryComparisonSection({
  params,
  today,
  comparison,
  extraQuery,
}: {
  params: ComparisonParams;
  today: IsoDate;
  comparison: CategoryComparison;
  extraQuery: string;
}) {
  const { current, previous, rows, totals } = comparison;
  const kindLabel = params.kind === "EXPENSE" ? "gastos" : "ingresos";
  const periodLabel =
    params.mode === "month"
      ? capitalize(formatMonth(params.period))
      : params.period;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Comparar por categoría</CardTitle>
        <CardDescription>
          {current.label} vs {previous.label}.
          {current.partial
            ? " El período está en curso: ambos se cortan en el mismo día para que la comparación sea justa."
            : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <ComparisonControls
          params={params}
          today={today}
          label={periodLabel}
          extraQuery={extraQuery}
        />
        {comparison.missingRate ? <MissingRateNote /> : null}
        {rows.length ? (
          <>
            <CategoryComparisonChart
              rows={rows
                .slice(0, CHART_ROWS)
                .map((r) => ({
                  name: r.name,
                  current: r.current,
                  previous: r.previous,
                }))}
              currentLabel={current.label}
              previousLabel={previous.label}
            />
            {rows.length > CHART_ROWS ? (
              <p className="text-muted-foreground -mt-2 text-xs">
                La gráfica muestra las {CHART_ROWS} categorías más grandes; la
                tabla tiene las {rows.length}.
              </p>
            ) : null}
            <CategoryComparisonTable
              rows={rows}
              totals={totals}
              currentLabel={current.label}
              previousLabel={previous.label}
            />
          </>
        ) : (
          <p className="text-muted-foreground text-sm">
            No hay {kindLabel} registrados en {current.label.toLowerCase()} ni
            en {previous.label.toLowerCase()}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
