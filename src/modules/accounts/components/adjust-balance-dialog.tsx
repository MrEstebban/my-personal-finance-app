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
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { adjustBalanceAction } from "../actions";
import { adjustBalanceInput } from "../schemas";

/** "Mi banco dice que tengo X": crea un ajuste por la diferencia. */
export function AdjustBalanceDialog({
  trigger,
  account,
}: {
  trigger: ReactNode;
  account: { id: string; name: string; balance: number; currency: CurrencyCode };
}) {
  const [open, setOpen] = useState(false);
  const form = useFormAction(adjustBalanceInput, adjustBalanceAction, {
    initial: { accountId: account.id, date: todayIso(), realBalance: account.balance },
    successMessage: (r) => `Ajuste de ${formatMoney(r.diff, account.currency)} registrado`,
    onSuccess: () => setOpen(false),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cuadrar saldo · {account.name}</DialogTitle>
          <DialogDescription>
            Saldo en la app: <strong>{formatMoney(account.balance, account.currency)}</strong>. Escribe el saldo real
            que muestra tu banco y se registrará un ajuste por la diferencia.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.submit} className="grid gap-4">
          <Field label="Saldo real" htmlFor="adj-balance" error={form.errors.realBalance}>
            <MoneyInput
              id="adj-balance"
              currency={account.currency}
              allowNegative
              value={form.values.realBalance as number | undefined}
              onChange={(n) => form.set("realBalance", n)}
            />
          </Field>
          <Field label="Fecha" htmlFor="adj-date" error={form.errors.date}>
            <Input
              id="adj-date"
              type="date"
              value={form.values.date ?? ""}
              onChange={(e) => form.set("date", e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={form.pending}>
            {form.pending ? <Loader2 className="animate-spin" /> : null}
            Registrar ajuste
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
