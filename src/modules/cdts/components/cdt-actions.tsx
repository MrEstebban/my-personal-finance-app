"use client";

import { Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/confirm-action";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { deleteCdtAction, revertCdtInterestPaymentAction, revertCdtLiquidationAction } from "../actions";

export function DeleteCdtButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmAction
      title={`¿Eliminar "${name}"?`}
      description="Se borran el CDT y su traslado de apertura (si lo hubo): el dinero vuelve a la cuenta de origen. Úsalo solo si lo registraste por error."
      confirmLabel="Eliminar"
      successMessage="CDT eliminado"
      onConfirm={() => deleteCdtAction({ id })}
      trigger={
        <Button size="sm" variant="ghost" className="text-muted-foreground">
          <Trash2 /> Eliminar
        </Button>
      }
    />
  );
}

export function RevertInterestPaymentButton({ cdtId, date, net }: { cdtId: string; date: string; net: number }) {
  return (
    <ConfirmAction
      title={`¿Deshacer el pago de intereses del ${formatDate(date)}?`}
      description={`Se borran los intereses, la retención y el traslado de ${formatMoney(net)} registrados ese día.`}
      confirmLabel="Deshacer"
      destructive={false}
      successMessage="Pago de intereses deshecho"
      onConfirm={() => revertCdtInterestPaymentAction({ cdtId, date })}
      trigger={
        <Button
          size="icon-xs"
          variant="ghost"
          className="text-muted-foreground"
          aria-label={`Deshacer el pago del ${formatDate(date)}`}
        >
          <Undo2 />
        </Button>
      }
    />
  );
}

export function RevertCdtButton({ id, name }: { id: string; name: string }) {
  return (
    <ConfirmAction
      title={`¿Revertir la liquidación de "${name}"?`}
      description="Se borran los intereses, la retención y el traslado registrados al liquidar, y el CDT vuelve a estar activo."
      confirmLabel="Revertir"
      destructive={false}
      successMessage="Liquidación revertida"
      onConfirm={() => revertCdtLiquidationAction({ id })}
      trigger={
        <Button size="sm" variant="ghost" className="text-muted-foreground">
          <Undo2 /> Revertir
        </Button>
      }
    />
  );
}
