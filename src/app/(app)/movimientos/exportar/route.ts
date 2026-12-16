import { requireUser } from "@/modules/auth/session";
import { exportTransactions } from "@/modules/transactions/queries";
import { transactionFiltersSchema } from "@/modules/transactions/schemas";
import { accountDelta, TRANSACTION_SOURCE_LABELS, TRANSACTION_TYPE_LABELS } from "@/modules/transactions/domain/ledger";
import { todayIso } from "@/lib/dates";

export const dynamic = "force-dynamic";

/** Exporta a CSV (compatible con Excel en español: separador ";" y BOM UTF-8) lo que muestra el filtro actual. */
export async function GET(request: Request) {
  const user = await requireUser();
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const rows = await exportTransactions(user.id, transactionFiltersSchema.parse(params));

  const header = [
    "Fecha",
    "Tipo",
    "Categoría",
    "Cuenta",
    "Entidad",
    "Cuenta destino",
    "Tarjeta",
    "Monto",
    "Moneda",
    "Nota",
    "Origen",
  ];
  const lines = rows.map((r) => [
    r.date,
    TRANSACTION_TYPE_LABELS[r.type],
    r.category?.name ?? "",
    r.account.name,
    r.account.institution ?? "",
    r.counterpartAccount?.name ?? "",
    r.card ? (r.card.last4 ? `${r.card.name} •••• ${r.card.last4}` : r.card.name) : "",
    String(r.type === "TRANSFER" ? r.amount : accountDelta(r.type, r.amount)).replace(".", ","),
    r.account.currency,
    r.note ?? "",
    TRANSACTION_SOURCE_LABELS[r.source],
  ]);
  const csv = [header, ...lines].map((cols) => cols.map(escape).join(";")).join("\r\n");

  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="movimientos-${todayIso()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

function escape(value: string): string {
  // Evita inyección de fórmulas en Excel (=, +, -, @) y escapa comillas.
  const safe = /^[=+\-@]/.test(value) && !/^-?\d/.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
