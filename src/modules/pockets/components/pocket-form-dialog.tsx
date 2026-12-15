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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { AccountSelect, type AccountChoice } from "@/components/forms/entity-selects";
import { InstitutionSelect, type InstitutionChoice } from "@/components/forms/institution-select";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { createPocketAction, updatePocketAction } from "../actions";
import { createPocketInput, updatePocketInput, type UpdatePocketInput } from "../schemas";
import { RateInput } from "./rate-input";

export type PocketFormValues = Omit<UpdatePocketInput, "openingBalance" | "goalAmount" | "goalDate"> & {
  openingBalance: number;
  goalAmount: number | null;
  goalDate: string | null;
};

/** Crear o editar una cajita. */
export function PocketFormDialog({
  trigger,
  institutions,
  accounts,
  initial,
}: {
  trigger: ReactNode;
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  initial?: PocketFormValues;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar cajita" : "Nueva cajita"}</DialogTitle>
          <DialogDescription>
            Una cajita es un bolsillo de ahorro con rentabilidad diaria (como las de Nu). La tasa E.A. puede cambiar
            cada mes: guárdala aquí para estimar cuánto llevas ganado.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          initial ? (
            <EditPocketForm
              institutions={institutions}
              accounts={accounts}
              initial={initial}
              onDone={() => setOpen(false)}
            />
          ) : (
            <CreatePocketForm institutions={institutions} accounts={accounts} onDone={() => setOpen(false)} />
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type CommonValues = {
  name?: string;
  institutionId?: string | null;
  parentAccountId?: string | null;
  goalAmount?: number | null;
  goalDate?: string | null;
  notes?: string | null;
};

const NONE = "__none__";

/** Campos compartidos entre crear y editar. */
function CommonFields({
  values,
  set,
  errors,
  institutions,
  accounts,
  selfId,
}: {
  values: CommonValues;
  set: (key: keyof CommonValues, value: unknown) => void;
  errors: Record<string, string>;
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  selfId?: string;
}) {
  const parents = accounts.filter((a) => (a.type === "BANK" || a.type === "WALLET") && a.id !== selfId);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="pk-name" error={errors.name}>
          <Input
            id="pk-name"
            placeholder="Ej. Viaje a Cartagena"
            value={values.name ?? ""}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field label="Entidad" htmlFor="pk-institution">
          <InstitutionSelect
            id="pk-institution"
            institutions={institutions}
            value={values.institutionId}
            onChange={(id) => set("institutionId", id)}
          />
        </Field>
      </div>
      <Field
        label="Vive dentro de (opcional)"
        htmlFor="pk-parent"
        hint="La cuenta o billetera donde está la cajita, ej. tu cuenta Nu."
      >
        <Select
          value={values.parentAccountId ?? NONE}
          onValueChange={(v) => set("parentAccountId", v === NONE ? null : v)}
        >
          <SelectTrigger id="pk-parent" className="w-full">
            <SelectValue placeholder="Ninguna" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Ninguna</SelectItem>
            {parents.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
                {a.institutionName ? <span className="text-muted-foreground"> · {a.institutionName}</span> : null}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Meta (opcional)" htmlFor="pk-goal" error={errors.goalAmount}>
          <MoneyInput id="pk-goal" value={values.goalAmount} onChange={(n) => set("goalAmount", n ?? null)} />
        </Field>
        <Field label="Fecha meta (opcional)" htmlFor="pk-goal-date" error={errors.goalDate}>
          <Input
            id="pk-goal-date"
            type="date"
            value={values.goalDate ?? ""}
            onChange={(e) => set("goalDate", e.target.value || null)}
          />
        </Field>
      </div>
      <Field label="Notas (opcional)" htmlFor="pk-notes">
        <Textarea id="pk-notes" rows={2} value={values.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
      </Field>
    </>
  );
}

function CreatePocketForm({
  institutions,
  accounts,
  onDone,
}: {
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  onDone: () => void;
}) {
  const today = todayIso();
  const fundingChoices = accounts.filter((a) => a.currency === "COP");
  const form = useFormAction<typeof createPocketInput, unknown>(createPocketInput, createPocketAction, {
    initial: {
      name: "",
      openingDate: today,
      rateFrom: today,
      openingMode: "balance",
      openingBalance: 0,
      fundingAccountId: fundingChoices[0]?.id ?? null,
    },
    successMessage: "Cajita creada",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <CommonFields
        values={v as CommonValues}
        set={set}
        errors={form.errors}
        institutions={institutions}
        accounts={accounts}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tasa E.A. actual" htmlFor="pk-rate" error={form.errors.rateEa}>
          <RateInput id="pk-rate" value={v.rateEa as number | undefined} onChange={(n) => set("rateEa", n)} />
        </Field>
        <Field label="Vigente desde" htmlFor="pk-rate-from" error={form.errors.rateFrom}>
          <Input
            id="pk-rate-from"
            type="date"
            value={v.rateFrom ?? ""}
            onChange={(e) => set("rateFrom", e.target.value)}
          />
        </Field>
      </div>

      <div className="grid gap-3 rounded-lg border p-3">
        <p className="text-sm font-medium">¿Cómo empieza?</p>
        <ToggleGroup
          type="single"
          variant="outline"
          className="w-full"
          value={v.openingMode ?? "balance"}
          onValueChange={(mode) => mode && set("openingMode", mode)}
        >
          <ToggleGroupItem value="balance" className="flex-1">
            Ya tenía dinero
          </ToggleGroupItem>
          <ToggleGroupItem value="transfer" className="flex-1">
            Mover desde una cuenta
          </ToggleGroupItem>
        </ToggleGroup>
        {v.openingMode === "transfer" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Desde" htmlFor="pk-funding" error={form.errors.fundingAccountId}>
              <AccountSelect
                id="pk-funding"
                accounts={fundingChoices}
                value={v.fundingAccountId}
                onChange={(id) => set("fundingAccountId", id)}
              />
            </Field>
            <Field label="Monto" htmlFor="pk-funding-amount" error={form.errors.fundingAmount}>
              <MoneyInput
                id="pk-funding-amount"
                value={v.fundingAmount as number | undefined}
                onChange={(n) => set("fundingAmount", n ?? null)}
              />
            </Field>
          </div>
        ) : (
          <Field label="Saldo actual" htmlFor="pk-opening" error={form.errors.openingBalance}>
            <MoneyInput
              id="pk-opening"
              value={v.openingBalance as number | undefined}
              onChange={(n) => set("openingBalance", n ?? 0)}
            />
          </Field>
        )}
        <Field
          label="Fecha de apertura"
          htmlFor="pk-opening-date"
          error={form.errors.openingDate}
          hint="Si la cajita es antigua, pon la fecha real: la tasa se aplica desde ahí."
        >
          <Input
            id="pk-opening-date"
            type="date"
            value={v.openingDate ?? ""}
            onChange={(e) => {
              // Mientras la tasa no se haya cambiado a mano, su vigencia sigue a la apertura;
              // si no, los días entre la apertura y la tasa no generarían intereses estimados.
              if (v.rateFrom === v.openingDate) set("rateFrom", e.target.value);
              set("openingDate", e.target.value);
            }}
          />
        </Field>
      </div>

      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Crear cajita
      </Button>
    </form>
  );
}

function EditPocketForm({
  institutions,
  accounts,
  initial,
  onDone,
}: {
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  initial: PocketFormValues;
  onDone: () => void;
}) {
  const form = useFormAction<typeof updatePocketInput, unknown>(updatePocketInput, updatePocketAction, {
    initial,
    successMessage: "Cajita actualizada",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <CommonFields
        values={v as CommonValues}
        set={set}
        errors={form.errors}
        institutions={institutions}
        accounts={accounts}
        selfId={initial.id}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Saldo inicial" htmlFor="pk-opening" error={form.errors.openingBalance}>
          <MoneyInput
            id="pk-opening"
            value={v.openingBalance as number | undefined}
            onChange={(n) => set("openingBalance", n ?? 0)}
          />
        </Field>
        <Field label="Fecha de apertura" htmlFor="pk-opening-date" error={form.errors.openingDate}>
          <Input
            id="pk-opening-date"
            type="date"
            value={v.openingDate ?? ""}
            onChange={(e) => set("openingDate", e.target.value)}
          />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        Para cambiar la tasa usa “Cambiar tasa”: así se conserva el historial.
      </p>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar cambios
      </Button>
    </form>
  );
}
