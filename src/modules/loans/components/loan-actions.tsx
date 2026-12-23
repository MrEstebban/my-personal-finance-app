"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  Ban,
  Eye,
  HandCoins,
  MoreHorizontal,
  Pencil,
  PlusCircle,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmAction } from "@/components/confirm-action";
import type { AccountChoice } from "@/components/forms/entity-selects";
import { deleteLoanAction, setLoanArchivedAction, undoLoanWriteOffAction } from "../actions";
import type { LoanSummary } from "../queries";
import { LendMoreDialog, LoanPaymentDialog, WriteOffLoanDialog } from "./loan-dialogs";
import { LoanFormDialog } from "./loan-form-dialog";

/** Menú de un préstamo: ver, abonar, prestar más, editar, cerrar (o deshacerlo), archivar y eliminar. */
export function LoanActions({
  loan,
  accounts,
  inDetail = false,
}: {
  loan: LoanSummary;
  accounts: AccountChoice[];
  inDetail?: boolean;
}) {
  const router = useRouter();
  const receivable = loan.direction === "RECEIVABLE";
  const closed = loan.writtenOffAt !== null;
  const keepOpen = (e: Event) => e.preventDefault();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Más acciones de ${loan.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!inDetail ? (
          <DropdownMenuItem asChild>
            <Link href={`/prestamos/${loan.id}`}>
              <Eye /> Ver detalle
            </Link>
          </DropdownMenuItem>
        ) : null}
        {!loan.archived && !closed && loan.owed > 0 ? (
          <LoanPaymentDialog
            loan={loan}
            accounts={accounts}
            trigger={
              <DropdownMenuItem onSelect={keepOpen}>
                <HandCoins /> Registrar abono
              </DropdownMenuItem>
            }
          />
        ) : null}
        {!loan.archived && !closed ? (
          <LendMoreDialog
            loan={loan}
            accounts={accounts}
            trigger={
              <DropdownMenuItem onSelect={keepOpen}>
                <PlusCircle /> {receivable ? "Prestar más" : "Recibir más"}
              </DropdownMenuItem>
            }
          />
        ) : null}
        {!loan.archived ? (
          <LoanFormDialog
            loan={loan}
            accounts={accounts}
            trigger={
              <DropdownMenuItem onSelect={keepOpen}>
                <Pencil /> Editar condiciones
              </DropdownMenuItem>
            }
          />
        ) : null}
        {!loan.archived && !closed && loan.owed > 0 ? (
          <WriteOffLoanDialog
            loan={loan}
            trigger={
              <DropdownMenuItem onSelect={keepOpen}>
                <Ban /> {receivable ? "Dar por perdido" : "Me la perdonaron"}
              </DropdownMenuItem>
            }
          />
        ) : null}
        {closed && !loan.archived ? (
          <DropdownMenuItem
            onSelect={async () => {
              const r = await undoLoanWriteOffAction({ id: loan.id });
              if (r.ok) toast.success("Cierre deshecho");
              else toast.error(r.error);
            }}
          >
            <RotateCcw /> Deshacer cierre
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        {loan.archived || loan.owed === 0 ? (
          <DropdownMenuItem
            onSelect={async () => {
              const r = await setLoanArchivedAction({ id: loan.id, archived: !loan.archived });
              if (r.ok) toast.success(loan.archived ? "Préstamo restaurado" : "Préstamo archivado");
              else toast.error(r.error);
            }}
          >
            {loan.archived ? <ArchiveRestore /> : <Archive />}
            {loan.archived ? "Restaurar" : "Archivar"}
          </DropdownMenuItem>
        ) : null}
        <ConfirmAction
          title={`¿Eliminar "${loan.name}"?`}
          description="Solo se puede eliminar un préstamo sin abonos ni más movimientos (registrado por error). Se borran también su transferencia inicial y sus intereses."
          confirmLabel="Eliminar"
          successMessage="Préstamo eliminado"
          onConfirm={async () => {
            const r = await deleteLoanAction({ id: loan.id });
            if (r.ok && inDetail) router.push("/prestamos");
            return r;
          }}
          trigger={
            <DropdownMenuItem variant="destructive" onSelect={keepOpen}>
              <Trash2 /> Eliminar
            </DropdownMenuItem>
          }
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
