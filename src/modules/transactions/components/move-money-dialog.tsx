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
import { AccountSelect, type AccountChoice } from "@/components/forms/entity-selects";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { createTransactionAction } from "../actions";
import { transactionInput } from "../schemas";

/**
 * Depositar en / retirar de una cuenta específica (cajita, fondo, broker…).
 * Es una TRANSFER normal entre dos cuentas del usuario.
 */
export function MoveMoneyDialog({
  trigger,
  target,
  direction,
  accounts,
  title,
  description,
}: {
  trigger: ReactNode;
  target: { id: string; name: string; currency: "COP" | "USD" };
  direction: "in" | "out";
  accounts: AccountChoice[];
  title?: string;
  description?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {title ?? (direction === "in" ? `Agregar a ${target.name}` : `Retirar de ${target.name}`)}
          </DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {open ? (
          <MoveMoneyForm
            target={target}
            direction={direction}
            accounts={accounts.filter((a) => a.id !== target.id)}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function MoveMoneyForm({
  target,
  direction,
  accounts,
  onDone,
}: {
  target: { id: string; name: string; currency: "COP" | "USD" };
  direction: "in" | "out";
  accounts: AccountChoice[];
  onDone: () => void;
}) {
  const [otherId, setOtherId] = useState<string | undefined>(accounts[0]?.id);
  const other = accounts.find((a) => a.id === otherId);
  const form = useFormAction<typeof transactionInput, unknown>(transactionInput, createTransactionAction, {
    initial: {
      type: "TRANSFER",
      date: todayIso(),
      accountId: direction === "in" ? otherId : target.id,
      counterpartAccountId: direction === "in" ? target.id : otherId,
    },
    successMessage: direction === "in" ? "Dinero agregado" : "Retiro registrado",
    onSuccess: onDone,
  });
  const set = form.set as (key: string, value: unknown) => void;
  const v = form.values as { amount?: number; date?: string; note?: string | null; counterpartAmount?: number | null };
  const source = direction === "in" ? other : target;
  const destination = direction === "in" ? target : other;
  const crossCurrency = Boolean(source && destination && source.currency !== destination.currency);

  function syncAccounts(nextOther: string | undefined) {
    setOtherId(nextOther);
    form.setValues((prev) => ({
      ...prev,
      accountId: direction === "in" ? nextOther : target.id,
      counterpartAccountId: direction === "in" ? target.id : nextOther,
    }));
  }

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field
        label={direction === "in" ? "Desde" : "Hacia"}
        htmlFor="mm-other"
        error={form.errors.accountId ?? form.errors.counterpartAccountId}
      >
        <AccountSelect id="mm-other" accounts={accounts} value={otherId} onChange={syncAccounts} />
      </Field>
      <Field label={`Monto (${source?.currency ?? "COP"})`} htmlFor="mm-amount" error={form.errors.amount}>
        <MoneyInput
          id="mm-amount"
          autoFocus
          currency={source?.currency ?? "COP"}
          value={v.amount}
          onChange={(n) => set("amount", n)}
        />
      </Field>
      {crossCurrency && destination ? (
        <Field
          label={`Monto recibido (${destination.currency})`}
          htmlFor="mm-counter"
          error={form.errors.counterpartAmount}
        >
          <MoneyInput
            id="mm-counter"
            currency={destination.currency}
            value={v.counterpartAmount}
            onChange={(n) => set("counterpartAmount", n ?? null)}
          />
        </Field>
      ) : null}
      <Field label="Fecha" htmlFor="mm-date" error={form.errors.date}>
        <Input id="mm-date" type="date" value={v.date ?? ""} onChange={(e) => set("date", e.target.value)} />
      </Field>
      <Field label="Nota (opcional)" htmlFor="mm-note">
        <Textarea id="mm-note" rows={2} value={v.note ?? ""} onChange={(e) => set("note", e.target.value)} />
      </Field>
      <Button type="submit" disabled={form.pending || !accounts.length}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        {direction === "in" ? "Agregar dinero" : "Retirar dinero"}
      </Button>
    </form>
  );
}
