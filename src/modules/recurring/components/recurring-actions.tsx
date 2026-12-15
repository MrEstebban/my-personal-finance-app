"use client";

import { useTransition } from "react";
import { Loader2, Pause, Play, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/confirm-action";
import {
  deleteRecurringRuleAction,
  runMyRecurringAction,
  setRecurringRuleActiveAction,
} from "../actions";

export function ToggleRecurringButton({
  id,
  name,
  active,
}: {
  id: string;
  name: string;
  active: boolean;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      className="text-muted-foreground"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await setRecurringRuleActiveAction({ id, active: !active });
          if (r.ok)
            toast.success(
              active ? `"${name}" en pausa` : `"${name}" reanudado`,
            );
          else toast.error(r.error);
        })
      }
    >
      {pending ? (
        <Loader2 className="animate-spin" />
      ) : active ? (
        <Pause />
      ) : (
        <Play />
      )}
      {active ? "Pausar" : "Reanudar"}
    </Button>
  );
}

export function DeleteRecurringButton({
  id,
  name,
}: {
  id: string;
  name: string;
}) {
  return (
    <ConfirmAction
      title={`¿Eliminar "${name}"?`}
      description="Deja de crear movimientos. Los que ya creó se conservan en Movimientos."
      confirmLabel="Eliminar"
      successMessage="Recurrente eliminado"
      onConfirm={() => deleteRecurringRuleAction({ id })}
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
  );
}

/** Pone al día ahora las reglas (normalmente lo hace el proceso diario). */
export function RunRecurringNowButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await runMyRecurringAction({});
          if (!r.ok) {
            toast.error(r.error);
            return;
          }
          const { created, paused, errors } = r.data;
          if (errors.length)
            toast.error(
              `${errors.length} recurrente(s) no se pudieron procesar`,
            );
          toast.success(
            created
              ? `${created} ${created === 1 ? "movimiento creado" : "movimientos creados"}`
              : "Todo está al día",
          );
          if (paused)
            toast.info(
              `${paused} recurrente(s) en pausa porque su cuenta está archivada`,
            );
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
      Poner al día
    </Button>
  );
}
