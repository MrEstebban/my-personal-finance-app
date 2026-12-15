import type { Metadata } from "next";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { monthKey, todayIso } from "@/lib/dates";
import { requireUser } from "@/modules/auth/session";
import {
  getCashflowReport,
  getCategoryComparison,
  getProductYields,
} from "@/modules/dashboard/queries";
import {
  parseMonthRange,
  rangePresets,
} from "@/modules/dashboard/domain/cashflow-range";
import {
  CashflowSection,
  RangeFilter,
  rangeLabel,
  rangeQuery,
  TopExpensesSection,
} from "@/modules/dashboard/components/cashflow-report";
import { ProductYieldsSection } from "@/modules/dashboard/components/product-yields-section";
import { CategoryComparisonChart } from "@/modules/dashboard/components/category-comparison-chart";
import {
  CategoryComparisonTable,
  comparisonQuery,
  ComparisonControls,
  parseComparisonParams,
} from "@/modules/dashboard/components/category-comparison";
import {
  MissingRateNote,
  monthTitle,
} from "@/modules/dashboard/components/summary-widgets";

export const metadata: Metadata = { title: "Tableros" };

/** Filas máximas en la gráfica; la tabla muestra todas. */
const CHART_ROWS = 8;

export default async function DashboardsPage({
  searchParams,
}: PageProps<"/tableros">) {
  const user = await requireUser();
  const today = todayIso();
  const raw = await searchParams;
  const params = parseComparisonParams(raw, today);
  const one = (key: string) =>
    typeof raw[key] === "string" ? (raw[key] as string) : undefined;
  const range = parseMonthRange(one("desde"), one("hasta"), monthKey(today));
  const [comparison, productYields, cashflow] = await Promise.all([
    getCategoryComparison(user.id, params),
    getProductYields(user.id),
    getCashflowReport(user.id, { from: range.from, to: range.to }),
  ]);
  const rangeText = rangeLabel(range.from, range.to);
  const { current, previous, rows, totals } = comparison;
  const kindLabel = params.kind === "EXPENSE" ? "gastos" : "ingresos";
  const periodLabel =
    params.mode === "month" ? monthTitle(params.period) : params.period;

  return (
    <>
      <PageHeader
        title="Tableros"
        description="Flujo de caja, tus gastos más grandes, comparaciones entre períodos y cuánto rinden tus productos."
      />

      <section
        aria-label="Flujo de caja y top de gastos"
        className="mb-6 grid gap-4"
      >
        <RangeFilter
          from={range.from}
          to={range.to}
          presets={rangePresets(monthKey(today))}
          keepQuery={comparisonQuery(params)}
        />
        {cashflow.missingRate ? <MissingRateNote /> : null}
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <CashflowSection report={cashflow} label={rangeText} />
          </div>
          <TopExpensesSection report={cashflow} label={rangeText} />
        </div>
      </section>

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
            extraQuery={rangeQuery(range.from, range.to)}
          />
          {comparison.missingRate ? <MissingRateNote /> : null}
          {rows.length ? (
            <>
              <CategoryComparisonChart
                rows={rows.slice(0, CHART_ROWS).map((r) => ({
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

      <div className="mt-6">
        <ProductYieldsSection data={productYields} />
      </div>
    </>
  );
}
