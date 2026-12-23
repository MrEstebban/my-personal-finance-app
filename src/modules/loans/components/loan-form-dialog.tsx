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
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Amount } from "@/components/amount";
import { DecimalInput } from "@/components/forms/decimal-input";
import { AccountSelect, type AccountChoice } from "@/components/forms/entity-selects";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate, todayIso } from "@/lib/dates";
import { createLoanAction, updateLoanAction } from "../actions";
import { firstInterestDate, monthlyInterest } from "../domain/interest";
import { loanInstallmentSchedule } from "../domain/installments";
import {
  LOAN_INTEREST_BASE_LABELS,
  LOAN_INTEREST_BASES,
  LOAN_REPAYMENT_LABELS,
  LOAN_REPAYMENTS,
  validateLoanTerms,
} from "../domain/loan";
import type { LoanSummary } from "../queries";
import { createLoanInput, termsFrom, updateLoanInput } from "../schemas";

/** Cuentas de donde sale o a donde llega el dinero de un préstamo (como el servicio). */
const MONEY_TYPES = new Set(["BANK", "WALLET", "CASH", "POCKET"]);

export function moneyAccounts(accounts: AccountChoice[]) {
  return accounts.filter((a) => MONEY_TYPES.has(a.type) && a.currency === "COP");
}

/** Nuevo préstamo (presté / me prestaron) o editar sus condiciones (con `loan`). */
export function LoanFormDialog({
  trigger,
  accounts,
  loan,
}: {
  trigger: ReactNode;
  accounts: AccountChoice[];
  loan?: LoanSummary;
}) {
  const [open, setOpen] = useState(false);
  const done = () => setOpen(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{loan ? `Editar · ${loan.name}` : "Nuevo préstamo"}</DialogTitle>
          <DialogDescription>
            {loan
              ? "Si cambias la tasa o la forma de pago, los intereses ya registrados se recalculan desde el inicio."
              : "Prestar o recibir dinero prestado es una transferencia: no cuenta como gasto ni como ingreso. Los intereses se registran solos cada mes."}
          </DialogDescription>
        </DialogHeader>
        {open ? (
          loan ? (
            <EditLoanForm loan={loan} onDone={done} />
          ) : (
            <CreateLoanForm accounts={moneyAccounts(accounts)} onDone={done} />
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CreateLoanForm({ accounts, onDone }: { accounts: AccountChoice[]; onDone: () => void }) {
  const [existing, setExisting] = useState(false);
  const form = useFormAction(createLoanInput, createLoanAction, {
    initial: {
      direction: "RECEIVABLE",
      date: todayIso(),
      accountId: accounts[0]?.id,
      monthlyRatePct: 0,
      interestBase: "OUTSTANDING",
      repayment: "FLEXIBLE",
    },
    successMessage: "Préstamo registrado",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;
  const receivable = v.direction === "RECEIVABLE";
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <RadioGroup
        value={v.direction}
        onValueChange={(d) => set("direction", d)}
        aria-label="Tipo de préstamo"
        className="grid grid-cols-2 gap-2"
      >
        {(
          [
            ["RECEIVABLE", "Presté", "Me deben"],
            ["PAYABLE", "Me prestaron", "Debo"],
          ] as const
        ).map(([value, title, hint]) => (
          <Label
            key={value}
            htmlFor={`loan-dir-${value}`}
            className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent/50"
          >
            <RadioGroupItem id={`loan-dir-${value}`} value={value} />
            <span className="grid gap-0.5">
              <span className="font-medium">{title}</span>
              <span className="text-xs text-muted-foreground">{hint}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={receivable ? "¿A quién?" : "¿Quién te prestó?"}
          htmlFor="loan-person"
          error={form.errors.counterparty}
        >
          <Input
            id="loan-person"
            autoFocus
            placeholder="Juan, Mamá…"
            value={v.counterparty ?? ""}
            onChange={(e) => set("counterparty", e.target.value)}
          />
        </Field>
        <Field label="Monto" htmlFor="loan-amount" error={form.errors.amount}>
          <MoneyInput id="loan-amount" value={v.amount as number | undefined} onChange={(n) => set("amount", n)} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fecha del préstamo" htmlFor="loan-date" error={form.errors.date}>
          <Input id="loan-date" type="date" value={v.date ?? ""} onChange={(e) => set("date", e.target.value)} />
        </Field>
        {existing ? null : (
          <Field
            label={receivable ? "Sale de la cuenta" : "Llega a la cuenta"}
            htmlFor="loan-account"
            error={form.errors.accountId}
          >
            <AccountSelect
              id="loan-account"
              accounts={accounts}
              value={v.accountId}
              onChange={(id) => set("accountId", id)}
            />
          </Field>
        )}
      </div>
      <div className="flex items-start gap-3">
        <Switch
          id="loan-existing"
          checked={existing}
          onCheckedChange={(checked) => {
            setExisting(checked);
            set("accountId", checked ? null : accounts[0]?.id);
          }}
          className="mt-0.5"
        />
        <div className="grid gap-0.5">
          <Label htmlFor="loan-existing">Ya existía (no mover dinero)</Label>
          <p className="text-xs text-muted-foreground">
            El monto entra como saldo inicial: lo que {receivable ? "te debían" : "debías"} en esa fecha, sin intereses.
          </p>
        </div>
      </div>

      <TermsFields values={v} set={set} errors={form.errors} />
      <TermsPreview values={v} startDate={v.date} amount={v.amount as number | undefined} />

      <Field label="Notas (opcional)" htmlFor="loan-notes">
        <Textarea id="loan-notes" rows={2} value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Registrar préstamo
      </Button>
    </form>
  );
}

function EditLoanForm({ loan, onDone }: { loan: LoanSummary; onDone: () => void }) {
  const t = loan.terms;
  const form = useFormAction(updateLoanInput, updateLoanAction, {
    initial: {
      id: loan.id,
      counterparty: loan.counterparty,
      name: loan.name,
      notes: loan.notes,
      monthlyRatePct: t.monthlyRatePct,
      interestBase: t.interestBase,
      interestDay: t.interestDay,
      repayment: t.repayment,
      installments: t.installments,
      firstDueDate: t.firstDueDate,
      expectedPayoffDate: t.expectedPayoffDate,
    },
    successMessage: "Préstamo actualizado",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Persona" htmlFor="loan-person" error={form.errors.counterparty}>
          <Input id="loan-person" value={v.counterparty ?? ""} onChange={(e) => set("counterparty", e.target.value)} />
        </Field>
        <Field label="Nombre" htmlFor="loan-name" error={form.errors.name}>
          <Input id="loan-name" value={v.name ?? ""} onChange={(e) => set("name", e.target.value)} />
        </Field>
      </div>
      <TermsFields values={v} set={set} errors={form.errors} />
      <TermsPreview values={v} startDate={t.startDate} amount={loan.disbursed} />
      <Field label="Notas (opcional)" htmlFor="loan-notes">
        <Textarea id="loan-notes" rows={2} value={v.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar
      </Button>
    </form>
  );
}

type TermsValues = {
  monthlyRatePct?: unknown;
  interestBase?: (typeof LOAN_INTEREST_BASES)[number];
  interestDay?: unknown;
  repayment?: (typeof LOAN_REPAYMENTS)[number];
  installments?: unknown;
  firstDueDate?: string | null;
  expectedPayoffDate?: string | null;
};

const numberOrNull = (value: string) => (value === "" ? null : Number(value));

function TermsFields({
  values: v,
  set,
  errors,
}: {
  values: TermsValues;
  set: (key: string, value: unknown) => void;
  errors: Record<string, string>;
}) {
  const installments = v.repayment === "INSTALLMENTS";
  const withInterest = Number(v.monthlyRatePct) > 0;
  return (
    <fieldset className="grid gap-4 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Condiciones</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tasa mensual" htmlFor="loan-rate" error={errors.monthlyRatePct} hint="0 si es sin interés">
          <DecimalInput
            id="loan-rate"
            suffix="% mensual"
            value={v.monthlyRatePct as number | undefined}
            onChange={(n) => set("monthlyRatePct", n ?? 0)}
          />
        </Field>
        {withInterest ? (
          <Field label="Interés" htmlFor="loan-base">
            <Select value={v.interestBase ?? "OUTSTANDING"} onValueChange={(b) => set("interestBase", b)}>
              <SelectTrigger id="loan-base" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOAN_INTEREST_BASES.map((b) => (
                  <SelectItem key={b} value={b}>
                    {LOAN_INTEREST_BASE_LABELS[b]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Forma de pago" htmlFor="loan-repayment">
          <Select value={v.repayment ?? "FLEXIBLE"} onValueChange={(r) => set("repayment", r)}>
            <SelectTrigger id="loan-repayment" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LOAN_REPAYMENTS.map((r) => (
                <SelectItem key={r} value={r}>
                  {LOAN_REPAYMENT_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          label="Día de pago (opcional)"
          htmlFor="loan-day"
          error={errors.interestDay}
          hint={installments ? "Por defecto, el de la primera cuota" : "Por defecto, el día del préstamo"}
        >
          <Input
            id="loan-day"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            value={(v.interestDay as number | null | undefined) ?? ""}
            onChange={(e) => set("interestDay", numberOrNull(e.target.value))}
          />
        </Field>
      </div>
      {installments ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Número de cuotas" htmlFor="loan-installments" error={errors.installments}>
            <Input
              id="loan-installments"
              type="number"
              inputMode="numeric"
              min={1}
              value={(v.installments as number | null | undefined) ?? ""}
              onChange={(e) => set("installments", numberOrNull(e.target.value))}
            />
          </Field>
          <Field label="Primera cuota" htmlFor="loan-first-due" error={errors.firstDueDate}>
            <Input
              id="loan-first-due"
              type="date"
              value={v.firstDueDate ?? ""}
              onChange={(e) => set("firstDueDate", e.target.value || null)}
            />
          </Field>
        </div>
      ) : (
        <Field
          label="Fecha esperada de pago (opcional)"
          htmlFor="loan-expected"
          error={errors.expectedPayoffDate}
          hint="Para avisarte si se pasa."
        >
          <Input
            id="loan-expected"
            type="date"
            value={v.expectedPayoffDate ?? ""}
            onChange={(e) => set("expectedPayoffDate", e.target.value || null)}
          />
        </Field>
      )}
    </fieldset>
  );
}

/** El interés del primer mes (y cuándo) o la cuota, con lo escrito hasta ahora. */
function TermsPreview({
  values: v,
  startDate,
  amount,
}: {
  values: TermsValues;
  startDate: string | undefined;
  amount: number | undefined;
}) {
  if (!amount || amount <= 0 || !startDate) return null;
  const terms = termsFrom(
    {
      monthlyRatePct: Number(v.monthlyRatePct) || 0,
      interestBase: v.interestBase ?? "OUTSTANDING",
      interestDay: typeof v.interestDay === "number" ? v.interestDay : null,
      repayment: v.repayment ?? "FLEXIBLE",
      installments: typeof v.installments === "number" ? v.installments : null,
      firstDueDate: v.firstDueDate ?? null,
      expectedPayoffDate: v.expectedPayoffDate ?? null,
    },
    startDate,
  );
  if (validateLoanTerms(terms)) return null;
  let content: ReactNode;
  if (terms.repayment === "INSTALLMENTS") {
    const rows = loanInstallmentSchedule(terms, amount);
    if (!rows.length) return null;
    const first = rows[0];
    const last = rows[rows.length - 1];
    const interest = rows.reduce((sum, r) => sum + r.interest, 0);
    content = (
      <>
        <p>
          {rows.length} {rows.length === 1 ? "cuota" : "cuotas"} de{" "}
          <Amount value={first.payment} className="font-medium" />
          {/* En pesos: un ajuste de centavos en la última cuota no se ve. */}
          {Math.round(last.payment) !== Math.round(first.payment) ? (
            <>
              {" "}
              (la última, <Amount value={last.payment} />)
            </>
          ) : null}
          , desde el {formatDate(terms.firstDueDate!)}.
        </p>
        {interest > 0 ? (
          <p className="text-muted-foreground">
            Intereses en total: <Amount value={interest} />
          </p>
        ) : null}
      </>
    );
  } else if (terms.monthlyRatePct > 0) {
    content = (
      <p>
        Interés del primer mes:{" "}
        <Amount value={monthlyInterest(terms, { principal: amount, disbursed: amount })} className="font-medium" />, el{" "}
        {formatDate(firstInterestDate(terms))}; luego cada mes el día {terms.interestDay}.
      </p>
    );
  } else {
    content = <p className="text-muted-foreground">Sin interés.</p>;
  }
  return (
    <div className="grid gap-1 rounded-lg bg-muted/50 p-3 text-sm" aria-live="polite">
      {content}
    </div>
  );
}
