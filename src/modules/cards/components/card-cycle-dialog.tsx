"use client";

import { useState, type ReactNode } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmAction } from "@/components/confirm-action";
import { Field } from "@/components/forms/field";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate, todayIso, type IsoDate } from "@/lib/dates";
import { deleteCardCycleAction, setCardCycleAction } from "../actions";
import type { CycleRule } from "../domain/cycle";
import { cardCycleInput } from "../schemas";
import { describeCycle } from "./card-status";
import { CycleFields } from "./cycle-fields";

/** Nueva fecha de corte con "aplica desde" (el historial y los extractos cerrados no cambian). */
export function CardCycleDialog({
  trigger,
  card,
}: {
  trigger: ReactNode;
  card: { id: string; name: string; cycle: CycleRule | null };
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Fechas de corte · {card.name}</DialogTitle>
          <DialogDescription>
            {card.cycle ? (
              <>
                Ahora: <strong>{describeCycle(card.cycle)}</strong>.{" "}
              </>
            ) : null}
            Las fechas nuevas aplican desde el día que indiques; los extractos ya cerrados no cambian.
          </DialogDescription>
        </DialogHeader>
        {open ? <CycleForm card={card} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function CycleForm({ card, onDone }: { card: { id: string; cycle: CycleRule | null }; onDone: () => void }) {
  const current = card.cycle;
  const form = useFormAction(cardCycleInput, setCardCycleAction, {
    initial: {
      cardId: card.id,
      effectiveFrom: todayIso(),
      closingDay: current?.closingDay,
      dueMode: current?.dueDay != null ? "DAY" : "DAYS_AFTER",
      dueValue: current ? (current.dueDay ?? current.dueDaysAfterClosing ?? undefined) : undefined,
    },
    successMessage: "Fechas de corte guardadas",
    onSuccess: onDone,
  });
  const set = form.set as (key: string, value: unknown) => void;
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <CycleFields values={form.values as Record<string, unknown>} set={set} errors={form.errors} />
      <Field
        label="Aplica desde"
        htmlFor="cy-from"
        error={form.errors.effectiveFrom}
        hint="Si el banco ya te avisó el cambio, pon el día desde el que rige."
      >
        <Input
          id="cy-from"
          type="date"
          value={form.values.effectiveFrom ?? ""}
          onChange={(e) => set("effectiveFrom", e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar fechas
      </Button>
    </form>
  );
}

/** Historial de fechas de corte (de la más reciente a la más antigua). */
export function CycleHistoryTable({
  cardId,
  cycles,
  today,
}: {
  cardId: string;
  cycles: (CycleRule & { id: string })[];
  today: IsoDate;
}) {
  const currentId = cycles.find((c) => c.effectiveFrom <= today)?.id;
  const firstId = cycles.at(-1)?.id;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Aplica desde</TableHead>
          <TableHead>Fechas</TableHead>
          <TableHead className="w-10">
            <span className="sr-only">Acciones</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cycles.map((c) => (
          <TableRow key={c.id}>
            <TableCell>
              <span className="flex items-center gap-2">
                {formatDate(c.effectiveFrom)}
                {c.id === currentId ? <Badge variant="secondary">Vigente</Badge> : null}
                {c.effectiveFrom > today ? <Badge variant="outline">Programada</Badge> : null}
              </span>
            </TableCell>
            <TableCell>{describeCycle(c)}</TableCell>
            <TableCell>
              {c.id !== firstId ? (
                <ConfirmAction
                  title="¿Eliminar estas fechas de corte?"
                  description={`Se borrará la regla que aplica desde el ${formatDate(c.effectiveFrom)}. No se puede si ya cerró extractos.`}
                  confirmLabel="Eliminar"
                  successMessage="Fechas de corte eliminadas"
                  onConfirm={() => deleteCardCycleAction({ cardId, cycleId: c.id })}
                  trigger={
                    <Button variant="ghost" size="icon-sm" aria-label="Eliminar fechas de corte">
                      <Trash2 />
                    </Button>
                  }
                />
              ) : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
