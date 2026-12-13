"use client";

import Link from "next/link";
import { Archive, ArchiveRestore, List, MoreHorizontal, Pencil, Scale, Star, Trash2 } from "lucide-react";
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
import type { InstitutionChoice } from "@/components/forms/institution-select";
import type { AccountSummary } from "../queries";
import { archiveAccountAction, deleteAccountAction, setDefaultAccountAction } from "../actions";
import { AccountFormDialog } from "./account-form-dialog";
import { AdjustBalanceDialog } from "./adjust-balance-dialog";

export function AccountActions({
  account,
  institutions,
  isDefault,
}: {
  account: AccountSummary;
  institutions: InstitutionChoice[];
  isDefault: boolean;
}) {
  const basicType = account.type === "BANK" || account.type === "WALLET" || account.type === "CASH";

  return (
    <div className="flex items-center gap-1">
      <AdjustBalanceDialog
        account={account}
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label="Cuadrar saldo" title="Cuadrar saldo">
            <Scale />
          </Button>
        }
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Más acciones">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={`/movimientos?accounts=${account.id}`}>
              <List /> Ver movimientos
            </Link>
          </DropdownMenuItem>
          {basicType ? (
            <AccountFormDialog
              institutions={institutions}
              initial={{
                id: account.id,
                type: account.type as "BANK" | "WALLET" | "CASH",
                name: account.name,
                institutionId: account.institution?.id ?? null,
                currency: account.currency,
                openingBalance: account.openingBalance,
                openingDate: account.openingDate,
                notes: account.notes,
              }}
              trigger={
                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                  <Pencil /> Editar
                </DropdownMenuItem>
              }
            />
          ) : null}
          {!isDefault && !account.archived ? (
            <DropdownMenuItem
              onSelect={async () => {
                const r = await setDefaultAccountAction({ id: account.id });
                if (r.ok) toast.success("Cuenta predeterminada actualizada");
                else toast.error(r.error);
              }}
            >
              <Star /> Usar por defecto
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={async () => {
              const r = await archiveAccountAction({ id: account.id, archived: !account.archived });
              if (r.ok) toast.success(account.archived ? "Cuenta restaurada" : "Cuenta archivada");
              else toast.error(r.error);
            }}
          >
            {account.archived ? <ArchiveRestore /> : <Archive />}
            {account.archived ? "Restaurar" : "Archivar"}
          </DropdownMenuItem>
          <ConfirmAction
            title={`¿Eliminar "${account.name}"?`}
            description="Solo se pueden eliminar cuentas sin movimientos. Si tiene historia, archívala."
            confirmLabel="Eliminar"
            successMessage="Cuenta eliminada"
            onConfirm={() => deleteAccountAction({ id: account.id })}
            trigger={
              <DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}>
                <Trash2 /> Eliminar
              </DropdownMenuItem>
            }
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
