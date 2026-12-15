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
import { todayIso } from "@/lib/dates";
import { upsertExchangeRateAction } from "../actions";
import { exchangeRateInput } from "../schemas";

/** Registrar la TRM (USD → COP) de una fecha. Si ya existe, se reemplaza. */
export function ExchangeRateDialog({ trigger, currentRate }: { trigger: ReactNode; currentRate: number | null }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Actualizar TRM</DialogTitle>
          <DialogDescription>
            Cuántos pesos vale 1 dólar. La encuentras en la página del Banco de la República o en tu app de inversión.
          </DialogDescription>
        </DialogHeader>
        {open ? <ExchangeRateForm currentRate={currentRate} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ExchangeRateForm({ currentRate, onDone }: { currentRate: number | null; onDone: () => void }) {
  const form = useFormAction(exchangeRateInput, upsertExchangeRateAction, {
    initial: { currency: "USD", date: todayIso(), rate: currentRate ?? undefined },
    successMessage: "TRM actualizada",
    onSuccess: onDone,
  });
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <Field label="1 USD =" htmlFor="fx-rate" error={form.errors.rate}>
        <MoneyInput
          id="fx-rate"
          autoFocus
          decimals={2}
          value={form.values.rate as number | undefined}
          onChange={(n) => form.set("rate", n)}
        />
      </Field>
      <Field label="Fecha" htmlFor="fx-date" error={form.errors.date}>
        <Input
          id="fx-date"
          type="date"
          value={form.values.date ?? ""}
          onChange={(e) => form.set("date", e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar TRM
      </Button>
    </form>
  );
}
