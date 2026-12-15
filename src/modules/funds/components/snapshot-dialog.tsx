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
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { useFormAction } from "@/hooks/use-form-action";
import { formatMoney } from "@/lib/money";
import { DecimalInput } from "@/components/forms/decimal-input";
import { saveFundSnapshotAction } from "../actions";
import { fundSnapshotInput } from "../schemas";

export type SnapshotFormValues = {
  date: string;
  balance: number;
  rateEa: number | null;
  accumulatedReturns: number | null;
  totalContributions: number | null;
  totalWithdrawals: number | null;
};

/**
 * Registrar el extracto del fondo. Los campos siguen el orden del extracto;
 * solo el saldo y la fecha son obligatorios.
 */
export function SnapshotDialog({
  trigger,
  fund,
  defaultDate,
  initial,
}: {
  trigger: ReactNode;
  fund: { id: string; name: string; balance: number };
  defaultDate: string;
  initial?: SnapshotFormValues;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {initial ? "Editar extracto" : "Registrar extracto"} · {fund.name}
          </DialogTitle>
          <DialogDescription>
            Saldo en la app: <strong>{formatMoney(fund.balance)}</strong>. La diferencia con el saldo del extracto se
            registra como rendimiento (puede ser negativo).
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <SnapshotForm fundId={fund.id} defaultDate={defaultDate} initial={initial} onDone={() => setOpen(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SnapshotForm({
  fundId,
  defaultDate,
  initial,
  onDone,
}: {
  fundId: string;
  defaultDate: string;
  initial?: SnapshotFormValues;
  onDone: () => void;
}) {
  const form = useFormAction(fundSnapshotInput, saveFundSnapshotAction, {
    initial: initial ? { ...initial, fundId, originalDate: initial.date } : { fundId, date: defaultDate },
    successMessage: (r) =>
      r.yieldAmount
        ? `Extracto guardado · rendimiento ${r.yieldAmount > 0 ? "+" : "−"}${formatMoney(Math.abs(r.yieldAmount))}`
        : "Extracto guardado",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fecha de corte" htmlFor="snap-date" error={form.errors.date}>
          <Input id="snap-date" type="date" value={v.date ?? ""} onChange={(e) => set("date", e.target.value)} />
        </Field>
        <Field label="Saldo total" htmlFor="snap-balance" error={form.errors.balance}>
          <MoneyInput
            id="snap-balance"
            autoFocus
            decimals={2}
            value={v.balance as number | undefined}
            onChange={(n) => set("balance", n)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Rentabilidad E.A."
          htmlFor="snap-rate"
          error={form.errors.rateEa}
          hint="Rentabilidad del período, anualizada."
        >
          <DecimalInput
            id="snap-rate"
            suffix="%"
            allowNegative
            placeholder="9,25"
            value={v.rateEa as number | null | undefined}
            onChange={(n) => set("rateEa", n)}
          />
        </Field>
        <Field label="Rendimientos acumulados" htmlFor="snap-returns" error={form.errors.accumulatedReturns}>
          <MoneyInput
            id="snap-returns"
            allowNegative
            decimals={2}
            value={v.accumulatedReturns as number | null | undefined}
            onChange={(n) => set("accumulatedReturns", n ?? null)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Aportes históricos" htmlFor="snap-contrib" error={form.errors.totalContributions}>
          <MoneyInput
            id="snap-contrib"
            decimals={2}
            value={v.totalContributions as number | null | undefined}
            onChange={(n) => set("totalContributions", n ?? null)}
          />
        </Field>
        <Field label="Retiros históricos" htmlFor="snap-withdrawals" error={form.errors.totalWithdrawals}>
          <MoneyInput
            id="snap-withdrawals"
            decimals={2}
            value={v.totalWithdrawals as number | null | undefined}
            onChange={(n) => set("totalWithdrawals", n ?? null)}
          />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">
        Los aportes y retiros que hagas se registran aparte con “Aportar” y “Retirar”: así el rendimiento no se confunde
        con el dinero que pones o sacas.
      </p>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar extracto
      </Button>
    </form>
  );
}
