"use client";

import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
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
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { adjustCardDebtAction } from "../actions";
import { adjustCardDebtInput } from "../schemas";

/** "El banco dice que debo X": ajusta la deuda de la tarjeta por la diferencia. */
export function CardAdjustDialog({
  trigger,
  card,
}: {
  trigger: ReactNode;
  card: { id: string; name: string; debt: number };
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cuadrar deuda · {card.name}</DialogTitle>
          <DialogDescription>
            Según tus movimientos debes <strong>{formatMoney(card.debt)}</strong>. Si el banco dice otra cosa, escribe
            lo que debes de verdad y se registra un ajuste por la diferencia. Si la diferencia son intereses o la cuota
            de manejo, mejor usa “Cargo del banco”: así cuentan como gasto financiero.
          </DialogDescription>
        </DialogHeader>
        {open ? <AdjustForm card={card} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function AdjustForm({ card, onDone }: { card: { id: string; debt: number }; onDone: () => void }) {
  const form = useFormAction(adjustCardDebtInput, adjustCardDebtAction, {
    initial: { cardId: card.id, debt: card.debt, date: todayIso() },
    successMessage: (r) =>
      r.debtChange > 0 ? `La deuda subió ${formatMoney(r.debtChange)}` : `La deuda bajó ${formatMoney(-r.debtChange)}`,
    onSuccess: onDone,
  });
  const v = form.values;
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lo que debes según el banco" htmlFor="adj-debt" error={form.errors.debt}>
          <MoneyInput
            id="adj-debt"
            autoFocus
            value={v.debt as number | undefined}
            onChange={(n) => form.set("debt", n ?? 0)}
          />
        </Field>
        <Field label="A la fecha" htmlFor="adj-date" error={form.errors.date}>
          <Input id="adj-date" type="date" value={v.date ?? ""} onChange={(e) => form.set("date", e.target.value)} />
        </Field>
      </div>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Cuadrar deuda
      </Button>
    </form>
  );
}
