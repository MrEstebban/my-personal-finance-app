"use client";

import { ArrowLeftRight, Loader2, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/forms/field";
import { MoneyInput } from "@/components/forms/money-input";
import {
  AccountSelect,
  CategorySelect,
  PaymentMethodSelect,
  type AccountChoice,
  type CardChoice,
  type CategoryChoice,
} from "@/components/forms/entity-selects";
import { useFormAction } from "@/hooks/use-form-action";
import { todayIso } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { createTransactionAction, updateTransactionAction } from "../actions";
import { LOAN_ACCOUNT_TYPES } from "../domain/ledger";
import { transactionInput, type TransactionInput } from "../schemas";

const TYPES = [
  { value: "EXPENSE", label: "Gasto", icon: TrendingDown },
  { value: "INCOME", label: "Ingreso", icon: TrendingUp },
  { value: "TRANSFER", label: "Transferencia", icon: ArrowLeftRight },
] as const;

export type TransactionFormInitial = Partial<TransactionInput> & {
  id?: string;
};

/** Formulario de ingreso / gasto / transferencia (crear y editar). */
export function TransactionForm({
  accounts,
  cards = [],
  categories,
  defaultAccountId,
  initial,
  onDone,
}: {
  accounts: AccountChoice[];
  /** Tarjetas activas para "Pagar con" (solo gastos). */
  cards?: CardChoice[];
  categories: CategoryChoice[];
  defaultAccountId?: string | null;
  initial?: TransactionFormInitial;
  onDone?: () => void;
}) {
  const editing = Boolean(initial?.id);
  const form = useFormAction<typeof transactionInput, unknown>(
    transactionInput,
    (values) =>
      initial?.id ? updateTransactionAction({ ...values, id: initial.id }) : createTransactionAction(values),
    {
      initial: {
        type: "EXPENSE",
        date: todayIso(),
        accountId: defaultAccountId ?? accounts[0]?.id,
        ...initial,
      } as Partial<TransactionInput>,
      resetOnSuccess: !editing,
      successMessage: editing ? "Movimiento actualizado" : "Movimiento registrado",
      onSuccess: () => onDone?.(),
    },
  );
  const v = form.values as Partial<{
    type: "INCOME" | "EXPENSE" | "TRANSFER";
    amount: number;
    date: string;
    accountId: string;
    categoryId: string | null;
    cardId: string | null;
    counterpartAccountId: string;
    counterpartAmount: number | null;
    note: string | null;
  }>;
  const set = form.set as (key: string, value: unknown) => void;
  const account = accounts.find((a) => a.id === v.accountId);
  const counterpart = accounts.find((a) => a.id === v.counterpartAccountId);
  const crossCurrency = v.type === "TRANSFER" && account && counterpart && account.currency !== counterpart.currency;
  // Un préstamo solo recibe transferencias (prestar o abonar); sus ingresos y gastos los registra la app (D-31).
  const plainAccounts = accounts.filter((a) => !(LOAN_ACCOUNT_TYPES as readonly string[]).includes(a.type));

  return (
    <form onSubmit={form.submit} className="grid gap-4">
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo de movimiento">
        {TYPES.map((t) => (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={v.type === t.value}
            disabled={editing && v.type !== t.value && (v.type === "TRANSFER" || t.value === "TRANSFER")}
            onClick={() => {
              set("type", t.value);
              set("categoryId", null);
              // La tarjeta solo se elige en gastos; un gasto sobre la cuenta de una tarjeta de crédito es con esa tarjeta.
              const creditCard = cards.find((c) => c.kind === "CREDIT" && c.accountId === v.accountId);
              set("cardId", t.value === "EXPENSE" ? (creditCard?.id ?? null) : null);
            }}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm font-medium transition-colors disabled:opacity-40",
              v.type === t.value ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            <t.icon className="size-4" />
            <span className="truncate">{t.label}</span>
          </button>
        ))}
      </div>

      <Field label={`Monto${account ? ` (${account.currency})` : ""}`} htmlFor="tx-amount" error={form.errors.amount}>
        <MoneyInput
          id="tx-amount"
          autoFocus={!editing}
          currency={account?.currency ?? "COP"}
          value={v.amount}
          onChange={(n) => set("amount", n)}
          aria-invalid={Boolean(form.errors.amount) || undefined}
        />
      </Field>

      {v.type === "EXPENSE" ? (
        <Field label="Pagar con" htmlFor="tx-account" error={form.errors.accountId ?? form.errors.cardId}>
          <PaymentMethodSelect
            id="tx-account"
            accounts={plainAccounts}
            cards={cards}
            accountId={v.accountId}
            cardId={v.cardId}
            onChange={({ accountId, cardId }) => {
              set("accountId", accountId);
              set("cardId", cardId);
            }}
            invalid={Boolean(form.errors.accountId ?? form.errors.cardId)}
          />
        </Field>
      ) : (
        <Field label={v.type === "TRANSFER" ? "Desde" : "Cuenta"} htmlFor="tx-account" error={form.errors.accountId}>
          <AccountSelect
            id="tx-account"
            accounts={v.type === "TRANSFER" ? accounts : plainAccounts}
            value={v.accountId}
            onChange={(id) => set("accountId", id)}
            invalid={Boolean(form.errors.accountId)}
          />
        </Field>
      )}
      <Field label="Fecha" htmlFor="tx-date" error={form.errors.date}>
        <Input id="tx-date" type="date" value={v.date ?? ""} onChange={(e) => set("date", e.target.value)} />
      </Field>

      {v.type === "TRANSFER" ? (
        <>
          <Field label="Hacia" htmlFor="tx-counterpart" error={form.errors.counterpartAccountId}>
            <AccountSelect
              id="tx-counterpart"
              accounts={accounts.filter((a) => a.id !== v.accountId)}
              value={v.counterpartAccountId}
              onChange={(id) => set("counterpartAccountId", id)}
              invalid={Boolean(form.errors.counterpartAccountId)}
            />
          </Field>
          {crossCurrency ? (
            <Field
              label={`Monto recibido (${counterpart.currency})`}
              htmlFor="tx-counterpart-amount"
              error={form.errors.counterpartAmount}
              hint="La cuenta destino tiene otra moneda"
            >
              <MoneyInput
                id="tx-counterpart-amount"
                currency={counterpart.currency}
                value={v.counterpartAmount}
                onChange={(n) => set("counterpartAmount", n ?? null)}
              />
            </Field>
          ) : null}
        </>
      ) : (
        <Field label="Categoría" htmlFor="tx-category">
          <CategorySelect
            id="tx-category"
            categories={categories}
            kind={v.type === "INCOME" ? "INCOME" : "EXPENSE"}
            value={v.categoryId}
            onChange={(id) => set("categoryId", id)}
          />
        </Field>
      )}

      <Field label="Nota (opcional)" htmlFor="tx-note" error={form.errors.note}>
        <Textarea
          id="tx-note"
          rows={2}
          placeholder="Descripción breve…"
          value={v.note ?? ""}
          onChange={(e) => set("note", e.target.value)}
        />
      </Field>

      <Button type="submit" size="lg" disabled={form.pending} className="w-full">
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        {editing ? "Guardar cambios" : "Guardar movimiento"}
      </Button>
    </form>
  );
}
