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
import { Amount } from "@/components/amount";
import { DecimalInput } from "@/components/forms/decimal-input";
import { Field } from "@/components/forms/field";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate } from "@/lib/dates";
import { monthlyRateFromEa } from "@/lib/finance";
import { formatMoney, formatPct } from "@/lib/money";
import { createInstallmentPlanAction, updateInstallmentPlanAction } from "../actions";
import {
  INSTALLMENT_METHOD_LABELS,
  INSTALLMENT_METHODS,
  MAX_INSTALLMENTS,
  MIN_INSTALLMENTS,
  amortizationSchedule,
  type InstallmentMethod,
} from "../domain/installments";
import type { DeferrablePurchase, InstallmentPlanView } from "../queries";
import { installmentPlanInput, updateInstallmentPlanInput } from "../schemas";

type EditablePlan = Pick<InstallmentPlanView, "id" | "description" | "amount" | "installments" | "rateEa" | "method">;

/** Diferir una compra con la tarjeta a cuotas (con `purchases`) o cambiar las condiciones de una diferida (con `plan`). */
export function InstallmentPlanDialog({
  trigger,
  card,
  purchases = [],
  plan,
}: {
  trigger: ReactNode;
  card: { id: string; name: string };
  purchases?: DeferrablePurchase[];
  plan?: EditablePlan;
}) {
  const [open, setOpen] = useState(false);
  const done = () => setOpen(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {plan ? "Cambiar cuotas" : "Diferir una compra"} · {card.name}
          </DialogTitle>
          <DialogDescription>
            La compra sigue completa en la deuda; cada extracto factura solo la cuota del mes (capital + intereses). Los
            intereses se registran solos al cerrar cada extracto.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          plan ? (
            <EditPlanForm plan={plan} onDone={done} />
          ) : (
            <CreatePlanForm purchases={purchases} onDone={done} />
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CreatePlanForm({ purchases, onDone }: { purchases: DeferrablePurchase[]; onDone: () => void }) {
  const form = useFormAction(installmentPlanInput, createInstallmentPlanAction, {
    initial: { transactionId: purchases[0]?.id, method: "FIXED_PRINCIPAL" },
    successMessage: "Compra diferida a cuotas",
    onSuccess: onDone,
  });
  const v = form.values;
  if (!purchases.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No hay compras con esta tarjeta en el último año para diferir. Regístrala primero (Registrar → Pagar con la
        tarjeta) y vuelve aquí.
      </p>
    );
  }
  const purchase = purchases.find((p) => p.id === v.transactionId);
  const set = form.set as (key: string, value: unknown) => void;
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field label="Compra" htmlFor="ip-purchase" error={form.errors.transactionId}>
        <Select value={v.transactionId ?? ""} onValueChange={(id) => form.set("transactionId", id)}>
          <SelectTrigger id="ip-purchase" className="w-full">
            <SelectValue placeholder="Elige la compra" />
          </SelectTrigger>
          <SelectContent>
            {purchases.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {formatDate(p.date)} · {formatMoney(p.amount)} · {p.description}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <TermsFields values={v} set={set} errors={form.errors} />
      <PlanPreview amount={purchase?.amount} values={v} />
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Diferir
      </Button>
    </form>
  );
}

function EditPlanForm({ plan, onDone }: { plan: EditablePlan; onDone: () => void }) {
  const form = useFormAction(updateInstallmentPlanInput, updateInstallmentPlanAction, {
    initial: { id: plan.id, installments: plan.installments, rateEa: plan.rateEa, method: plan.method },
    successMessage: "Cuotas actualizadas",
    onSuccess: onDone,
  });
  const set = form.set as (key: string, value: unknown) => void;
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <p className="text-sm">
        {plan.description} · <Amount value={plan.amount} />
      </p>
      <TermsFields values={form.values} set={set} errors={form.errors} />
      <PlanPreview amount={plan.amount} values={form.values} />
      <p className="text-xs text-muted-foreground">
        Los intereses ya registrados se recalculan con las condiciones nuevas.
      </p>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar
      </Button>
    </form>
  );
}

type TermsValues = { installments?: unknown; rateEa?: unknown; method?: InstallmentMethod };

function TermsFields({
  values,
  set,
  errors,
}: {
  values: TermsValues;
  set: (key: string, value: unknown) => void;
  errors: Record<string, string>;
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Número de cuotas" htmlFor="ip-installments" error={errors.installments}>
          <Input
            id="ip-installments"
            type="number"
            inputMode="numeric"
            min={MIN_INSTALLMENTS}
            max={MAX_INSTALLMENTS}
            value={(values.installments as number | undefined) ?? ""}
            onChange={(e) => set("installments", e.target.value === "" ? undefined : Number(e.target.value))}
          />
        </Field>
        <Field
          label="Tasa"
          htmlFor="ip-rate"
          error={errors.rateEa}
          hint="La del extracto, en E.A. (0 si es sin intereses)."
        >
          <DecimalInput
            id="ip-rate"
            suffix="% E.A."
            value={values.rateEa as number | undefined}
            onChange={(n) => set("rateEa", n ?? undefined)}
          />
        </Field>
      </div>
      <Field
        label="Forma de las cuotas"
        htmlFor="ip-method"
        hint="Abono fijo a capital: la cuota baja cada mes (lo usual en Colombia). Cuota fija: siempre la misma."
      >
        <Select value={values.method ?? "FIXED_PRINCIPAL"} onValueChange={(m) => set("method", m)}>
          <SelectTrigger id="ip-method" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {INSTALLMENT_METHODS.map((m) => (
              <SelectItem key={m} value={m}>
                {INSTALLMENT_METHOD_LABELS[m]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </>
  );
}

/** Primera (y última) cuota e intereses totales con lo escrito hasta ahora. */
function PlanPreview({ amount, values }: { amount: number | undefined; values: TermsValues }) {
  const installments = Number(values.installments);
  const rateEa = values.rateEa as number | undefined;
  if (
    !amount ||
    !Number.isInteger(installments) ||
    installments < MIN_INSTALLMENTS ||
    installments > MAX_INSTALLMENTS ||
    rateEa === undefined ||
    rateEa < 0
  ) {
    return null;
  }
  const method = values.method ?? "FIXED_PRINCIPAL";
  const rows = amortizationSchedule({ amount, installments, rateEa, method });
  const interest = rows.reduce((sum, r) => sum + r.interest, 0);
  const first = rows[0];
  const last = rows[rows.length - 1];
  return (
    <div className="grid gap-1 rounded-lg bg-muted/50 p-3 text-sm" aria-live="polite">
      <p>
        Primera cuota: <Amount value={first.payment} className="font-medium" /> (capital{" "}
        <Amount value={first.principal} /> + intereses <Amount value={first.interest} />)
      </p>
      {last.payment !== first.payment ? (
        <p>
          Última cuota: <Amount value={last.payment} />
        </p>
      ) : null}
      <p className="text-muted-foreground">
        {rateEa === 0 ? (
          "Sin intereses."
        ) : (
          <>
            Intereses de toda la compra: <Amount value={interest} /> · {formatPct(monthlyRateFromEa(rateEa) * 100, 4)}{" "}
            M.V.
          </>
        )}
      </p>
    </div>
  );
}
