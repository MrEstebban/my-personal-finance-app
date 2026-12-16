"use client";

import { useState, type ReactNode } from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { AccountSelect, type AccountChoice } from "@/components/forms/entity-selects";
import { Amount } from "@/components/amount";
import { useFormAction } from "@/hooks/use-form-action";
import { formatDate, todayIso } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { payCardAction, undoCardPaymentAction } from "../actions";
import { CARD_PAYMENT_KIND_LABELS } from "../domain/labels";
import { checkPayment } from "../domain/statement";
import { CARD_PAYMENT_KINDS, payCardInput } from "../schemas";
import type { PaymentPreview } from "./card-view";

type Kind = (typeof CARD_PAYMENT_KINDS)[number];

/** Cuentas desde las que se puede pagar (como `payCard`). */
const SOURCE_TYPES = new Set(["BANK", "WALLET", "CASH", "POCKET"]);

/** Pagar la tarjeta: pago mínimo, pago total (del extracto o de toda la deuda) o abono. */
export function PayCardDialog({
  trigger,
  card,
  preview,
  accounts,
}: {
  trigger: ReactNode;
  card: { id: string; name: string };
  preview: PaymentPreview;
  accounts: AccountChoice[];
}) {
  const [open, setOpen] = useState(false);
  const sources = accounts.filter((a) => SOURCE_TYPES.has(a.type) && a.currency === "COP");
  const s = preview.statement;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pagar · {card.name}</DialogTitle>
          <DialogDescription>
            Debes <strong>{formatMoney(preview.debt)}</strong>.
            {s ? (
              <>
                {" "}
                Extracto del {formatDate(s.closingDate)}
                {s.estimated ? " (estimado, se cierra al pagar)" : ""}: {formatMoney(s.statementBalance)}, fecha límite{" "}
                {formatDate(s.dueDate)}.
              </>
            ) : null}{" "}
            Pagar la tarjeta es una transferencia: no se cuenta como gasto (las compras ya se contaron).
          </DialogDescription>
        </DialogHeader>
        {open ? (
          preview.debt > 0 ? (
            <PayForm card={card} preview={preview} sources={sources} onDone={() => setOpen(false)} />
          ) : (
            <p className="text-sm text-muted-foreground">La tarjeta no tiene deuda por pagar.</p>
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

const KIND_HINTS: Record<Kind, string> = {
  MINIMUM: "Lo que falta del pago mínimo",
  STATEMENT_TOTAL: "Lo que falta del extracto",
  FULL_BALANCE: "Incluye las compras después del corte y lo diferido a cuotas",
  PARTIAL: "El monto que quieras",
};

/** Por qué un tipo de pago no tiene monto sugerido. */
function unavailableReason(kind: Kind, preview: PaymentPreview): string | null {
  const s = preview.statement;
  if (kind === "PARTIAL" || kind === "FULL_BALANCE") return null;
  if (!s) return "Aún no hay extracto";
  if (kind === "MINIMUM") {
    if (s.minimumPayment === null) return "Registra el mínimo del extracto";
    if (preview.options.MINIMUM === 0) return "Ya está cubierto";
  }
  if (kind === "STATEMENT_TOTAL" && preview.options.STATEMENT_TOTAL === 0) return "El extracto ya está pagado";
  return null;
}

function PayForm({
  card,
  preview,
  sources,
  onDone,
}: {
  card: { id: string };
  preview: PaymentPreview;
  sources: AccountChoice[];
  onDone: () => void;
}) {
  const firstKind = CARD_PAYMENT_KINDS.find((k) => k !== "PARTIAL" && !unavailableReason(k, preview)) ?? "PARTIAL";
  const form = useFormAction(payCardInput, payCardAction, {
    initial: {
      cardId: card.id,
      kind: firstKind,
      amount: preview.options[firstKind],
      fromAccountId: sources[0]?.id,
      date: todayIso(),
    },
    onSuccess: (data) => {
      toast.success(`Pago de ${formatMoney(data.amount)} registrado`, {
        action: {
          label: "Deshacer",
          onClick: async () => {
            const r = await undoCardPaymentAction({ transactionId: data.id });
            if (r.ok) toast.success("Pago deshecho");
            else toast.error(r.error);
          },
        },
      });
      if (data.warning) toast.warning(data.warning);
      onDone();
    },
  });
  const v = form.values;
  // El mismo aviso que devuelve el servidor, antes de confirmar.
  const warning =
    typeof v.amount === "number" && v.kind
      ? checkPayment(v.kind, v.amount, preview.debt, preview.statement?.state.minimumRemaining ?? null).warning
      : null;
  const choose = (kind: Kind) => {
    form.setValues((prev) => ({ ...prev, kind, amount: preview.options[kind] }));
  };

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <RadioGroup value={v.kind} onValueChange={(k) => choose(k as Kind)} aria-label="Tipo de pago" className="gap-2">
        {CARD_PAYMENT_KINDS.map((kind) => {
          const reason = unavailableReason(kind, preview);
          const amount = preview.options[kind];
          return (
            <Label
              key={kind}
              htmlFor={`pay-${kind}`}
              className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent/50"
            >
              <RadioGroupItem id={`pay-${kind}`} value={kind} disabled={Boolean(reason)} />
              <span className="grid flex-1 gap-0.5">
                <span className="font-medium">{CARD_PAYMENT_KIND_LABELS[kind]}</span>
                <span className="text-xs text-muted-foreground">{reason ?? KIND_HINTS[kind]}</span>
              </span>
              {amount !== null && !reason ? <Amount value={amount} className="font-medium" /> : null}
            </Label>
          );
        })}
      </RadioGroup>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Monto" htmlFor="pay-amount" error={form.errors.amount}>
          <MoneyInput
            id="pay-amount"
            value={v.amount as number | null | undefined}
            onChange={(n) => form.set("amount", n ?? null)}
          />
        </Field>
        <Field label="Fecha" htmlFor="pay-date" error={form.errors.date}>
          <Input id="pay-date" type="date" value={v.date ?? ""} onChange={(e) => form.set("date", e.target.value)} />
        </Field>
      </div>
      {warning ? (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg border bg-accent p-2.5 text-xs text-accent-foreground"
        >
          <TriangleAlert className="mt-px size-4 shrink-0" aria-hidden />
          {warning}
        </p>
      ) : null}
      <Field label="Pagar desde" htmlFor="pay-from" error={form.errors.fromAccountId}>
        <AccountSelect
          id="pay-from"
          accounts={sources}
          value={v.fromAccountId}
          onChange={(id) => form.set("fromAccountId", id)}
        />
      </Field>
      <Button type="submit" disabled={form.pending}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Registrar pago
      </Button>
    </form>
  );
}
