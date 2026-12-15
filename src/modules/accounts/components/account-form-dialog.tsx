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
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { InstitutionSelect, type InstitutionChoice } from "@/components/forms/institution-select";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { createAccountAction, updateAccountAction } from "../actions";
import { accountInput } from "../schemas";

export type AccountFormValues = {
  id?: string;
  type: "BANK" | "WALLET" | "CASH";
  name: string;
  institutionId: string | null;
  currency: "COP" | "USD";
  openingBalance: number;
  openingDate: string;
  notes: string | null;
};

const TYPE_OPTIONS = [
  { value: "BANK", label: "Cuenta bancaria (ahorros / corriente)" },
  { value: "WALLET", label: "Billetera digital (Nequi, Daviplata…)" },
  { value: "CASH", label: "Efectivo" },
] as const;

export function AccountFormDialog({
  trigger,
  institutions,
  initial,
}: {
  trigger: ReactNode;
  institutions: InstitutionChoice[];
  initial?: AccountFormValues;
}) {
  const [open, setOpen] = useState(false);
  const editing = Boolean(initial?.id);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar cuenta" : "Nueva cuenta"}</DialogTitle>
          <DialogDescription>
            El saldo inicial es lo que tenía la cuenta el día que empiezas a registrarla en la app.
          </DialogDescription>
        </DialogHeader>
        {open ? <AccountForm institutions={institutions} initial={initial} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function AccountForm({
  institutions,
  initial,
  onDone,
}: {
  institutions: InstitutionChoice[];
  initial?: AccountFormValues;
  onDone: () => void;
}) {
  const editing = Boolean(initial?.id);
  const form = useFormAction<typeof accountInput, unknown>(
    accountInput,
    (values) => (initial?.id ? updateAccountAction({ ...values, id: initial.id }) : createAccountAction(values)),
    {
      initial: initial ?? { type: "BANK", name: "", currency: "COP", openingBalance: 0, openingDate: todayIso() },
      successMessage: editing ? "Cuenta actualizada" : "Cuenta creada",
      onSuccess: onDone,
    },
  );
  const v = form.values;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field label="Tipo" htmlFor="acc-type">
        <Select
          value={v.type}
          onValueChange={(t) => form.set("type", t as AccountFormValues["type"])}
          disabled={editing}
        >
          <SelectTrigger id="acc-type" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPE_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="acc-name" error={form.errors.name}>
          <Input
            id="acc-name"
            placeholder="Ej. Ahorros Bancolombia"
            value={v.name ?? ""}
            onChange={(e) => form.set("name", e.target.value)}
          />
        </Field>
        <Field label="Entidad" htmlFor="acc-institution">
          <InstitutionSelect
            id="acc-institution"
            institutions={institutions}
            value={v.institutionId}
            onChange={(id) => form.set("institutionId", id)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Moneda" htmlFor="acc-currency">
          <Select value={v.currency} onValueChange={(c) => form.set("currency", c as "COP" | "USD")} disabled={editing}>
            <SelectTrigger id="acc-currency" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="COP">COP</SelectItem>
              <SelectItem value="USD">USD</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field label="Saldo inicial" htmlFor="acc-opening" error={form.errors.openingBalance} className="sm:col-span-2">
          <MoneyInput
            id="acc-opening"
            currency={v.currency ?? "COP"}
            allowNegative
            value={v.openingBalance as number | undefined}
            onChange={(n) => form.set("openingBalance", n ?? 0)}
          />
        </Field>
      </div>
      <Field label="Fecha del saldo inicial" htmlFor="acc-opening-date" error={form.errors.openingDate}>
        <Input
          id="acc-opening-date"
          type="date"
          value={v.openingDate ?? ""}
          onChange={(e) => form.set("openingDate", e.target.value)}
        />
      </Field>
      <Field label="Notas (opcional)" htmlFor="acc-notes">
        <Textarea
          id="acc-notes"
          rows={2}
          placeholder="Número de cuenta parcial, para qué la usas…"
          value={v.notes ?? ""}
          onChange={(e) => form.set("notes", e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        {editing ? "Guardar cambios" : "Crear cuenta"}
      </Button>
    </form>
  );
}
