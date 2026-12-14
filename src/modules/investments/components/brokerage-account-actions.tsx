"use client";

import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/confirm-action";
import {
  archiveAccountAction,
  deleteAccountAction,
} from "@/modules/accounts/actions";

/** Archivar/restaurar y eliminar una cuenta de inversión (mismas reglas que cualquier cuenta). */
export function BrokerageAccountActions({
  id,
  name,
  archived,
  hasPositions,
}: {
  id: string;
  name: string;
  archived: boolean;
  hasPositions: boolean;
}) {
  return (
    <>
      <ConfirmAction
        title={archived ? `¿Restaurar "${name}"?` : `¿Archivar "${name}"?`}
        description={
          archived
            ? "Vuelve a aparecer en los selectores de cuentas."
            : hasPositions
              ? "Todavía tiene posiciones abiertas: seguirán contando en tu portafolio, pero la cuenta no aparecerá en los selectores. Normalmente se archiva después de vender todo y retirar el efectivo."
              : "Deja de aparecer en los selectores; su historia se conserva."
        }
        confirmLabel={archived ? "Restaurar" : "Archivar"}
        destructive={false}
        successMessage={archived ? "Cuenta restaurada" : "Cuenta archivada"}
        onConfirm={() => archiveAccountAction({ id, archived: !archived })}
        trigger={
          <Button size="sm" variant="ghost" className="text-muted-foreground">
            {archived ? <ArchiveRestore /> : <Archive />}
            {archived ? "Restaurar" : "Archivar"}
          </Button>
        }
      />
      <ConfirmAction
        title={`¿Eliminar "${name}"?`}
        description="Solo se puede eliminar una cuenta sin movimientos (sin depósitos ni operaciones). Si tiene historia, archívala."
        confirmLabel="Eliminar"
        successMessage="Cuenta eliminada"
        onConfirm={() => deleteAccountAction({ id })}
        trigger={
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground"
            aria-label={`Eliminar ${name}`}
          >
            <Trash2 />
          </Button>
        }
      />
    </>
  );
}
