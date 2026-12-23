import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Amount } from "@/components/amount";
import { formatMoney, formatPct } from "@/lib/money";
import type { ProductKind, ProductYield } from "../domain/product-yields";
import type { ProductYields } from "../queries";
import { ProductRatesChart } from "./product-rates-chart";

const KIND_SINGULAR: Record<ProductKind, string> = {
  POCKET: "Cajita",
  CDT: "CDT",
  FUND: "Fondo",
  LOAN: "Préstamo",
};
/** Barras máximas en la gráfica; la tabla muestra todos. */
const CHART_ROWS = 12;

function productHref(p: ProductYield) {
  if (p.kind === "POCKET") return `/cajitas/${p.id}`;
  if (p.kind === "FUND") return `/fondos/${p.id}`;
  if (p.kind === "LOAN") return `/prestamos/${p.id}`;
  return "/cdts";
}

const rate = (value: number | null) => (value === null ? "—" : `${formatPct(value)}`);

/** Rentabilidad E.A. comparada y rendimientos acumulados de cajitas, CDTs, fondos y préstamos que me deben. */
export function ProductYieldsSection({ data }: { data: ProductYields }) {
  const { active, closed, byKind, totals } = data;
  const charted = active.filter((p) => p.rateEa !== null).slice(0, CHART_ROWS);
  const hasAny = active.length > 0 || closed.length > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Rentabilidad de tus productos</CardTitle>
        <CardDescription>
          Cajitas, CDTs, fondos y préstamos con interés que te deben. E.A. de cajita = tasa vigente; de CDT = tasa
          pactada; de fondo = la del último extracto; de préstamo = su tasa mensual llevada a E.A.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {!hasAny ? (
          <p className="text-sm text-muted-foreground">
            Aún no tienes cajitas, CDTs ni fondos. Cuando los crees, aquí podrás comparar cuánto rinde cada uno.
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {byKind.map((k) => (
                <div key={k.kind} className="rounded-xl border p-3">
                  <p className="text-sm font-medium">
                    {k.label} <span className="font-normal text-muted-foreground">({k.count} activos)</span>
                  </p>
                  <p className="mt-1 text-xl font-semibold tracking-tight">{rate(k.weightedRate)}</p>
                  <p className="text-xs text-muted-foreground">E.A. promedio ponderada por saldo</p>
                  <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-2 text-xs">
                    <dt className="text-muted-foreground">Saldo</dt>
                    <dd className="tabular text-right">{formatMoney(k.balance)}</dd>
                    <dt className="text-muted-foreground">Rendimientos</dt>
                    <dd className="text-right">
                      <Amount value={k.registeredYield} signed />
                    </dd>
                  </dl>
                </div>
              ))}
              <div className="rounded-xl border bg-accent/40 p-3">
                <p className="text-sm font-medium">Total</p>
                <p className="mt-1 text-xl font-semibold tracking-tight">{rate(totals.weightedRate)}</p>
                <p className="text-xs text-muted-foreground">E.A. promedio de todo</p>
                <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-2 text-xs">
                  <dt className="text-muted-foreground">Saldo</dt>
                  <dd className="tabular text-right">{formatMoney(totals.balance)}</dd>
                  <dt className="text-muted-foreground">Rendimientos</dt>
                  <dd className="text-right">
                    <Amount value={totals.registeredYield} signed />
                  </dd>
                  {totals.pendingYield ? (
                    <>
                      <dt className="text-muted-foreground">Causado sin registrar</dt>
                      <dd className="tabular text-right">≈ {formatMoney(totals.pendingYield)}</dd>
                    </>
                  ) : null}
                </dl>
              </div>
            </div>

            {charted.length ? (
              <div className="grid gap-2">
                <h3 className="text-sm font-medium">E.A. por producto</h3>
                <ProductRatesChart
                  rows={charted.map((p) => ({
                    name: p.name,
                    kind: p.kind,
                    rateEa: p.rateEa!,
                  }))}
                />
              </div>
            ) : null}

            {active.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-sm">
                  <caption className="sr-only">Rentabilidad y rendimientos de los productos activos</caption>
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th scope="col" className="py-2 text-left font-medium">
                        Producto
                      </th>
                      <th scope="col" className="py-2 text-left font-medium">
                        Tipo
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Saldo
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        E.A.
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Rendimientos registrados
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Causado sin registrar
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {active.map((p) => (
                      <tr key={p.id}>
                        <th scope="row" className="py-2 pr-2 text-left font-normal">
                          <Link href={productHref(p)} className="font-medium hover:underline">
                            {p.name}
                          </Link>
                          {p.institution ? (
                            <span className="text-xs text-muted-foreground"> · {p.institution}</span>
                          ) : null}
                        </th>
                        <td className="py-2 text-muted-foreground">{KIND_SINGULAR[p.kind]}</td>
                        <td className="tabular py-2 text-right">{formatMoney(p.balance)}</td>
                        <td className="tabular py-2 text-right font-medium">{rate(p.rateEa)}</td>
                        <td className="py-2 text-right">
                          <Amount value={p.registeredYield} signed />
                        </td>
                        <td className="tabular py-2 text-right text-muted-foreground">
                          {p.pendingYield ? `≈ ${formatMoney(p.pendingYield)}` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            {closed.length ? (
              <details className="rounded-lg border">
                <summary className="cursor-pointer rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted">
                  Productos cerrados ({closed.length}) — sus rendimientos cuentan en el acumulado
                </summary>
                <ul className="divide-y border-t px-3 text-sm">
                  {closed.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0 truncate">
                        {p.name}
                        <span className="text-xs text-muted-foreground">
                          {" "}
                          · {KIND_SINGULAR[p.kind]}
                          {p.rateEa !== null ? ` · ${formatPct(p.rateEa)} E.A.` : ""}
                        </span>
                      </span>
                      <Amount value={p.registeredYield} signed />
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
