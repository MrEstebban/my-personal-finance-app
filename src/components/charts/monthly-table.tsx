import { formatMonth, type MonthKey } from "@/lib/dates";
import { formatMoney, formatPct, type CurrencyCode } from "@/lib/money";

/**
 * Vista de tabla de una serie mensual: alternativa accesible a la gráfica que
 * la acompaña (lectores de pantalla y quien prefiera leer las cifras exactas).
 */
export function MonthlyTable({
  caption,
  columns,
  rows,
  unit = "money",
  currency = "COP",
}: {
  caption: string;
  columns: string[];
  rows: { month: MonthKey; values: (number | null)[] }[];
  unit?: "money" | "percent";
  currency?: CurrencyCode;
}) {
  const format = (v: number | null) =>
    v === null ? "—" : unit === "percent" ? formatPct(v) : formatMoney(v, currency);
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Ver como tabla</summary>
      <div className="mt-2 max-h-80 overflow-auto">
        <table className="w-full">
          <caption className="sr-only">{caption}</caption>
          <thead className="text-xs text-muted-foreground">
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
                  {capitalize(formatMonth(r.month))}
                </th>
                {r.values.map((v, i) => (
                  <td key={i} className="tabular py-1 text-right">
                    {format(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
