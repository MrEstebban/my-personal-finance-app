import { Amount } from "@/components/amount";
import { formatDate } from "@/lib/dates";
import { accountDelta, counterpartDelta, TRANSACTION_TYPE_LABELS } from "../domain/ledger";
import type { TransactionRow } from "../queries";

/**
 * Movimientos de UNA cuenta vistos desde ella: cada monto con el efecto (±) sobre
 * esa cuenta y en su moneda. Lo usan las páginas de detalle (cajitas, fondos…).
 * `transferLabels` permite textos propios, ej. "Aporte desde" / "Retiro hacia" en fondos.
 */
export function AccountTransactionsList({
  accountId,
  rows,
  transferLabels = { in: "Desde", out: "Hacia" },
  emptyText = "Aún no hay movimientos.",
}: {
  accountId: string;
  rows: TransactionRow[];
  transferLabels?: { in: string; out: string };
  emptyText?: string;
}) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <ul className="divide-y">
      {rows.map((t) => {
        const incoming = t.account.id !== accountId && t.counterpartAccount?.id === accountId;
        const signed = incoming ? counterpartDelta(t.amount, t.counterpartAmount) : accountDelta(t.type, t.amount);
        const currency = incoming ? (t.counterpartAccount?.currency ?? t.account.currency) : t.account.currency;
        const other = incoming ? t.account.name : t.counterpartAccount?.name;
        const label =
          t.type === "TRANSFER" && other
            ? `${incoming ? transferLabels.in : transferLabels.out} ${other}`
            : (t.category?.name ?? TRANSACTION_TYPE_LABELS[t.type]);
        return (
          <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{label}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDate(t.date)}
                {t.category || t.type === "TRANSFER" ? ` · ${TRANSACTION_TYPE_LABELS[t.type]}` : ""}
                {t.note ? ` · ${t.note}` : ""}
              </p>
            </div>
            <Amount value={signed} currency={currency} signed className="text-sm font-medium" />
          </li>
        );
      })}
    </ul>
  );
}
