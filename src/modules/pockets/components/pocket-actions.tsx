"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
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
import type { InstitutionChoice } from "@/components/forms/institution-select";
import type { PocketSummary } from "../queries";
import { archivePocketAction, deletePocketAction } from "../actions";
import { PocketFormDialog } from "./pocket-form-dialog";

/** Menú secundario de una cajita: ver detalle, editar, archivar, eliminar. */
export function PocketActions({
  pocket,
  institutions,
  accounts,
  inDetail = false,
}: {
  pocket: PocketSummary;
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  inDetail?: boolean;
}) {
  const router = useRouter();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Más acciones">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!inDetail ? (
          <DropdownMenuItem asChild>
            <Link href={`/cajitas/${pocket.id}`}>
              <Eye /> Ver detalle
            </Link>
          </DropdownMenuItem>
        ) : null}
        <PocketFormDialog
          institutions={institutions}
          accounts={accounts}
          initial={{
            id: pocket.id,
            name: pocket.name,
            institutionId: pocket.institution?.id ?? null,
            parentAccountId: pocket.parentAccount?.id ?? null,
            goalAmount: pocket.goalAmount,
            goalDate: pocket.goalDate,
            notes: pocket.notes,
            openingBalance: pocket.openingBalance,
            openingDate: pocket.openingDate,
          }}
          trigger={
            <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
              <Pencil /> Editar
            </DropdownMenuItem>
          }
        />
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            const r = await archivePocketAction({ id: pocket.id, archived: !pocket.archived });
            if (r.ok) toast.success(pocket.archived ? "Cajita restaurada" : "Cajita archivada");
            else toast.error(r.error);
          }}
        >
          {pocket.archived ? <ArchiveRestore /> : <Archive />}
          {pocket.archived ? "Restaurar" : "Archivar"}
        </DropdownMenuItem>
        <ConfirmAction
          title={`¿Eliminar "${pocket.name}"?`}
          description="Solo se pueden eliminar cajitas sin movimientos. Si tiene historia, archívala."
          confirmLabel="Eliminar"
          successMessage="Cajita eliminada"
          onConfirm={async () => {
            const r = await deletePocketAction({ id: pocket.id });
            if (r.ok && inDetail) router.push("/cajitas");
            return r;
          }}
          trigger={
            <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
              <Trash2 /> Eliminar
            </DropdownMenuItem>
          }
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
