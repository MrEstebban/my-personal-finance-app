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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Field } from "@/components/forms/field";
import {
  InstitutionSelect,
  type InstitutionChoice,
} from "@/components/forms/institution-select";
import { useFormAction } from "@/hooks/use-form-action";
import type { CurrencyCode } from "@/lib/money";
import {
  createBrokerageAccountAction,
  updateBrokerageAccountAction,
} from "../actions";
import { brokerageAccountInput, updateBrokerageAccountInput } from "../schemas";

export type BrokerageAccountValues = {
  id: string;
  name: string;
  institutionId: string | null;
  currency: CurrencyCode;
  notes: string | null;
};

/** Crear o editar una cuenta de inversión (broker). Su saldo es el efectivo disponible allí. */
export function BrokerageAccountDialog({
  trigger,
  institutions,
  initial,
}: {
  trigger: ReactNode;
  institutions: InstitutionChoice[];
  initial?: BrokerageAccountValues;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {initial
              ? "Editar cuenta de inversión"
              : "Nueva cuenta de inversión"}
          </DialogTitle>
          <DialogDescription>
            Tu cuenta en el broker o la app de inversión (Trii, Tyba,
            Interactive Brokers…). Su saldo es el efectivo disponible allí; las
            acciones y ETFs se registran como operaciones.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <BrokerageAccountForm
            institutions={institutions}
            initial={initial}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type Values = {
  name?: string;
  institutionId?: string | null;
  currency?: CurrencyCode;
  notes?: string | null;
};
type SetValue = (key: string, value: unknown) => void;

function AccountFields({
  values: v,
  set,
  errors,
  institutions,
  lockedCurrency,
}: {
  values: Values;
  set: SetValue;
  errors: Record<string, string>;
  institutions: InstitutionChoice[];
  /** Al editar, la moneda no cambia (las operaciones dependen de ella). */
  lockedCurrency?: CurrencyCode;
}) {
  const currency = lockedCurrency ?? v.currency ?? "USD";
  return (
    <>
      <Field label="Nombre" htmlFor="brk-name" error={errors.name}>
        <Input
          id="brk-name"
          placeholder="Ej. Trii USD"
          value={v.name ?? ""}
          onChange={(e) => set("name", e.target.value)}
        />
      </Field>
      <Field label="Entidad (opcional)" htmlFor="brk-institution">
        <InstitutionSelect
          id="brk-institution"
          institutions={institutions}
          value={v.institutionId}
          onChange={(id) => set("institutionId", id)}
        />
      </Field>
      <div className="grid gap-2">
        <p className="text-sm font-medium">Moneda de la cuenta</p>
        <ToggleGroup
          type="single"
          variant="outline"
          className="w-full"
          aria-label="Moneda de la cuenta"
          value={currency}
          disabled={Boolean(lockedCurrency)}
          onValueChange={(c) => c && set("currency", c)}
        >
          <ToggleGroupItem value="USD" className="flex-1">
            Dólares (USD)
          </ToggleGroupItem>
          <ToggleGroupItem value="COP" className="flex-1">
            Pesos (COP)
          </ToggleGroupItem>
        </ToggleGroup>
        <p className="text-muted-foreground text-xs">
          {lockedCurrency
            ? "La moneda no se puede cambiar."
            : "Solo podrás comprar instrumentos en esta moneda. Para ETFs de EE. UU. usa USD."}
        </p>
      </div>
      <Field label="Notas (opcional)" htmlFor="brk-notes">
        <Textarea
          id="brk-notes"
          rows={2}
          value={v.notes ?? ""}
          onChange={(e) => set("notes", e.target.value)}
        />
      </Field>
    </>
  );
}

function SubmitButton({ pending, label }: { pending: boolean; label: string }) {
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : null}
      {label}
    </Button>
  );
}

function BrokerageAccountForm({
  institutions,
  initial,
  onDone,
}: {
  institutions: InstitutionChoice[];
  initial?: BrokerageAccountValues;
  onDone: () => void;
}) {
  return initial ? (
    <EditForm institutions={institutions} initial={initial} onDone={onDone} />
  ) : (
    <CreateForm institutions={institutions} onDone={onDone} />
  );
}

function CreateForm({
  institutions,
  onDone,
}: {
  institutions: InstitutionChoice[];
  onDone: () => void;
}) {
  const form = useFormAction(
    brokerageAccountInput,
    createBrokerageAccountAction,
    {
      initial: { name: "", currency: "USD", institutionId: null },
      successMessage: "Cuenta de inversión creada",
      onSuccess: onDone,
    },
  );
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <AccountFields
        values={form.values}
        set={form.set as SetValue}
        errors={form.errors}
        institutions={institutions}
      />
      <p className="text-muted-foreground text-xs">
        Para poner dinero, usa luego “Agregar dinero” desde una cuenta en pesos:
        si la cuenta es en USD, te pedirá cuántos dólares llegaron.
      </p>
      <SubmitButton pending={form.pending} label="Crear cuenta" />
    </form>
  );
}

function EditForm({
  institutions,
  initial,
  onDone,
}: {
  institutions: InstitutionChoice[];
  initial: BrokerageAccountValues;
  onDone: () => void;
}) {
  const { currency, ...rest } = initial;
  const form = useFormAction(
    updateBrokerageAccountInput,
    updateBrokerageAccountAction,
    {
      initial: rest,
      successMessage: "Cuenta de inversión actualizada",
      onSuccess: onDone,
    },
  );
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <AccountFields
        values={form.values}
        set={form.set as SetValue}
        errors={form.errors}
        institutions={institutions}
        lockedCurrency={currency}
      />
      <SubmitButton pending={form.pending} label="Guardar cambios" />
    </form>
  );
}
