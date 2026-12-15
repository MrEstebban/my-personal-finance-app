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
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { formatPct } from "@/lib/money";
import { addPocketRateAction } from "../actions";
import { addPocketRateInput } from "../schemas";
import { RateInput } from "./rate-input";

/** Nueva tasa E.A. vigente desde una fecha (se conserva el historial). */
export function PocketRateDialog({
  trigger,
  pocket,
}: {
  trigger: ReactNode;
  pocket: { id: string; name: string; rateEa: number | null };
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cambiar tasa · {pocket.name}</DialogTitle>
          <DialogDescription>
            {pocket.rateEa !== null ? (
              <>
                Tasa vigente: <strong>{formatPct(pocket.rateEa)} E.A.</strong>.{" "}
              </>
            ) : null}
            La nueva tasa aplica desde la fecha que indiques; los días anteriores conservan la tasa que tenían.
          </DialogDescription>
        </DialogHeader>
        {open ? <RateForm pocket={pocket} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function RateForm({ pocket, onDone }: { pocket: { id: string; rateEa: number | null }; onDone: () => void }) {
  const form = useFormAction(addPocketRateInput, addPocketRateAction, {
    initial: { pocketId: pocket.id, effectiveFrom: todayIso(), rateEa: pocket.rateEa ?? undefined },
    successMessage: "Tasa guardada",
    onSuccess: onDone,
  });
  const v = form.values;
  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nueva tasa" htmlFor="pr-rate" error={form.errors.rateEa}>
          <RateInput
            id="pr-rate"
            autoFocus
            value={v.rateEa as number | undefined}
            onChange={(n) => form.set("rateEa", n)}
          />
        </Field>
        <Field label="Vigente desde" htmlFor="pr-from" error={form.errors.effectiveFrom}>
          <Input
            id="pr-from"
            type="date"
            value={v.effectiveFrom ?? ""}
            onChange={(e) => form.set("effectiveFrom", e.target.value)}
          />
        </Field>
      </div>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Guardar tasa
      </Button>
    </form>
  );
}
