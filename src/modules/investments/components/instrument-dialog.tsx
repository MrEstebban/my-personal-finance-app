"use client";

import { useState, type ReactNode } from "react";
import { Loader2, Trash2 } from "lucide-react";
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
import { ConfirmAction } from "@/components/confirm-action";
import { Field } from "@/components/forms/field";
import { useFormAction } from "@/hooks/use-form-action";
import type { CurrencyCode } from "@/lib/money";
import { deleteInstrumentAction, saveInstrumentAction } from "../actions";
import {
  INSTRUMENT_KIND_LABELS,
  INSTRUMENT_KINDS,
  instrumentInput,
  type InstrumentKindValue,
} from "../schemas";

export type InstrumentValues = {
  id: string;
  ticker: string;
  name: string;
  kind: InstrumentKindValue;
  currency: CurrencyCode;
  exchange: string | null;
  /** Con operaciones no se puede cambiar la moneda ni eliminar. */
  tradeCount: number;
};

/** Crear o editar un instrumento (ETF, acción, bono…). */
export function InstrumentDialog({
  trigger,
  initial,
}: {
  trigger: ReactNode;
  initial?: InstrumentValues;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {initial ? `Editar ${initial.ticker}` : "Nuevo instrumento"}
          </DialogTitle>
          <DialogDescription>
            Lo que compras: un ETF (p. ej. VOO), una acción (AAPL) o un bono. Lo
            creas una vez y luego registras sus compras, ventas y dividendos.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <InstrumentForm initial={initial} onDone={() => setOpen(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function InstrumentForm({
  initial,
  onDone,
}: {
  initial?: InstrumentValues;
  onDone: () => void;
}) {
  const form = useFormAction(instrumentInput, saveInstrumentAction, {
    initial: initial
      ? {
          id: initial.id,
          ticker: initial.ticker,
          name: initial.name,
          kind: initial.kind,
          currency: initial.currency,
          exchange: initial.exchange,
        }
      : { ticker: "", name: "", kind: "ETF", currency: "USD" },
    successMessage: initial ? "Instrumento actualizado" : "Instrumento creado",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;
  const currencyLocked = Boolean(initial?.tradeCount);

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <Field label="Ticker" htmlFor="ins-ticker" error={form.errors.ticker}>
          <Input
            id="ins-ticker"
            placeholder="VOO"
            autoCapitalize="characters"
            autoComplete="off"
            className="uppercase"
            value={v.ticker ?? ""}
            onChange={(e) => set("ticker", e.target.value.toUpperCase())}
          />
        </Field>
        <Field label="Nombre" htmlFor="ins-name" error={form.errors.name}>
          <Input
            id="ins-name"
            placeholder="Vanguard S&P 500 ETF"
            value={v.name ?? ""}
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo" htmlFor="ins-kind">
          <Select value={v.kind ?? "ETF"} onValueChange={(k) => set("kind", k)}>
            <SelectTrigger id="ins-kind" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INSTRUMENT_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {INSTRUMENT_KIND_LABELS[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          label="Cotiza en"
          htmlFor="ins-currency"
          hint={
            currencyLocked
              ? "Tiene operaciones: no se puede cambiar."
              : undefined
          }
        >
          <Select
            value={v.currency ?? "USD"}
            disabled={currencyLocked}
            onValueChange={(c) => set("currency", c)}
          >
            <SelectTrigger id="ins-currency" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="USD">Dólares (USD)</SelectItem>
              <SelectItem value="COP">Pesos (COP)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field
        label="Bolsa (opcional)"
        htmlFor="ins-exchange"
        error={form.errors.exchange}
      >
        <Input
          id="ins-exchange"
          placeholder="NYSE, NASDAQ, BVC…"
          value={v.exchange ?? ""}
          onChange={(e) => set("exchange", e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        {initial ? "Guardar cambios" : "Crear instrumento"}
      </Button>
    </form>
  );
}

/** Solo se puede eliminar un instrumento sin operaciones (sus precios se borran con él). */
export function DeleteInstrumentButton({
  id,
  ticker,
}: {
  id: string;
  ticker: string;
}) {
  return (
    <ConfirmAction
      title={`¿Eliminar ${ticker}?`}
      description="Se borran también sus precios registrados. Si tiene operaciones, bórralas primero."
      confirmLabel="Eliminar"
      successMessage="Instrumento eliminado"
      onConfirm={() => deleteInstrumentAction({ id })}
      trigger={
        <Button
          size="sm"
          variant="ghost"
          className="text-muted-foreground"
          aria-label={`Eliminar ${ticker}`}
        >
          <Trash2 />
        </Button>
      }
    />
  );
}
