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
import { DecimalInput } from "@/components/forms/decimal-input";
import { Field } from "@/components/forms/field";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate, todayIso, type IsoDate } from "@/lib/dates";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { upsertPriceQuoteAction } from "../actions";
import { priceQuoteInput } from "../schemas";

export type PricedInstrument = {
  id: string;
  ticker: string;
  name: string;
  currency: CurrencyCode;
  lastQuote: { date: IsoDate; price: number } | null;
};

/**
 * Registrar el precio de cierre de un instrumento en una fecha (si ya hay uno
 * ese día, se reemplaza). Con él se valoran las posiciones.
 */
export function PriceDialog({
  trigger,
  instruments,
  instrumentId,
}: {
  trigger: ReactNode;
  instruments: PricedInstrument[];
  /** Instrumento preseleccionado (p. ej. desde su fila en la tabla de posiciones). */
  instrumentId?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Actualizar precio</DialogTitle>
          <DialogDescription>
            El precio de hoy (o del último cierre) lo ves en tu app de inversión
            o en Google Finance.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <PriceForm
            instruments={instruments}
            instrumentId={instrumentId}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PriceForm({
  instruments,
  instrumentId,
  onDone,
}: {
  instruments: PricedInstrument[];
  instrumentId?: string;
  onDone: () => void;
}) {
  const form = useFormAction(priceQuoteInput, upsertPriceQuoteAction, {
    initial: {
      instrumentId: instrumentId ?? instruments[0]?.id ?? "",
      date: todayIso(),
    },
    successMessage: "Precio guardado",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;
  const selected = instruments.find((i) => i.id === v.instrumentId);

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field
        label="Instrumento"
        htmlFor="price-instrument"
        error={form.errors.instrumentId}
      >
        <Select
          value={v.instrumentId ?? ""}
          onValueChange={(id) => set("instrumentId", id)}
        >
          <SelectTrigger
            id="price-instrument"
            className="w-full min-w-0 overflow-hidden"
          >
            <SelectValue placeholder="Elige el instrumento" />
          </SelectTrigger>
          <SelectContent>
            {instruments.map((i) => (
              <SelectItem key={i.id} value={i.id}>
                {i.ticker}{" "}
                <span className="text-muted-foreground">· {i.name}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field
        label="Precio por unidad"
        htmlFor="price-value"
        error={form.errors.price}
        hint={
          selected?.lastQuote
            ? `Último registrado: ${formatMoney(selected.lastQuote.price, selected.currency)} el ${formatDate(selected.lastQuote.date)}`
            : undefined
        }
      >
        <DecimalInput
          id="price-value"
          autoFocus
          maxDecimals={6}
          suffix={selected?.currency ?? "USD"}
          placeholder="0,00"
          value={v.price as number | undefined}
          onChange={(n) => set("price", n ?? undefined)}
        />
      </Field>
      <Field label="Fecha" htmlFor="price-date" error={form.errors.date}>
        <Input
          id="price-date"
          type="date"
          max={todayIso()}
          value={v.date ?? ""}
          onChange={(e) => set("date", e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={form.pending || !instruments.length}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar precio
      </Button>
    </form>
  );
}
