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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import {
  AccountSelect,
  CategorySelect,
  type AccountChoice,
  type CategoryChoice,
} from "@/components/forms/entity-selects";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate, isIsoDate, todayIso, type IsoDate } from "@/lib/dates";
import {
  createRecurringRuleAction,
  updateRecurringRuleAction,
} from "../actions";
import {
  dueOccurrences,
  FREQUENCY_LABELS,
  upcomingDates,
  type Frequency,
} from "../domain/schedule";
import {
  RECURRING_FREQUENCIES,
  recurringRuleInput,
  updateRecurringRuleInput,
} from "../schemas";

export type RecurringRuleValues = {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  amount: number;
  accountId: string;
  categoryId: string | null;
  frequency: Frequency;
  nextDate: IsoDate;
  endDate: IsoDate | null;
};

/** Crear o editar un ingreso o gasto recurrente. */
export function RecurringRuleDialog({
  trigger,
  accounts,
  categories,
  initial,
  defaultAccountId,
}: {
  trigger: ReactNode;
  /** Cuentas donde puede caer (banco, billetera, efectivo o cajita, activas). */
  accounts: AccountChoice[];
  categories: CategoryChoice[];
  initial?: RecurringRuleValues;
  defaultAccountId?: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {initial ? "Editar recurrente" : "Nuevo recurrente"}
          </DialogTitle>
          <DialogDescription>
            Un ingreso o gasto que se repite (salario, arriendo, suscripciones).
            La app crea el movimiento cada vez que llega la fecha.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          initial ? (
            <EditForm
              accounts={accounts}
              categories={categories}
              initial={initial}
              onDone={() => setOpen(false)}
            />
          ) : (
            <CreateForm
              accounts={accounts}
              categories={categories}
              defaultAccountId={defaultAccountId}
              onDone={() => setOpen(false)}
            />
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type Values = {
  name?: string;
  type?: "INCOME" | "EXPENSE";
  amount?: unknown;
  accountId?: string;
  categoryId?: string | null;
  frequency?: Frequency;
  nextDate?: string;
  endDate?: string | null;
};
type SetValue = (key: string, value: unknown) => void;

function RuleFields({
  values: v,
  set,
  errors,
  accounts,
  categories,
  editing,
}: {
  values: Values;
  set: SetValue;
  errors: Record<string, string>;
  accounts: AccountChoice[];
  categories: CategoryChoice[];
  editing: boolean;
}) {
  const type = v.type ?? "EXPENSE";
  const account = accounts.find((a) => a.id === v.accountId);
  return (
    <>
      <ToggleGroup
        type="single"
        variant="outline"
        className="w-full"
        aria-label="Tipo"
        value={type}
        onValueChange={(t) => {
          if (!t || t === type) return;
          set("type", t);
          set("categoryId", null);
        }}
      >
        <ToggleGroupItem value="EXPENSE" className="flex-1">
          Gasto
        </ToggleGroupItem>
        <ToggleGroupItem value="INCOME" className="flex-1">
          Ingreso
        </ToggleGroupItem>
      </ToggleGroup>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Nombre"
          htmlFor="rec-name"
          error={errors.name}
          hint="Será la nota de cada movimiento."
        >
          <Input
            id="rec-name"
            placeholder={type === "INCOME" ? "Ej. Salario" : "Ej. Arriendo"}
            value={v.name ?? ""}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field label="Monto" htmlFor="rec-amount" error={errors.amount}>
          <MoneyInput
            id="rec-amount"
            currency={account?.currency ?? "COP"}
            value={v.amount as number | undefined}
            onChange={(n) => set("amount", n)}
          />
        </Field>
      </div>

      <Field label="Cuenta" htmlFor="rec-account" error={errors.accountId}>
        <AccountSelect
          id="rec-account"
          accounts={accounts}
          value={v.accountId}
          invalid={Boolean(errors.accountId)}
          onChange={(id) => set("accountId", id)}
        />
      </Field>
      <Field label="Categoría" htmlFor="rec-category" error={errors.categoryId}>
        <CategorySelect
          id="rec-category"
          categories={categories}
          kind={type}
          value={v.categoryId}
          onChange={(id) => set("categoryId", id)}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Se repite"
          htmlFor="rec-frequency"
          error={errors.frequency}
        >
          <Select
            value={v.frequency ?? "MONTHLY"}
            onValueChange={(f) => set("frequency", f)}
          >
            <SelectTrigger id="rec-frequency" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RECURRING_FREQUENCIES.map((f) => (
                <SelectItem key={f} value={f}>
                  {FREQUENCY_LABELS[f]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          label={editing ? "Próxima fecha" : "Primera fecha"}
          htmlFor="rec-next"
          error={errors.nextDate}
          hint={
            v.frequency === "MONTHLY" || !v.frequency
              ? "Ese día de cada mes (31 → fin de mes en meses cortos)."
              : undefined
          }
        >
          <Input
            id="rec-next"
            type="date"
            value={v.nextDate ?? ""}
            onChange={(e) => set("nextDate", e.target.value)}
          />
        </Field>
      </div>
      <Field
        label="Hasta (opcional)"
        htmlFor="rec-end"
        error={errors.endDate}
        hint="Déjalo vacío si no tiene fin."
      >
        <Input
          id="rec-end"
          type="date"
          value={v.endDate ?? ""}
          onChange={(e) => set("endDate", e.target.value || null)}
        />
      </Field>

      <SchedulePreview values={v} editing={editing} />
    </>
  );
}

/** Próximas fechas y, si la primera ya pasó, cuántos movimientos se crearán al guardar. */
function SchedulePreview({
  values: v,
  editing,
}: {
  values: Values;
  editing: boolean;
}) {
  const nextDate = v.nextDate && isIsoDate(v.nextDate) ? v.nextDate : null;
  if (!nextDate) return null;
  const rule = {
    nextDate,
    endDate: v.endDate && isIsoDate(v.endDate) ? v.endDate : null,
    frequency: v.frequency ?? "MONTHLY",
  };
  const pending = dueOccurrences(rule, todayIso());
  const upcoming = upcomingDates({ ...rule, nextDate: pending.nextDate }, 3);
  return (
    <div
      aria-live="polite"
      className="bg-accent/40 grid gap-1 rounded-lg border p-3 text-sm"
    >
      {pending.dates.length ? (
        editing ? (
          <p>
            Al guardar se pondrán al día las fechas pendientes desde el{" "}
            {formatDate(pending.dates[0])} (las que ya tienen movimiento no se
            repiten).
          </p>
        ) : (
          <p>
            Al guardar se crearán <strong>{pending.dates.length}</strong>{" "}
            {pending.dates.length === 1
              ? "movimiento pendiente"
              : "movimientos pendientes"}{" "}
            (desde el {formatDate(pending.dates[0])}).
          </p>
        )
      ) : null}
      <p className="text-muted-foreground">
        {upcoming.length
          ? `Próximas fechas: ${upcoming.map(formatDate).join(", ")}`
          : "No quedan fechas antes de la fecha final."}
      </p>
    </div>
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

const createdMessage = (base: string, created: number) =>
  created
    ? `${base} · ${created} ${created === 1 ? "movimiento creado" : "movimientos creados"}`
    : base;

function CreateForm({
  accounts,
  categories,
  defaultAccountId,
  onDone,
}: {
  accounts: AccountChoice[];
  categories: CategoryChoice[];
  defaultAccountId?: string | null;
  onDone: () => void;
}) {
  const form = useFormAction(recurringRuleInput, createRecurringRuleAction, {
    initial: {
      name: "",
      type: "EXPENSE",
      accountId:
        (accounts.find((a) => a.id === defaultAccountId) ?? accounts[0])?.id ??
        "",
      categoryId: null,
      frequency: "MONTHLY",
      nextDate: todayIso(),
      endDate: null,
    },
    successMessage: (r) => createdMessage("Recurrente creado", r.created),
    onSuccess: onDone,
  });
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <RuleFields
        values={form.values}
        set={form.set as SetValue}
        errors={form.errors}
        accounts={accounts}
        categories={categories}
        editing={false}
      />
      <SubmitButton pending={form.pending} label="Crear recurrente" />
    </form>
  );
}

function EditForm({
  accounts,
  categories,
  initial,
  onDone,
}: {
  accounts: AccountChoice[];
  categories: CategoryChoice[];
  initial: RecurringRuleValues;
  onDone: () => void;
}) {
  const form = useFormAction(
    updateRecurringRuleInput,
    updateRecurringRuleAction,
    {
      initial,
      successMessage: (r) =>
        createdMessage("Recurrente actualizado", r.created),
      onSuccess: onDone,
    },
  );
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <RuleFields
        values={form.values}
        set={form.set as SetValue}
        errors={form.errors}
        accounts={accounts}
        categories={categories}
        editing
      />
      <p className="text-muted-foreground -mt-1 text-xs">
        Los movimientos que ya se crearon no cambian; los cambios aplican desde
        la próxima fecha.
      </p>
      <SubmitButton pending={form.pending} label="Guardar cambios" />
    </form>
  );
}
