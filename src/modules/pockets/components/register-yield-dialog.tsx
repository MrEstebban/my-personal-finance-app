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
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate, todayIso, type IsoDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { registerPocketYieldAction } from "../actions";
import { registerPocketYieldInput } from "../schemas";

/**
 * Registrar lo que realmente pagó la entidad. Se precarga con la estimación,
 * pero el valor que manda es el que muestra la app del banco.
 */
export function RegisterYieldDialog({
  trigger,
  pocket,
}: {
  trigger: ReactNode;
  pocket: { id: string; name: string; accruedYield: number; baselineDate: IsoDate };
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar rendimientos · {pocket.name}</DialogTitle>
          <DialogDescription>
            Estimado desde el {formatDate(pocket.baselineDate)}: <strong>{formatMoney(pocket.accruedYield)}</strong>.
            Escribe el valor real que te pagó la entidad; la próxima estimación arrancará desde esta fecha.
          </DialogDescription>
        </DialogHeader>
        {open ? <RegisterYieldForm pocket={pocket} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function RegisterYieldForm({ pocket, onDone }: { pocket: { id: string; accruedYield: number }; onDone: () => void }) {
  const form = useFormAction(registerPocketYieldInput, registerPocketYieldAction, {
    initial: { pocketId: pocket.id, date: todayIso(), amount: Math.round(pocket.accruedYield) || undefined },
    successMessage: "Rendimientos registrados",
    onSuccess: onDone,
  });
  const v = form.values;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field
        label="Rendimientos recibidos"
        htmlFor="py-amount"
        error={form.errors.amount}
        hint="Si la cajita perdió dinero (poco común), escribe el valor con signo menos."
      >
        <MoneyInput
          id="py-amount"
          autoFocus
          allowNegative
          value={v.amount as number | undefined}
          onChange={(n) => form.set("amount", n)}
        />
      </Field>
      <Field label="Fecha" htmlFor="py-date" error={form.errors.date}>
        <Input id="py-date" type="date" value={v.date ?? ""} onChange={(e) => form.set("date", e.target.value)} />
      </Field>
      <Field label="Nota (opcional)" htmlFor="py-note">
        <Textarea
          id="py-note"
          rows={2}
          placeholder="Ej. Rendimientos de noviembre"
          value={v.note ?? ""}
          onChange={(e) => form.set("note", e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Registrar rendimientos
      </Button>
    </form>
  );
}
