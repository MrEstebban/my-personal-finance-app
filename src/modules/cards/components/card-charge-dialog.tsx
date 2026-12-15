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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { recordCardChargeAction } from "../actions";
import { CARD_CHARGE_KINDS, CARD_CHARGE_LABELS, cardChargeInput } from "../schemas";

/** Intereses, cuota de manejo u otro cargo del banco (gasto financiero), o una devolución. */
export function CardChargeDialog({ trigger, card }: { trigger: ReactNode; card: { id: string; name: string } }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cargo del banco · {card.name}</DialogTitle>
          <DialogDescription>
            Los intereses y la cuota de manejo suben la deuda y cuentan aparte como gasto financiero. Una devolución la
            baja y entra como ingreso en “Reembolsos”.
          </DialogDescription>
        </DialogHeader>
        {open ? <ChargeForm card={card} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ChargeForm({ card, onDone }: { card: { id: string }; onDone: () => void }) {
  const form = useFormAction(cardChargeInput, recordCardChargeAction, {
    initial: { cardId: card.id, kind: "INTEREST", date: todayIso() },
    successMessage: "Registrado",
    onSuccess: onDone,
  });
  const v = form.values;
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field label="Tipo" htmlFor="ch-kind">
        <Select value={v.kind} onValueChange={(k) => form.set("kind", k as (typeof CARD_CHARGE_KINDS)[number])}>
          <SelectTrigger id="ch-kind" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CARD_CHARGE_KINDS.map((k) => (
              <SelectItem key={k} value={k}>
                {CARD_CHARGE_LABELS[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Monto" htmlFor="ch-amount" error={form.errors.amount}>
          <MoneyInput
            id="ch-amount"
            autoFocus
            value={v.amount as number | undefined}
            onChange={(n) => form.set("amount", n)}
          />
        </Field>
        <Field label="Fecha" htmlFor="ch-date" error={form.errors.date}>
          <Input id="ch-date" type="date" value={v.date ?? ""} onChange={(e) => form.set("date", e.target.value)} />
        </Field>
      </div>
      <Field label="Nota (opcional)" htmlFor="ch-note">
        <Input id="ch-note" value={v.note ?? ""} onChange={(e) => form.set("note", e.target.value)} />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Registrar
      </Button>
    </form>
  );
}
