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
import { Amount } from "@/components/amount";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { AccountSelect, type AccountChoice } from "@/components/forms/entity-selects";
import { useFormAction } from "@/hooks/use-form-action";
import { addDays, formatDate, minDate, todayIso } from "@/lib/dates";
import { formatMoney, formatPct, round2 } from "@/lib/money";
import { payCdtInterestAction } from "../actions";
import { INTEREST_PAYMENT_LABELS } from "../domain/cdt";
import type { CdtSummary } from "../queries";
import { cdtInterestPaymentInput } from "../schemas";
import { cdtMoneyAccounts } from "./cdt-form-dialog";

type PayableCdt = Pick<
  CdtSummary,
  "id" | "name" | "startDate" | "maturityDate" | "withholdingPct" | "interestPayment" | "nextInterestPayment"
>;

/**
 * Pago periódico de intereses (CDT mensual, trimestral o semestral): los
 * intereses netos llegan a una cuenta y el CDT conserva su capital. Los valores
 * vienen del calendario; se corrigen con lo que pagó el banco.
 */
export function RegisterInterestDialog({
  cdt,
  accounts,
  defaultAccountId,
  trigger,
}: {
  cdt: PayableCdt;
  accounts: AccountChoice[];
  defaultAccountId: string | null;
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Registrar intereses de {cdt.name}</DialogTitle>
          <DialogDescription>
            Pago {INTEREST_PAYMENT_LABELS[cdt.interestPayment].toLowerCase()} de intereses. El CDT conserva su capital;
            al liquidarlo solo se registra lo que falte.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <InterestForm
            cdt={cdt}
            accounts={accounts}
            defaultAccountId={defaultAccountId}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function InterestForm({
  cdt,
  accounts,
  defaultAccountId,
  onDone,
}: {
  cdt: PayableCdt;
  accounts: AccountChoice[];
  defaultAccountId: string | null;
  onDone: () => void;
}) {
  const destinations = cdtMoneyAccounts(accounts);
  const next = cdt.nextInterestPayment;
  const lastAllowed = minDate(todayIso(), addDays(cdt.maturityDate, -1));
  const form = useFormAction(cdtInterestPaymentInput, payCdtInterestAction, {
    initial: {
      cdtId: cdt.id,
      destinationAccountId: (destinations.find((a) => a.id === defaultAccountId) ?? destinations[0])?.id ?? "",
      date: next ? minDate(next.date, lastAllowed) : lastAllowed,
      grossInterest: next?.gross,
      withholding: next?.withholding,
    },
    successMessage: (r) => `Intereses registrados: ${formatMoney(r.net)} netos`,
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;
  const [withholdingTouched, setWithholdingTouched] = useState(false);
  const gross = typeof v.grossInterest === "number" ? v.grossInterest : null;
  const tax = typeof v.withholding === "number" ? v.withholding : null;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      {next ? (
        <p className="rounded-lg bg-accent px-3 py-2 text-xs text-accent-foreground">
          Según el calendario, el pago {next.index} es el {formatDate(next.date)}.
        </p>
      ) : null}
      <div className="grid gap-4">
        <Field label="Los intereses llegan a" htmlFor="int-destination" error={form.errors.destinationAccountId}>
          <AccountSelect
            id="int-destination"
            accounts={destinations}
            value={v.destinationAccountId}
            invalid={Boolean(form.errors.destinationAccountId)}
            onChange={(id) => set("destinationAccountId", id)}
          />
        </Field>
        <Field
          label="Fecha del pago"
          htmlFor="int-date"
          error={form.errors.date}
          hint={`Antes del vencimiento (${formatDate(cdt.maturityDate)}); el último período se registra al liquidar.`}
        >
          <Input
            id="int-date"
            type="date"
            min={cdt.startDate}
            max={lastAllowed}
            value={v.date ?? ""}
            onChange={(e) => set("date", e.target.value)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Intereses brutos" htmlFor="int-gross" error={form.errors.grossInterest}>
          <MoneyInput
            id="int-gross"
            value={v.grossInterest as number | undefined}
            onChange={(n) => {
              set("grossInterest", n);
              if (!withholdingTouched && n !== undefined) {
                set("withholding", Math.round((n * cdt.withholdingPct) / 100));
              }
            }}
          />
        </Field>
        <Field
          label={`Retención en la fuente (${formatPct(cdt.withholdingPct, 0)})`}
          htmlFor="int-withholding"
          error={form.errors.withholding}
        >
          <MoneyInput
            id="int-withholding"
            value={v.withholding as number | undefined}
            onChange={(n) => {
              setWithholdingTouched(true);
              set("withholding", n);
            }}
          />
        </Field>
      </div>
      <dl aria-live="polite" className="grid grid-cols-[1fr_auto] gap-x-4 rounded-lg border bg-accent/40 p-3 text-sm">
        <dt className="font-medium">Intereses netos a recibir</dt>
        <dd className="text-right font-semibold">
          {gross !== null && tax !== null ? <Amount value={round2(gross - tax)} signed /> : "—"}
        </dd>
      </dl>
      <Button type="submit" disabled={form.pending || !destinations.length}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Registrar intereses
      </Button>
      {!destinations.length ? (
        <p className="text-xs text-muted-foreground">
          Necesitas una cuenta en pesos activa para recibir los intereses.
        </p>
      ) : null}
    </form>
  );
}
