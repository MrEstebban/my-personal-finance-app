"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  Eye,
  MoreHorizontal,
  Pencil,
  Receipt,
  Scale,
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
import type { InstitutionChoice } from "@/components/forms/institution-select";
import { deleteCardAction, setCardArchivedAction } from "../actions";
import type { CardSummary } from "../queries";
import { CardAdjustDialog } from "./card-adjust-dialog";
import { CardChargeDialog } from "./card-charge-dialog";
import { CardCycleDialog } from "./card-cycle-dialog";
import { CardFormDialog } from "./card-form-dialog";

/** Menú secundario de una tarjeta: ver detalle, editar, fechas de corte, cargo del banco, archivar, eliminar. */
export function CardActions({
  card,
  institutions,
  accounts,
  inDetail = false,
}: {
  card: CardSummary;
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  inDetail?: boolean;
}) {
  const router = useRouter();
  const credit = card.kind === "CREDIT";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Más acciones de ${card.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!inDetail ? (
          <DropdownMenuItem asChild>
            <Link href={`/tarjetas/${card.id}`}>
              <Eye /> Ver detalle
            </Link>
          </DropdownMenuItem>
        ) : null}
        <CardFormDialog
          institutions={institutions}
          accounts={accounts}
          initial={{
            id: card.id,
            kind: card.kind,
            name: card.name,
            network: card.network,
            last4: card.last4,
            institutionId: card.institution?.id ?? null,
            creditLimit: card.credit?.creditLimit ?? null,
            accountId: credit ? null : card.account.id,
          }}
          trigger={
            <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
              <Pencil /> Editar
            </DropdownMenuItem>
          }
        />
        {credit && !card.archived ? (
          <>
            <CardCycleDialog
              card={{ id: card.id, name: card.name, cycle: card.credit?.cycle ?? null }}
              trigger={
                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                  <CalendarClock /> Fechas de corte
                </DropdownMenuItem>
              }
            />
            <CardChargeDialog
              card={card}
              trigger={
                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                  <Receipt /> Cargo del banco
                </DropdownMenuItem>
              }
            />
            <CardAdjustDialog
              card={{ id: card.id, name: card.name, debt: card.credit?.debt ?? 0 }}
              trigger={
                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                  <Scale /> Cuadrar deuda
                </DropdownMenuItem>
              }
            />
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            const r = await setCardArchivedAction({ id: card.id, archived: !card.archived });
            if (r.ok) toast.success(card.archived ? "Tarjeta restaurada" : "Tarjeta archivada");
            else toast.error(r.error);
          }}
        >
          {card.archived ? <ArchiveRestore /> : <Archive />}
          {card.archived ? "Restaurar" : "Archivar"}
        </DropdownMenuItem>
        <ConfirmAction
          title={`¿Eliminar "${card.name}"?`}
          description="Solo se pueden eliminar tarjetas sin movimientos. Si tiene historia, archívala."
          confirmLabel="Eliminar"
          successMessage="Tarjeta eliminada"
          onConfirm={async () => {
            const r = await deleteCardAction({ id: card.id });
            if (r.ok && inDetail) router.push("/tarjetas");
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
