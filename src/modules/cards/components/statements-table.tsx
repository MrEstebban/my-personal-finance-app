import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Amount } from "@/components/amount";
import { formatDate } from "@/lib/dates";
import type { CardStatementRow } from "../queries";
import { StatementStatusBadge } from "./card-status";

/**
 * Extractos de una tarjeta (del más reciente al más antiguo), con su estado derivado de los pagos y, si hay compras
 * diferidas, las cuotas (capital + intereses) que factura cada uno.
 */
export function StatementsTable({
  statements,
  accountId,
}: {
  statements: (CardStatementRow & { installmentsBilled?: number })[];
  accountId: string;
}) {
  if (!statements.length) {
    return (
      <p className="text-sm text-muted-foreground">
        Aún no hay extractos cerrados. Se cierran al pagar la tarjeta o al registrar los datos del banco.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Corte</TableHead>
            <TableHead>Fecha límite</TableHead>
            <TableHead className="text-right">Saldo</TableHead>
            <TableHead className="text-right">Mínimo</TableHead>
            <TableHead className="text-right">Pagado</TableHead>
            <TableHead>Estado</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {statements.map((s) => (
            <TableRow key={s.id}>
              <TableCell>
                <Link
                  href={`/movimientos?accounts=${accountId}&from=${s.periodStart}&to=${s.closingDate}`}
                  className="hover:underline"
                  title={`Movimientos del ${formatDate(s.periodStart)} al ${formatDate(s.closingDate)}`}
                >
                  {formatDate(s.closingDate)}
                </Link>
                {s.source === "WEB" ? (
                  <span className="block text-xs text-muted-foreground">Datos del banco</span>
                ) : null}
              </TableCell>
              <TableCell>{formatDate(s.dueDate)}</TableCell>
              <TableCell className="text-right">
                <Amount value={s.statementBalance} />
                {s.installmentsBilled ? (
                  <span className="block text-xs text-muted-foreground">
                    Incluye cuotas: <Amount value={s.installmentsBilled} />
                  </span>
                ) : null}
              </TableCell>
              <TableCell className="text-right">
                {s.minimumPayment !== null ? <Amount value={s.minimumPayment} /> : "—"}
              </TableCell>
              <TableCell className="text-right">
                <Amount value={s.state.paid} />
              </TableCell>
              <TableCell>
                <StatementStatusBadge status={s.state.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
