"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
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
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Amount } from "@/components/amount";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { AccountSelect, type AccountChoice } from "@/components/forms/entity-selects";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate, minDate, todayIso, type IsoDate } from "@/lib/dates";
import { formatMoney, formatPct, round2 } from "@/lib/money";
import { liquidateCdtAction } from "../actions";
import { suggestedLiquidation } from "../domain/cdt";
import type { CdtSummary } from "../queries";
import { liquidateCdtInput } from "../schemas";
import { cdtMoneyAccounts } from "./cdt-form-dialog";

type LiquidatableCdt = Pick<
  CdtSummary,
  | "id"
  | "name"
  | "principal"
  | "startDate"
  | "termDays"
  | "maturityDate"
  | "rateEa"
  | "withholdingPct"
  | "interestPayment"
  | "autoRenew"
  | "paidInterestGross"
>;

/**
 * Liquidación manual: a dónde llega el dinero, en qué fecha y cuánto pagó el
 * banco. Si se marca "Renovar", al terminar abre la renovación en el historial
 * (esta tarjeta desaparece de "Activos" al liquidar).
 */
export function LiquidateCdtDialog({
  cdt,
  accounts,
  defaultAccountId,
  trigger,
}: {
  cdt: LiquidatableCdt;
  accounts: AccountChoice[];
  defaultAccountId: string | null;
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Liquidar {cdt.name}</DialogTitle>
          <DialogDescription>
            Registra lo que pagó el banco. Los valores vienen calculados; corrígelos con los del extracto si son
            distintos.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <LiquidateForm
            cdt={cdt}
            accounts={accounts}
            defaultAccountId={defaultAccountId}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function LiquidateForm({
  cdt,
  accounts,
  defaultAccountId,
  onDone,
}: {
  cdt: LiquidatableCdt;
  accounts: AccountChoice[];
  defaultAccountId: string | null;
  onDone: () => void;
}) {
  const router = useRouter();
  const destinations = cdtMoneyAccounts(accounts);
  const initialDate = minDate(todayIso(), cdt.maturityDate);
  // Descuenta los intereses ya recibidos en pagos periódicos (no se cuentan dos veces).
  const suggest = (date: IsoDate) => suggestedLiquidation(cdt, date, cdt.paidInterestGross);
  const initial = suggest(initialDate);
  const [renew, setRenew] = useState(cdt.autoRenew);
  // Mientras el usuario no los edite, intereses y retención siguen a la fecha.
  const [touched, setTouched] = useState({ gross: false, withholding: false });

  const form = useFormAction(liquidateCdtInput, liquidateCdtAction, {
    initial: {
      cdtId: cdt.id,
      destinationAccountId: (destinations.find((a) => a.id === defaultAccountId) ?? destinations[0])?.id ?? "",
      date: initialDate,
      grossInterest: initial.gross,
      withholding: initial.withholding,
    },
    successMessage: (r) =>
      `CDT liquidado: ${formatMoney(r.amount)} a ${destinations.find((a) => a.id === r.destinationAccountId)?.name ?? "la cuenta destino"}`,
    onSuccess: () => {
      onDone();
      if (renew) router.push(`/cdts?renovar=${cdt.id}`, { scroll: false });
    },
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;

  const gross = typeof v.grossInterest === "number" ? v.grossInterest : null;
  const tax = typeof v.withholding === "number" ? v.withholding : null;
  const total = gross !== null && tax !== null ? round2(cdt.principal + gross - tax) : null;
  const early = typeof v.date === "string" && v.date < cdt.maturityDate;

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <div className="grid gap-4">
        <Field label="El dinero llega a" htmlFor="liq-destination" error={form.errors.destinationAccountId}>
          <AccountSelect
            id="liq-destination"
            accounts={destinations}
            value={v.destinationAccountId}
            invalid={Boolean(form.errors.destinationAccountId)}
            onChange={(id) => set("destinationAccountId", id)}
          />
        </Field>
        <Field
          label="Fecha de liquidación"
          htmlFor="liq-date"
          error={form.errors.date}
          hint={`Vence el ${formatDate(cdt.maturityDate)}`}
        >
          <Input
            id="liq-date"
            type="date"
            min={cdt.startDate}
            max={todayIso()}
            value={v.date ?? ""}
            onChange={(e) => {
              const date = e.target.value;
              set("date", date);
              if (!date) return;
              if (touched.gross) return;
              const s = suggest(date);
              set("grossInterest", s.gross);
              if (!touched.withholding) set("withholding", s.withholding);
            }}
          />
        </Field>
      </div>

      {cdt.paidInterestGross > 0 ? (
        <p className="rounded-lg bg-accent px-3 py-2 text-xs text-accent-foreground">
          Ya registraste {formatMoney(cdt.paidInterestGross)} de intereses brutos en pagos periódicos: los intereses
          sugeridos son solo los que faltan.
        </p>
      ) : null}

      {early ? (
        <p className="rounded-lg bg-accent px-3 py-2 text-xs text-accent-foreground">
          Liquidas antes del vencimiento: los intereses sugeridos son los causados hasta esa fecha. Muchos bancos no
          permiten redimir un CDT antes de tiempo; confirma el valor con tu banco.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Intereses brutos" htmlFor="liq-gross" error={form.errors.grossInterest}>
          <MoneyInput
            id="liq-gross"
            value={v.grossInterest as number | undefined}
            onChange={(n) => {
              setTouched((t) => ({ ...t, gross: true }));
              set("grossInterest", n);
              if (!touched.withholding) set("withholding", withholdingFor(n ?? null));
            }}
          />
        </Field>
        <Field
          label={`Retención en la fuente (${formatPct(cdt.withholdingPct, 0)})`}
          htmlFor="liq-withholding"
          error={form.errors.withholding}
        >
          <MoneyInput
            id="liq-withholding"
            value={v.withholding as number | undefined}
            onChange={(n) => {
              setTouched((t) => ({ ...t, withholding: true }));
              set("withholding", n);
            }}
          />
        </Field>
      </div>

      <dl
        aria-live="polite"
        className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg border bg-accent/40 p-3 text-sm"
      >
        <dt className="text-muted-foreground">Capital</dt>
        <dd className="text-right">
          <Amount value={cdt.principal} />
        </dd>
        <dt className="text-muted-foreground">Intereses netos</dt>
        <dd className="text-right">
          {gross !== null && tax !== null ? <Amount value={round2(gross - tax)} signed /> : "—"}
        </dd>
        <dt className="border-t pt-1 font-medium">Total a recibir</dt>
        <dd className="border-t pt-1 text-right font-semibold">{total !== null ? <Amount value={total} /> : "—"}</dd>
      </dl>

      <div className="flex items-start gap-3 rounded-lg border p-3">
        <Switch id="liq-renew" checked={renew} onCheckedChange={setRenew} className="mt-0.5" />
        <div className="grid gap-0.5">
          <Label htmlFor="liq-renew">Renovar al liquidar</Label>
          <p className="text-xs text-muted-foreground">
            Después de liquidar te pedimos los datos del nuevo CDT (monto, plazo y tasa), fondeado desde la cuenta
            destino.
          </p>
        </div>
      </div>

      <Button type="submit" disabled={form.pending || !destinations.length}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        {renew ? "Liquidar y continuar con la renovación" : "Liquidar CDT"}
      </Button>
      {!destinations.length ? (
        <p className="text-xs text-muted-foreground">Necesitas una cuenta en pesos activa para recibir el dinero.</p>
      ) : null}
    </form>
  );

  function withholdingFor(amount: number | null) {
    return amount === null ? undefined : Math.round((amount * cdt.withholdingPct) / 100);
  }
}
