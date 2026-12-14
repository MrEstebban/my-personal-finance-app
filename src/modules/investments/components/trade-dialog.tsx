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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Amount } from "@/components/amount";
import { ConfirmAction } from "@/components/confirm-action";
import { DecimalInput } from "@/components/forms/decimal-input";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso, type IsoDate } from "@/lib/dates";
import { formatNumber, round2, type CurrencyCode } from "@/lib/money";
import { deleteTradeAction, saveTradeAction } from "../actions";
import { tradeCashAmount, type TradeKind } from "../domain/positions";
import { defaultTradeNote, TRADE_TYPE_LABELS, tradeInput } from "../schemas";
import type { PricedInstrument } from "./price-dialog";

/** Cuenta de inversión con su efectivo y unidades por instrumento (para las ayudas del formulario). */
export type BrokerChoice = {
  id: string;
  name: string;
  currency: CurrencyCode;
  cash: number;
  /** instrumentId → unidades que se tienen hoy. */
  holdings: Record<string, number>;
};

export type TradeValues = {
  id: string;
  type: TradeKind;
  accountId: string;
  instrumentId: string;
  ticker: string;
  date: IsoDate;
  quantity: number;
  price: number;
  fees: number;
  note: string | null;
};

const TYPES: TradeKind[] = ["BUY", "SELL", "DIVIDEND"];

/** Registrar o editar una compra, venta o dividendo; mueve el efectivo de la cuenta de inversión. */
export function TradeDialog({
  trigger,
  accounts,
  instruments,
  initial,
  defaults,
}: {
  trigger: ReactNode;
  accounts: BrokerChoice[];
  instruments: PricedInstrument[];
  initial?: TradeValues;
  /** Valores sugeridos al crear (p. ej. "Vender" desde la fila de una posición). */
  defaults?: { type?: TradeKind; accountId?: string; instrumentId?: string };
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {initial ? "Editar operación" : "Registrar operación"}
          </DialogTitle>
          <DialogDescription>
            Copia los datos de la confirmación de tu broker. El efectivo de la
            cuenta se ajusta solo.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <TradeForm
            accounts={accounts}
            instruments={instruments}
            initial={initial}
            defaults={defaults}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function TradeForm({
  accounts,
  instruments,
  initial,
  defaults,
  onDone,
}: {
  accounts: BrokerChoice[];
  instruments: PricedInstrument[];
  initial?: TradeValues;
  defaults?: { type?: TradeKind; accountId?: string; instrumentId?: string };
  onDone: () => void;
}) {
  const editing = Boolean(initial);
  const firstAccount =
    accounts.find((a) => a.id === defaults?.accountId) ?? accounts[0];
  const form = useFormAction(tradeInput, saveTradeAction, {
    initial: initial
      ? {
          id: initial.id,
          type: initial.type,
          accountId: initial.accountId,
          instrumentId: initial.instrumentId,
          date: initial.date,
          quantity: initial.quantity,
          price: initial.price,
          fees: initial.fees,
          // Si la nota es la automática, se deja vacía para que se regenere con los datos nuevos.
          note:
            initial.note ===
            defaultTradeNote(initial.type, initial.quantity, initial.ticker)
              ? null
              : initial.note,
        }
      : {
          type: defaults?.type ?? "BUY",
          accountId: firstAccount?.id ?? "",
          instrumentId: defaults?.instrumentId ?? "",
          date: todayIso(),
          fees: 0,
        },
    successMessage: editing ? "Operación actualizada" : "Operación registrada",
    onSuccess: onDone,
  });
  const v = form.values;
  const set = form.set as (key: string, value: unknown) => void;
  const type = (v.type ?? "BUY") as TradeKind;
  const account = accounts.find((a) => a.id === v.accountId);
  const currency = account?.currency ?? "USD";
  const available = instruments.filter((i) => i.currency === currency);
  const instrument = instruments.find((i) => i.id === v.instrumentId);
  const held =
    account && v.instrumentId ? (account.holdings[v.instrumentId] ?? 0) : 0;

  const quantity = typeof v.quantity === "number" ? v.quantity : null;
  const price = typeof v.price === "number" ? v.price : null;
  const fees = typeof v.fees === "number" ? v.fees : 0;
  const cash =
    price !== null && (type === "DIVIDEND" || quantity !== null)
      ? tradeCashAmount({ type, quantity: quantity ?? 0, price, fees })
      : null;
  const cashAfter =
    account && cash !== null ? round2(account.cash + cash) : null;

  const chooseInstrument = (id: string) => {
    set("instrumentId", id);
    const quote = instruments.find((i) => i.id === id)?.lastQuote;
    // Sugerencia: el último precio registrado (solo si aún no escribió uno).
    if (type !== "DIVIDEND" && quote && v.price === undefined)
      set("price", quote.price);
  };

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <ToggleGroup
        type="single"
        variant="outline"
        className="w-full"
        aria-label="Tipo de operación"
        value={type}
        onValueChange={(t) => t && set("type", t)}
      >
        {TYPES.map((t) => (
          <ToggleGroupItem key={t} value={t} className="flex-1">
            {TRADE_TYPE_LABELS[t]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <Field
        label="Cuenta de inversión"
        htmlFor="trd-account"
        error={form.errors.accountId}
      >
        <Select
          value={v.accountId ?? ""}
          onValueChange={(id) => {
            set("accountId", id);
            const next = accounts.find((a) => a.id === id);
            if (next && instrument && instrument.currency !== next.currency)
              set("instrumentId", "");
          }}
        >
          <SelectTrigger
            id="trd-account"
            className="w-full min-w-0 overflow-hidden"
            aria-invalid={Boolean(form.errors.accountId) || undefined}
          >
            <SelectValue placeholder="Elige la cuenta" />
          </SelectTrigger>
          <SelectContent>
            {accounts.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}{" "}
                <span className="text-muted-foreground">({a.currency})</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field
        label="Instrumento"
        htmlFor="trd-instrument"
        error={form.errors.instrumentId}
        hint={
          account && !available.length
            ? `No tienes instrumentos en ${currency}. Créalo primero con "Nuevo instrumento".`
            : type === "SELL" && v.instrumentId && !editing
              ? `Tienes ${formatNumber(held, 8)} unidades.`
              : undefined
        }
      >
        <Select value={v.instrumentId ?? ""} onValueChange={chooseInstrument}>
          <SelectTrigger
            id="trd-instrument"
            className="w-full min-w-0 overflow-hidden"
            aria-invalid={Boolean(form.errors.instrumentId) || undefined}
          >
            <SelectValue placeholder="Elige el instrumento" />
          </SelectTrigger>
          <SelectContent>
            {available.map((i) => (
              <SelectItem key={i.id} value={i.id}>
                {i.ticker}{" "}
                <span className="text-muted-foreground">· {i.name}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field label="Fecha" htmlFor="trd-date" error={form.errors.date}>
        <Input
          id="trd-date"
          type="date"
          max={todayIso()}
          value={v.date ?? ""}
          onChange={(e) => set("date", e.target.value)}
        />
      </Field>

      {type === "DIVIDEND" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Dividendo bruto"
            htmlFor="trd-price"
            error={form.errors.price}
          >
            <MoneyInput
              id="trd-price"
              currency={currency}
              value={price}
              onChange={(n) => set("price", n)}
            />
          </Field>
          <Field
            label="Retención (opcional)"
            htmlFor="trd-fees"
            error={form.errors.fees}
            hint="Impuesto que descuenta el broker."
          >
            <MoneyInput
              id="trd-fees"
              currency={currency}
              value={fees}
              onChange={(n) => set("fees", n ?? 0)}
            />
          </Field>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Cantidad"
            htmlFor="trd-quantity"
            error={form.errors.quantity}
            hint="Admite fracciones (0,5)."
          >
            <DecimalInput
              id="trd-quantity"
              maxDecimals={8}
              placeholder="0"
              value={quantity}
              onChange={(n) => set("quantity", n ?? undefined)}
            />
            {type === "SELL" && held > 0 && !editing ? (
              <Button
                type="button"
                size="sm"
                variant="link"
                className="h-auto justify-start p-0"
                onClick={() => set("quantity", held)}
              >
                Vender todo ({formatNumber(held, 8)})
              </Button>
            ) : null}
          </Field>
          <Field
            label="Precio por unidad"
            htmlFor="trd-price"
            error={form.errors.price}
          >
            <DecimalInput
              id="trd-price"
              maxDecimals={6}
              suffix={currency}
              placeholder="0,00"
              value={price}
              onChange={(n) => set("price", n ?? undefined)}
            />
          </Field>
          <Field
            label="Comisión (opcional)"
            htmlFor="trd-fees"
            error={form.errors.fees}
          >
            <MoneyInput
              id="trd-fees"
              currency={currency}
              value={fees}
              onChange={(n) => set("fees", n ?? 0)}
            />
          </Field>
        </div>
      )}

      <Field
        label="Nota (opcional)"
        htmlFor="trd-note"
        error={form.errors.note}
      >
        <Input
          id="trd-note"
          placeholder={
            instrument
              ? defaultTradeNote(type, quantity ?? 0, instrument.ticker)
              : "Se genera sola si la dejas vacía"
          }
          value={v.note ?? ""}
          onChange={(e) => set("note", e.target.value)}
        />
      </Field>

      <div
        aria-live="polite"
        className="bg-accent/40 grid gap-1 rounded-lg border p-3 text-sm"
      >
        {cash === null ? (
          <p className="text-muted-foreground">
            {type === "DIVIDEND"
              ? "Escribe el dividendo para ver cuánto entra a la cuenta."
              : "Escribe la cantidad y el precio para ver cuánto mueve en la cuenta."}
          </p>
        ) : (
          <>
            <p className="flex justify-between gap-3">
              <span className="text-muted-foreground">
                {cash < 0 ? "Sale de la cuenta" : "Entra a la cuenta"}
              </span>
              <Amount
                value={cash}
                currency={currency}
                signed
                className="font-semibold"
              />
            </p>
            {!editing && account && cashAfter !== null ? (
              <p className="flex justify-between gap-3 text-xs">
                <span className="text-muted-foreground">Efectivo después</span>
                <Amount value={cashAfter} currency={currency} />
              </p>
            ) : null}
            {!editing && cashAfter !== null && cashAfter < 0 ? (
              <p className="text-expense text-xs">
                La cuenta quedaría en negativo. Si el dinero ya llegó al broker,
                registra primero ese depósito con &quot;Agregar dinero&quot;.
              </p>
            ) : null}
            {!editing &&
            type === "SELL" &&
            quantity !== null &&
            quantity > held ? (
              <p className="text-expense text-xs">
                Solo tienes {formatNumber(held, 8)} unidades.
              </p>
            ) : null}
          </>
        )}
      </div>

      <Button type="submit" disabled={form.pending || !accounts.length}>
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        {editing
          ? "Guardar cambios"
          : `Registrar ${TRADE_TYPE_LABELS[type].toLowerCase()}`}
      </Button>
    </form>
  );
}

/** Borrar una operación (y su movimiento). Falla si deja una venta posterior sin unidades. */
export function DeleteTradeButton({
  id,
  label,
}: {
  id: string;
  label: string;
}) {
  return (
    <ConfirmAction
      title={`¿Eliminar "${label}"?`}
      description="Se borra la operación y su movimiento de efectivo. Si después vendiste esas unidades, la app no lo permitirá."
      confirmLabel="Eliminar"
      successMessage="Operación eliminada"
      onConfirm={() => deleteTradeAction({ id })}
      trigger={
        <Button
          size="sm"
          variant="ghost"
          className="text-muted-foreground"
          aria-label={`Eliminar ${label}`}
        >
          <Trash2 />
        </Button>
      }
    />
  );
}
