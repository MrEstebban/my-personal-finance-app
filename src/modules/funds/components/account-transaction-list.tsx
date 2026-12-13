import { Amount } from "@/components/amount";
import { formatDate } from "@/lib/dates";
import { accountDelta, counterpartDelta, TRANSACTION_TYPE_LABELS } from "@/modules/transactions/domain/ledger";
import type { TransactionRow } from "@/modules/transactions/queries";

/** Movimientos de una cuenta vistos desde ella (entradas en verde con +, salidas en rojo con −). */
export function AccountTransactionList({ accountId, rows }: { accountId: string; rows: TransactionRow[] }) {
  if (!rows.length) return <p className="text-muted-foreground py-6 text-center text-sm">Aún no hay movimientos.</p>;
  return (
    <ul className="divide-y">
      {rows.map((t) => {
        const incoming = t.counterpartAccount?.id === accountId;
        const signed = incoming ? counterpartDelta(t.amount, t.counterpartAmount) : accountDelta(t.type, t.amount);
        const currency = incoming ? (t.counterpartAccount?.currency ?? "COP") : t.account.currency;
        const other = incoming ? t.account.name : t.counterpartAccount?.name;
        const label =
          t.type === "TRANSFER" ? (incoming ? `Aporte desde ${other}` : `Retiro hacia ${other}`) : TRANSACTION_TYPE_LABELS[t.type];
        return (
          <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{label}</p>
              <p className="text-muted-foreground truncate text-xs">
                {formatDate(t.date)}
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
