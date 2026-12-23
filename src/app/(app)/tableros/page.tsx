import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, LineChart, PiggyBank, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { monthKey, todayIso } from "@/lib/dates";
import { requireUser } from "@/modules/auth/session";
import {
  getCardsReport,
  getLoansReport,
  getCashflowReport,
  getCategoryComparison,
  getProductYields,
  hasDashboardData,
} from "@/modules/dashboard/queries";
import { parseMonthRange, rangePresets } from "@/modules/dashboard/domain/cashflow-range";
import {
  CashflowSection,
  RangeFilter,
  rangeLabel,
  rangeQuery,
  TopExpensesSection,
} from "@/modules/dashboard/components/cashflow-report";
import {
  CategoryComparisonSection,
  comparisonQuery,
  parseComparisonParams,
} from "@/modules/dashboard/components/category-comparison";
import { ProductYieldsSection } from "@/modules/dashboard/components/product-yields-section";
import { CardsReportSection } from "@/modules/dashboard/components/cards-report";
import { LoansReportSection } from "@/modules/dashboard/components/loans-report";
import { MissingRateNote } from "@/modules/dashboard/components/summary-widgets";

export const metadata: Metadata = { title: "Tableros" };

/** Secciones de la página (para la navegación interna). */
const SECTIONS = [
  { id: "flujo-de-caja", label: "Flujo de caja" },
  { id: "top-de-gastos", label: "Top de gastos" },
  { id: "tarjetas", label: "Tarjetas" },
  { id: "prestamos", label: "Préstamos" },
  { id: "comparar", label: "Comparar por categoría" },
  { id: "rentabilidad", label: "Rentabilidad" },
];

/**
 * Tableros: flujo de caja, top de gastos, tarjetas y préstamos (filtro de rango arriba), comparación
 * por categoría entre períodos y rentabilidad de cajitas, CDTs, fondos y préstamos. Todos
 * los filtros viven en la URL y cada sección conserva los de las demás.
 */
export default async function DashboardsPage({ searchParams }: PageProps<"/tableros">) {
  const user = await requireUser();
  const today = todayIso();
  const raw = await searchParams;
  const one = (key: string) => (typeof raw[key] === "string" ? (raw[key] as string) : undefined);
  const params = parseComparisonParams(raw, today);
  const range = parseMonthRange(one("desde"), one("hasta"), monthKey(today));

  const header = (
    <PageHeader
      title="Tableros"
      description="Flujo de caja, tus gastos más grandes, comparaciones entre períodos y cuánto rinden tus productos."
    />
  );

  if (!(await hasDashboardData(user.id))) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={BarChart3}
            title="Aún no hay datos para tus tableros"
            description="Registra ingresos y gastos con el botón Registrar, o crea tus cajitas, CDTs o fondos. Aquí verás tu flujo de caja, tus gastos más grandes, comparaciones entre meses y cuánto rinde cada producto."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href="/cajitas">
                    <PiggyBank /> Cajitas
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href="/cdts">
                    <ScrollText /> CDTs
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href="/fondos">
                    <LineChart /> Fondos
                  </Link>
                </Button>
              </div>
            }
          />
        </Card>
      </>
    );
  }

  const [cashflow, cards, loans, comparison, productYields] = await Promise.all([
    getCashflowReport(user.id, { from: range.from, to: range.to }),
    getCardsReport(user.id, { from: range.from, to: range.to }),
    getLoansReport(user.id, { from: range.from, to: range.to }),
    getCategoryComparison(user.id, params),
    getProductYields(user.id),
  ]);
  const rangeText = rangeLabel(range.from, range.to);

  return (
    <>
      {header}

      <nav aria-label="Secciones de la página" className="-mt-2 mb-5 flex gap-2 overflow-x-auto pb-1">
        {SECTIONS.filter(
          (s) => (s.id !== "tarjetas" || cards.hasCards) && (s.id !== "prestamos" || loans.hasLoans),
        ).map((s) => (
          <Button key={s.id} asChild size="sm" variant="ghost" className="shrink-0">
            <a href={`#${s.id}`}>{s.label}</a>
          </Button>
        ))}
      </nav>

      <div className="grid gap-6">
        {/* El filtro de rango va primero y aplica a flujo de caja y top de gastos. */}
        <section aria-label="Rango de meses" className="grid gap-4">
          <RangeFilter
            from={range.from}
            to={range.to}
            presets={rangePresets(monthKey(today))}
            keepQuery={comparisonQuery(params)}
          />
          {cashflow.missingRate || cards.missingRate ? <MissingRateNote /> : null}
          <div className="grid gap-6 lg:grid-cols-3">
            <section id="flujo-de-caja" className="scroll-mt-20 lg:col-span-2">
              <CashflowSection report={cashflow} label={rangeText} />
            </section>
            <section id="top-de-gastos" className="scroll-mt-20">
              <TopExpensesSection report={cashflow} label={rangeText} />
            </section>
          </div>
          {cards.hasCards ? (
            <section id="tarjetas" className="scroll-mt-20">
              <CardsReportSection report={cards} label={rangeText} />
            </section>
          ) : null}
          {loans.hasLoans ? (
            <section id="prestamos" className="scroll-mt-20">
              <LoansReportSection report={loans} label={rangeText} />
            </section>
          ) : null}
        </section>

        <section id="comparar" className="scroll-mt-20">
          <CategoryComparisonSection
            params={params}
            today={today}
            comparison={comparison}
            extraQuery={rangeQuery(range.from, range.to)}
          />
        </section>

        <section id="rentabilidad" className="scroll-mt-20">
          <ProductYieldsSection data={productYields} />
        </section>
      </div>
    </>
  );
}
