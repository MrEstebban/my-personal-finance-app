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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate, type IsoDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { recordStatementAction } from "../actions";
import { recordStatementInput } from "../schemas";

export type StatementChoice = {
  closingDate: IsoDate;
  /** Saldo que ya tiene el extracto (o el estimado si aún no se cierra). */
  statementBalance: number | null;
  minimumPayment: number | null;
};

/**
 * Copiar los datos del extracto del banco: el pago mínimo (la app no lo calcula) y, si no coincide con el de la app,
 * el saldo facturado.
 */
export function StatementDialog({
  trigger,
  card,
  choices,
}: {
  trigger: ReactNode;
  card: { id: string; name: string };
  choices: StatementChoice[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar extracto · {card.name}</DialogTitle>
          <DialogDescription>
            Copia el pago mínimo de tu extracto. El saldo lo calcula la app con tus movimientos; cámbialo solo si el
            banco dice otra cosa (p. ej. intereses que aún no registraste).
          </DialogDescription>
        </DialogHeader>
        {open ? (
          choices.length ? (
            <StatementForm card={card} choices={choices} onDone={() => setOpen(false)} />
          ) : (
            <p className="text-sm text-muted-foreground">
              La tarjeta aún no ha tenido una fecha de corte. Podrás registrar el extracto después del primer corte.
            </p>
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function StatementForm({
  card,
  choices,
  onDone,
}: {
  card: { id: string };
  choices: StatementChoice[];
  onDone: () => void;
}) {
  const first = choices[0];
  const form = useFormAction(recordStatementInput, recordStatementAction, {
    initial: {
      cardId: card.id,
      closingDate: first.closingDate,
      statementBalance: first.statementBalance,
      minimumPayment: first.minimumPayment,
    },
    successMessage: "Extracto guardado",
    onSuccess: onDone,
  });
  const v = form.values;
  const pick = (closingDate: string) => {
    const choice = choices.find((c) => c.closingDate === closingDate);
    form.setValues((prev) => ({
      ...prev,
      closingDate,
      statementBalance: choice?.statementBalance ?? null,
      minimumPayment: choice?.minimumPayment ?? null,
    }));
  };
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field label="Fecha de corte" htmlFor="st-closing" error={form.errors.closingDate}>
        <Select value={v.closingDate} onValueChange={pick}>
          <SelectTrigger id="st-closing" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {choices.map((c) => (
              <SelectItem key={c.closingDate} value={c.closingDate}>
                {formatDate(c.closingDate)}
                {c.statementBalance !== null ? (
                  <span className="text-muted-foreground"> · {formatMoney(c.statementBalance)}</span>
                ) : null}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Saldo del extracto" htmlFor="st-balance" error={form.errors.statementBalance}>
          <MoneyInput
            id="st-balance"
            value={v.statementBalance as number | null | undefined}
            onChange={(n) => form.set("statementBalance", n ?? null)}
          />
        </Field>
        <Field label="Pago mínimo" htmlFor="st-minimum" error={form.errors.minimumPayment}>
          <MoneyInput
            id="st-minimum"
            autoFocus
            value={v.minimumPayment as number | null | undefined}
            onChange={(n) => form.set("minimumPayment", n ?? null)}
          />
        </Field>
      </div>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar extracto
      </Button>
    </form>
  );
}
