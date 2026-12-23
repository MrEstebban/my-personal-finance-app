import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight, ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/modules/auth/session";
import { listAccountOptions } from "@/modules/accounts/queries";
import { listCardOptions } from "@/modules/cards/queries";
import { listCategoryOptions } from "@/modules/categories/service";
import { listInstitutions } from "@/modules/institutions/service";
import { listTransactions } from "@/modules/transactions/queries";
import { transactionFiltersSchema } from "@/modules/transactions/schemas";
import { TransactionFilters } from "@/modules/transactions/components/transaction-filters";
import { TransactionsTable } from "@/modules/transactions/components/transactions-table";

export const metadata: Metadata = { title: "Movimientos" };

export default async function TransactionsPage({ searchParams }: PageProps<"/movimientos">) {
  const user = await requireUser();
  const raw = await searchParams;
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const filters = transactionFiltersSchema.parse(flat);

  const [result, accounts, cards, categories, institutions] = await Promise.all([
    listTransactions(user.id, filters),
    listAccountOptions(user.id, { includeLoans: true }),
    // Con las archivadas, para poder filtrar su historia.
    listCardOptions(user.id, { includeArchived: true }),
    listCategoryOptions(user.id),
    listInstitutions(user.id),
  ]);

  const pageHref = (page: number) => {
    const params = new URLSearchParams(flat as Record<string, string>);
    params.set("page", String(page));
    return `/movimientos?${params.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Movimientos"
        description="Historial general de todas tus cuentas, cajitas, CDTs, fondos e inversiones."
      />

      <Card className="mb-4">
        <CardContent>
          <TransactionFilters
            accounts={accounts}
            cards={cards}
            categories={categories}
            institutions={institutions.map((i) => ({ id: i.id, name: i.name, color: i.color }))}
          />
        </CardContent>
      </Card>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Summary label="Movimientos" value={<span className="tabular">{result.total.toLocaleString("es-CO")}</span>} />
        <Summary label="Ingresos" value={<Amount value={result.totals.income} signed />} />
        <Summary label="Gastos" value={<Amount value={-result.totals.expense} signed />} />
        <Summary
          label="Neto (ingresos − gastos)"
          value={<Amount value={result.totals.income - result.totals.expense} signed />}
        />
      </div>
      {result.totals.missingRate ? (
        <p
          role="status"
          className="-mt-2 mb-4 flex items-start gap-2 rounded-lg bg-accent px-3 py-2 text-xs text-accent-foreground"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Hay movimientos en USD de meses sin TRM registrada: no se incluyen en los totales.
        </p>
      ) : result.totals.convertedUsd ? (
        <p className="-mt-2 mb-4 text-xs text-muted-foreground">
          Totales en pesos: los montos en USD se convierten con la TRM al cierre de cada mes.
        </p>
      ) : null}

      <Card>
        <CardContent>
          {result.rows.length ? (
            <TransactionsTable
              rows={result.rows}
              accounts={accounts}
              cards={cards.filter((c) => !c.archived)}
              categories={categories}
            />
          ) : (
            <EmptyState
              icon={ArrowLeftRight}
              title="No hay movimientos con estos filtros"
              description="Cambia el rango de fechas o limpia los filtros. También puedes registrar uno con el botón Registrar."
            />
          )}
        </CardContent>
      </Card>

      {result.pageCount > 1 ? (
        <nav className="mt-4 flex items-center justify-center gap-3" aria-label="Paginación">
          <PageLink href={filters.page > 1 ? pageHref(filters.page - 1) : null}>
            <ChevronLeft /> Anterior
          </PageLink>
          <span className="text-sm text-muted-foreground">
            Página {Math.min(filters.page, result.pageCount)} de {result.pageCount}
          </span>
          <PageLink href={filters.page < result.pageCount ? pageHref(filters.page + 1) : null}>
            Siguiente <ChevronRight />
          </PageLink>
        </nav>
      ) : null}
    </>
  );
}

/** Enlace de paginación; sin `href` se muestra como botón deshabilitado (un <a> no se puede deshabilitar). */
function PageLink({ href, children }: { href: string | null; children: React.ReactNode }) {
  if (!href) {
    return (
      <Button variant="outline" size="sm" disabled>
        {children}
      </Button>
    );
  }
  return (
    <Button variant="outline" size="sm" asChild>
      <Link href={href}>{children}</Link>
    </Button>
  );
}

function Summary({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Card size="sm" className="gap-1 px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold">{value}</p>
    </Card>
  );
}
