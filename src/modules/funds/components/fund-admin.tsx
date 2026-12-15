"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Loader2, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/confirm-action";
import { formatDate, type IsoDate } from "@/lib/dates";
import { archiveFundAction, deleteFundAction, resyncFundAction } from "../actions";

/**
 * Aviso cuando el libro dejó de cuadrar con los extractos (p. ej. se registró
 * después un aporte con fecha anterior a un extracto). Ícono + texto: no solo color.
 */
export function FundSyncAlert({ fundId, dates }: { fundId: string; dates: IsoDate[] }) {
  const [pending, startTransition] = useTransition();
  if (!dates.length) return null;
  return (
    <div
      role="status"
      className="mb-6 flex flex-col gap-3 rounded-xl border bg-accent p-4 text-accent-foreground sm:flex-row sm:items-center"
    >
      <TriangleAlert className="size-5 shrink-0" aria-hidden />
      <p className="flex-1 text-sm">
        <strong>El saldo de la app no cuadra con {dates.length === 1 ? "el extracto" : "los extractos"} del </strong>
        {dates.map(formatDate).join(", ")}. Suele pasar al registrar un aporte o retiro con fecha anterior a un extracto
        ya guardado. Recalcula para ajustar los rendimientos.
      </p>
      <Button
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await resyncFundAction({ id: fundId });
            if (r.ok) toast.success("Rendimientos recalculados");
            else toast.error(r.error);
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
        Recalcular rendimientos
      </Button>
    </div>
  );
}

/** Archivar / restaurar / eliminar un fondo (en la página de detalle). */
export function FundManageActions({ fund }: { fund: { id: string; name: string; archived: boolean } }) {
  const router = useRouter();
  return (
    <>
      <ConfirmAction
        title={fund.archived ? `¿Restaurar "${fund.name}"?` : `¿Archivar "${fund.name}"?`}
        description={
          fund.archived
            ? "Volverá a aparecer en tus fondos y en el patrimonio."
            : "Se oculta de tus fondos y del patrimonio, pero conserva su historia. Puedes restaurarlo cuando quieras."
        }
        destructive={false}
        confirmLabel={fund.archived ? "Restaurar" : "Archivar"}
        successMessage={fund.archived ? "Fondo restaurado" : "Fondo archivado"}
        onConfirm={() => archiveFundAction({ id: fund.id, archived: !fund.archived })}
        trigger={
          <Button
            variant="ghost"
            size="icon"
            aria-label={fund.archived ? "Restaurar fondo" : "Archivar fondo"}
            title={fund.archived ? "Restaurar" : "Archivar"}
          >
            {fund.archived ? <ArchiveRestore /> : <Archive />}
          </Button>
        }
      />
      <ConfirmAction
        title={`¿Eliminar "${fund.name}"?`}
        description="Solo se pueden eliminar fondos sin aportes ni retiros (los extractos se borran con él). Si tiene historia, archívalo."
        confirmLabel="Eliminar"
        successMessage="Fondo eliminado"
        onConfirm={async () => {
          const r = await deleteFundAction({ id: fund.id });
          if (r.ok) router.push("/fondos");
          return r;
        }}
        trigger={
          <Button variant="ghost" size="icon" aria-label="Eliminar fondo" title="Eliminar" className="text-expense">
            <Trash2 />
          </Button>
        }
      />
    </>
  );
}
