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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { AccountSelect, type AccountChoice } from "@/components/forms/entity-selects";
import { InstitutionSelect, type InstitutionChoice } from "@/components/forms/institution-select";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { createCardAction, updateCardAction } from "../actions";
import { CARD_NETWORK_LABELS } from "../domain/labels";
import { createCardInput, updateCardInput, type CreateCardInput, type UpdateCardInput } from "../schemas";
import { CycleFields } from "./cycle-fields";

export type CardFormValues = UpdateCardInput & { kind: "CREDIT" | "DEBIT" };

/** Crear o editar una tarjeta. */
export function CardFormDialog({
  trigger,
  institutions,
  accounts,
  initial,
}: {
  trigger: ReactNode;
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  initial?: CardFormValues;
}) {
  const [open, setOpen] = useState(false);
  const debitAccounts = accounts.filter((a) => a.type === "BANK" || a.type === "WALLET");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar tarjeta" : "Nueva tarjeta"}</DialogTitle>
          <DialogDescription>
            Solo se guardan el nombre, la franquicia, la entidad y, si quieres, los últimos 4 dígitos. Nunca el número
            completo, la fecha de vencimiento ni el código de seguridad.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          initial ? (
            <EditCardForm
              institutions={institutions}
              debitAccounts={debitAccounts}
              initial={initial}
              onDone={() => setOpen(false)}
            />
          ) : (
            <CreateCardForm institutions={institutions} debitAccounts={debitAccounts} onDone={() => setOpen(false)} />
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type CommonValues = { name?: string; network?: string; last4?: string | null; institutionId?: string | null };

function CommonFields({
  values,
  set,
  errors,
  institutions,
}: {
  values: CommonValues;
  set: (key: string, value: unknown) => void;
  errors: Record<string, string>;
  institutions: InstitutionChoice[];
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" htmlFor="cd-name" error={errors.name}>
          <Input
            id="cd-name"
            placeholder="Ej. Visa Bancolombia"
            value={values.name ?? ""}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field label="Entidad" htmlFor="cd-institution">
          <InstitutionSelect
            id="cd-institution"
            institutions={institutions}
            value={values.institutionId}
            onChange={(id) => set("institutionId", id)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Franquicia" htmlFor="cd-network">
          <Select value={values.network ?? "OTHER"} onValueChange={(v) => set("network", v)}>
            <SelectTrigger id="cd-network" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(CARD_NETWORK_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          label="Últimos 4 dígitos (opcional)"
          htmlFor="cd-last4"
          error={errors.last4}
          hint="Para reconocerla (y escribir @4321 en Telegram)."
        >
          <Input
            id="cd-last4"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="4321"
            value={values.last4 ?? ""}
            onChange={(e) => set("last4", e.target.value.replace(/\D/g, ""))}
          />
        </Field>
      </div>
    </>
  );
}

function CreateCardForm({
  institutions,
  debitAccounts,
  onDone,
}: {
  institutions: InstitutionChoice[];
  debitAccounts: AccountChoice[];
  onDone: () => void;
}) {
  const form = useFormAction<typeof createCardInput, unknown>(createCardInput, createCardAction, {
    initial: {
      kind: "CREDIT",
      name: "",
      network: "VISA",
      currentDebt: 0,
      startDate: todayIso(),
      dueMode: "DAYS_AFTER",
      accountId: debitAccounts[0]?.id,
    } as Partial<CreateCardInput>,
    successMessage: "Tarjeta creada",
    onSuccess: onDone,
  });
  const v = form.values as Record<string, unknown>;
  const set = form.set as (key: string, value: unknown) => void;
  const credit = v.kind !== "DEBIT";

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <ToggleGroup
        type="single"
        variant="outline"
        className="w-full"
        value={credit ? "CREDIT" : "DEBIT"}
        onValueChange={(kind) => kind && set("kind", kind)}
        aria-label="Tipo de tarjeta"
      >
        <ToggleGroupItem value="CREDIT" className="flex-1">
          Crédito
        </ToggleGroupItem>
        <ToggleGroupItem value="DEBIT" className="flex-1">
          Débito
        </ToggleGroupItem>
      </ToggleGroup>

      <CommonFields values={v as CommonValues} set={set} errors={form.errors} institutions={institutions} />

      {credit ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cupo (opcional)" htmlFor="cd-limit" error={form.errors.creditLimit}>
              <MoneyInput
                id="cd-limit"
                value={v.creditLimit as number | undefined}
                onChange={(n) => set("creditLimit", n ?? null)}
              />
            </Field>
            <Field
              label="Deuda actual"
              htmlFor="cd-debt"
              error={form.errors.currentDebt}
              hint="Lo que debes hoy en la tarjeta (0 si está en cero)."
            >
              <MoneyInput
                id="cd-debt"
                value={v.currentDebt as number | undefined}
                onChange={(n) => set("currentDebt", n ?? 0)}
              />
            </Field>
          </div>
          <Field
            label="Registrar desde"
            htmlFor="cd-start"
            error={form.errors.startDate}
            hint="La deuda actual es la de este día; las compras posteriores se registran como movimientos."
          >
            <Input
              id="cd-start"
              type="date"
              value={(v.startDate as string) ?? ""}
              onChange={(e) => set("startDate", e.target.value)}
            />
          </Field>
          <CycleFields values={v} set={set} errors={form.errors} />
        </>
      ) : (
        <Field
          label="Cuenta que debita"
          htmlFor="cd-account"
          error={form.errors.accountId}
          hint="Lo que pagues con la tarjeta sale de esta cuenta."
        >
          <AccountSelect
            id="cd-account"
            accounts={debitAccounts}
            value={v.accountId as string | undefined}
            onChange={(id) => set("accountId", id)}
          />
        </Field>
      )}

      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Crear tarjeta
      </Button>
    </form>
  );
}

function EditCardForm({
  institutions,
  debitAccounts,
  initial,
  onDone,
}: {
  institutions: InstitutionChoice[];
  debitAccounts: AccountChoice[];
  initial: CardFormValues;
  onDone: () => void;
}) {
  const { kind, ...values } = initial;
  const form = useFormAction<typeof updateCardInput, unknown>(updateCardInput, updateCardAction, {
    initial: values,
    successMessage: "Tarjeta actualizada",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <CommonFields values={v as CommonValues} set={set} errors={form.errors} institutions={institutions} />
      {kind === "CREDIT" ? (
        <>
          <Field label="Cupo (opcional)" htmlFor="cd-limit" error={form.errors.creditLimit}>
            <MoneyInput
              id="cd-limit"
              value={v.creditLimit as number | null | undefined}
              onChange={(n) => set("creditLimit", n ?? null)}
            />
          </Field>
          <p className="text-xs text-muted-foreground">
            Para cambiar las fechas de corte usa “Fechas de corte”: así se conserva el historial.
          </p>
        </>
      ) : (
        <Field label="Cuenta que debita" htmlFor="cd-account" error={form.errors.accountId}>
          <AccountSelect
            id="cd-account"
            accounts={debitAccounts}
            value={v.accountId ?? undefined}
            onChange={(id) => set("accountId", id)}
          />
        </Field>
      )}
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar cambios
      </Button>
    </form>
  );
}
