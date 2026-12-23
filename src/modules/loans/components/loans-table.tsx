import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Amount } from "@/components/amount";
import type { AccountChoice } from "@/components/forms/entity-selects";
import { formatDate } from "@/lib/dates";
import { describeLoanRate, describeLoanRepayment } from "../domain/labels";
import type { LoanSummary } from "../queries";
import { LoanActions } from "./loan-actions";
import { LoanStatusBadge } from "./loan-status";

/** Préstamos de un lado (me deben o debo): persona, saldo, condiciones, próximo cobro o pago y estado. */
export function LoansTable({ loans, accounts }: { loans: LoanSummary[]; accounts: AccountChoice[] }) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Préstamo</TableHead>
            <TableHead className="text-right">Saldo</TableHead>
            <TableHead>Condiciones</TableHead>
            <TableHead>Próximo</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="w-10">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loans.map((loan) => (
            <TableRow key={loan.id}>
              <TableCell>
                <Link href={`/prestamos/${loan.id}`} className="font-medium hover:underline">
                  {loan.name}
                </Link>
                <span className="block text-xs text-muted-foreground">
                  {loan.counterparty} · desde el {formatDate(loan.terms.startDate)}
                </span>
              </TableCell>
              <TableCell className="text-right">
                <Amount value={loan.owed} className="font-medium" />
                {loan.pendingInterest > 0 ? (
                  <span className="block text-xs text-muted-foreground">
                    incluye <Amount value={loan.pendingInterest} /> de intereses
                  </span>
                ) : null}
              </TableCell>
              <TableCell className="min-w-44">
                {describeLoanRate(loan.terms)}
                <span className="block text-xs text-muted-foreground">{describeLoanRepayment(loan.terms)}</span>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {loan.nextDue ? (
                  <>
                    <Amount value={loan.nextDue.amount} />
                    <span className="block text-xs text-muted-foreground">
                      {loan.nextDue.installment !== null ? `Cuota ${loan.nextDue.installment} · ` : "Se espera el "}
                      {formatDate(loan.nextDue.date)}
                    </span>
                  </>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell>
                <LoanStatusBadge status={loan.status} direction={loan.direction} />
              </TableCell>
              <TableCell>
                <LoanActions loan={loan} accounts={accounts} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
