import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Amount } from "@/components/amount";
import { formatDate } from "@/lib/dates";
import type { TransactionRow } from "@/modules/transactions/queries";
import { accountDelta, counterpartDelta, TRANSACTION_TYPE_LABELS } from "@/modules/transactions/domain/ledger";

/** Movimientos de una cuenta con el efecto (±) sobre esa cuenta. */
export function AccountTransactionsTable({ accountId, rows }: { accountId: string; rows: TransactionRow[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Fecha</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Detalle</TableHead>
          <TableHead className="text-right">Monto</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((t) => {
          const isMain = t.account.id === accountId;
          const delta = isMain ? accountDelta(t.type, t.amount) : counterpartDelta(t.amount, t.counterpartAmount);
          const currency = isMain ? t.account.currency : (t.counterpartAccount?.currency ?? t.account.currency);
          const other = isMain ? t.counterpartAccount?.name : t.account.name;
          const detail =
            t.type === "TRANSFER" && other ? `${isMain ? "Hacia" : "Desde"} ${other}` : (t.category?.name ?? null);
          return (
            <TableRow key={t.id}>
              <TableCell className="tabular whitespace-nowrap">{formatDate(t.date)}</TableCell>
              <TableCell>
                <Badge variant="outline">{TRANSACTION_TYPE_LABELS[t.type]}</Badge>
              </TableCell>
              <TableCell className="max-w-64">
                <p className="truncate">{detail ?? t.note ?? "—"}</p>
                {detail && t.note ? <p className="text-muted-foreground truncate text-xs">{t.note}</p> : null}
              </TableCell>
              <TableCell className="text-right">
                <Amount value={delta} currency={currency} signed />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
