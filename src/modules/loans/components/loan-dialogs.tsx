"use client";

import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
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
import { Amount } from "@/components/amount";
import { AccountSelect, type AccountChoice } from "@/components/forms/entity-selects";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { deleteTransactionAction } from "@/modules/transactions/actions";
import { lendMoreAction, recordLoanPaymentAction, writeOffLoanAction } from "../actions";
import { splitPayment } from "../domain/loan";
import type { LoanSummary } from "../queries";
import { loanMovementInput, writeOffLoanInput } from "../schemas";
import { moneyAccounts } from "./loan-form-dialog";

type LoanRef = Pick<
  LoanSummary,
  "id" | "name" | "direction" | "counterparty" | "owed" | "principal" | "pendingInterest"
>;

const undo = (id: string) => async () => {
  const r = await deleteTransactionAction({ id });
  if (r.ok) toast.success("Movimiento deshecho");
  else toast.error(r.error);
};

/** Registrar un abono (me pagan o pago): primero a intereses pendientes y luego a capital. */
export function LoanPaymentDialog({
  trigger,
  loan,
  accounts,
}: {
  trigger: ReactNode;
  loan: LoanRef;
  accounts: AccountChoice[];
}) {
  const [open, setOpen] = useState(false);
  const receivable = loan.direction === "RECEIVABLE";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {receivable ? `${loan.counterparty} te abona` : `Abonar a ${loan.counterparty}`} · {loan.name}
          </DialogTitle>
          <DialogDescription>
            {receivable ? "Te debe" : "Debes"} <strong>{formatMoney(loan.owed)}</strong>
            {loan.pendingInterest > 0 ? ` (incluye ${formatMoney(loan.pendingInterest)} de intereses)` : ""}. Cada abono
            paga primero los intereses pendientes y luego el capital.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          loan.owed > 0 ? (
            <PaymentForm loan={loan} accounts={moneyAccounts(accounts)} onDone={() => setOpen(false)} />
          ) : (
            <p className="text-sm text-muted-foreground">El préstamo no tiene saldo pendiente.</p>
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({ loan, accounts, onDone }: { loan: LoanRef; accounts: AccountChoice[]; onDone: () => void }) {
  const form = useFormAction(loanMovementInput, recordLoanPaymentAction, {
    initial: { id: loan.id, date: todayIso(), accountId: accounts[0]?.id },
    onSuccess: (data) => {
      toast.success(
        `Abono registrado: ${formatMoney(data.toInterest)} a intereses y ${formatMoney(data.toPrincipal)} a capital`,
        { action: { label: "Deshacer", onClick: undo(data.id) } },
      );
      onDone();
    },
  });
  const v = form.values;
  const amount = typeof v.amount === "number" ? v.amount : 0;
  const split = amount > 0 ? splitPayment(loan, amount) : null;
  const receivable = loan.direction === "RECEIVABLE";
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Monto" htmlFor="lp-amount" error={form.errors.amount}>
          <MoneyInput
            id="lp-amount"
            autoFocus
            value={v.amount as number | undefined}
            onChange={(n) => form.set("amount", n)}
          />
        </Field>
        <Field label="Fecha" htmlFor="lp-date" error={form.errors.date}>
          <Input id="lp-date" type="date" value={v.date ?? ""} onChange={(e) => form.set("date", e.target.value)} />
        </Field>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={() => form.set("amount", loan.owed)}
      >
        Saldar todo ({formatMoney(loan.owed)})
      </Button>
      {split ? (
        <div className="grid gap-1 rounded-lg bg-muted/50 p-3 text-sm" aria-live="polite">
          <p>
            A intereses: <Amount value={split.toInterest} className="font-medium" /> · a capital:{" "}
            <Amount value={split.toPrincipal} className="font-medium" />
          </p>
          {split.excess > 0 ? (
            <p className="text-destructive">Supera lo que se debe en {formatMoney(split.excess)}.</p>
          ) : null}
          <p className="text-xs text-muted-foreground">Con lo que se debe hoy; con una fecha pasada puede variar.</p>
        </div>
      ) : null}
      <Field
        label={receivable ? "Llega a la cuenta" : "Sale de la cuenta"}
        htmlFor="lp-account"
        error={form.errors.accountId}
      >
        <AccountSelect
          id="lp-account"
          accounts={accounts}
          value={v.accountId}
          onChange={(id) => form.set("accountId", id)}
        />
      </Field>
      <Field label="Nota (opcional)" htmlFor="lp-note">
        <Input id="lp-note" value={v.note ?? ""} onChange={(e) => form.set("note", e.target.value)} />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Registrar abono
      </Button>
    </form>
  );
}

/** Prestar más (me deben) o recibir más (debo): sube el capital desde el periodo siguiente. */
export function LendMoreDialog({
  trigger,
  loan,
  accounts,
}: {
  trigger: ReactNode;
  loan: LoanRef;
  accounts: AccountChoice[];
}) {
  const [open, setOpen] = useState(false);
  const receivable = loan.direction === "RECEIVABLE";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {receivable ? `Prestar más a ${loan.counterparty}` : `Recibir más de ${loan.counterparty}`}
          </DialogTitle>
          <DialogDescription>
            Sube el capital del préstamo; los intereses lo cuentan desde el periodo siguiente.
          </DialogDescription>
        </DialogHeader>
        {open ? <LendMoreForm loan={loan} accounts={moneyAccounts(accounts)} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function LendMoreForm({ loan, accounts, onDone }: { loan: LoanRef; accounts: AccountChoice[]; onDone: () => void }) {
  const form = useFormAction(loanMovementInput, lendMoreAction, {
    initial: { id: loan.id, date: todayIso(), accountId: accounts[0]?.id },
    onSuccess: (data) => {
      toast.success("Préstamo actualizado", { action: { label: "Deshacer", onClick: undo(data.id) } });
      onDone();
    },
  });
  const v = form.values;
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Monto" htmlFor="lm-amount" error={form.errors.amount}>
          <MoneyInput
            id="lm-amount"
            autoFocus
            value={v.amount as number | undefined}
            onChange={(n) => form.set("amount", n)}
          />
        </Field>
        <Field label="Fecha" htmlFor="lm-date" error={form.errors.date}>
          <Input id="lm-date" type="date" value={v.date ?? ""} onChange={(e) => form.set("date", e.target.value)} />
        </Field>
      </div>
      <Field
        label={loan.direction === "RECEIVABLE" ? "Sale de la cuenta" : "Llega a la cuenta"}
        htmlFor="lm-account"
        error={form.errors.accountId}
      >
        <AccountSelect
          id="lm-account"
          accounts={accounts}
          value={v.accountId}
          onChange={(id) => form.set("accountId", id)}
        />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Registrar
      </Button>
    </form>
  );
}

/** "Dar por perdido" (me deben) o "Me la perdonaron" (debo): cierra lo que falte con un gasto o un ingreso. */
export function WriteOffLoanDialog({ trigger, loan }: { trigger: ReactNode; loan: LoanRef }) {
  const [open, setOpen] = useState(false);
  const receivable = loan.direction === "RECEIVABLE";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {receivable ? "Dar por perdido" : "Me la perdonaron"} · {loan.name}
          </DialogTitle>
          <DialogDescription>
            {receivable
              ? `Lo que ${loan.counterparty} te debía en esa fecha se registra como gasto en «Préstamos incobrables» y el préstamo queda cerrado.`
              : `Lo que le debías a ${loan.counterparty} en esa fecha se registra como ingreso en «Deudas perdonadas» y la deuda queda cerrada.`}{" "}
            Desde esa fecha no se cobran más intereses. Se puede deshacer.
          </DialogDescription>
        </DialogHeader>
        {open ? <WriteOffForm loan={loan} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function WriteOffForm({ loan, onDone }: { loan: LoanRef; onDone: () => void }) {
  const form = useFormAction(writeOffLoanInput, writeOffLoanAction, {
    initial: { id: loan.id, date: todayIso() },
    successMessage: (data) => `Préstamo cerrado por ${formatMoney(data.amount)}`,
    onSuccess: onDone,
  });
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field label="Fecha" htmlFor="wo-date" error={form.errors.date}>
        <Input
          id="wo-date"
          type="date"
          value={form.values.date ?? ""}
          onChange={(e) => form.set("date", e.target.value)}
        />
      </Field>
      <Field label="Nota (opcional)" htmlFor="wo-note">
        <Input id="wo-note" value={form.values.note ?? ""} onChange={(e) => form.set("note", e.target.value)} />
      </Field>
      <Button type="submit" variant="destructive" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        {loan.direction === "RECEIVABLE" ? "Dar por perdido" : "Cerrar la deuda"}
      </Button>
    </form>
  );
}
