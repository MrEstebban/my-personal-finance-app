"use client";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CategoryIcon } from "@/components/category-icon";
import type { AccountType, CategoryKind } from "@/generated/prisma/enums";
import { ACCOUNT_TYPE_LABELS } from "@/modules/transactions/domain/ledger";

export type AccountChoice = {
  id: string;
  name: string;
  type: AccountType;
  currency: "COP" | "USD";
  institutionName: string | null;
};

/** Tarjeta para "Pagar con" (crédito: `accountId` es su cuenta de deuda; débito: la cuenta que debita). */
export type CardChoice = {
  id: string;
  name: string;
  kind: "CREDIT" | "DEBIT";
  last4: string | null;
  accountId: string;
  archived?: boolean;
};

export type CategoryChoice = {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string | null;
  icon: string | null;
};

const NONE = "__none__";

export function AccountSelect({
  id,
  accounts,
  value,
  onChange,
  placeholder = "Elige una cuenta",
  invalid,
}: {
  id?: string;
  accounts: AccountChoice[];
  value: string | null | undefined;
  onChange: (id: string) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  return (
    <Select value={value ?? ""} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full min-w-0 overflow-hidden" aria-invalid={invalid || undefined}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <AccountItems accounts={accounts} />
      </SelectContent>
    </Select>
  );
}

/** Cuentas agrupadas por tipo, para los selectores. */
function AccountItems({ accounts }: { accounts: AccountChoice[] }) {
  const groups = Object.entries(
    accounts.reduce<Record<string, AccountChoice[]>>((acc, a) => {
      (acc[a.type] ??= []).push(a);
      return acc;
    }, {}),
  );
  return groups.map(([type, items]) => (
    <SelectGroup key={type}>
      <SelectLabel>{ACCOUNT_TYPE_LABELS[type as AccountType]}</SelectLabel>
      {items.map((a) => (
        <SelectItem key={a.id} value={a.id}>
          {a.name}
          {a.institutionName ? <span className="text-muted-foreground"> · {a.institutionName}</span> : null}
          {a.currency !== "COP" ? <span className="text-muted-foreground"> ({a.currency})</span> : null}
        </SelectItem>
      ))}
    </SelectGroup>
  ));
}

const CARD_PREFIX = "card:";

/**
 * "Pagar con": una cuenta o una tarjeta. Las cuentas de tarjetas de crédito no salen como cuentas (salen como
 * tarjetas). Al elegir una tarjeta se fijan su cuenta y la tarjeta; al elegir una cuenta, la tarjeta queda vacía.
 */
export function PaymentMethodSelect({
  id,
  accounts,
  cards,
  accountId,
  cardId,
  onChange,
  invalid,
}: {
  id?: string;
  accounts: AccountChoice[];
  cards: CardChoice[];
  accountId: string | null | undefined;
  cardId: string | null | undefined;
  onChange: (value: { accountId: string; cardId: string | null }) => void;
  invalid?: boolean;
}) {
  const plain = accounts.filter((a) => a.type !== "CREDIT_CARD");
  const credit = cards.filter((c) => c.kind === "CREDIT");
  const debit = cards.filter((c) => c.kind === "DEBIT");
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const value = cardId ? `${CARD_PREFIX}${cardId}` : (accountId ?? "");
  const cardItem = (c: CardChoice, detail: string | null) => (
    <SelectItem key={c.id} value={`${CARD_PREFIX}${c.id}`}>
      {c.name}
      {c.last4 ? <span className="text-muted-foreground"> •••• {c.last4}</span> : null}
      {detail ? <span className="text-muted-foreground"> · {detail}</span> : null}
    </SelectItem>
  );
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (v.startsWith(CARD_PREFIX)) {
          const card = cards.find((c) => `${CARD_PREFIX}${c.id}` === v);
          if (card) onChange({ accountId: card.accountId, cardId: card.id });
        } else onChange({ accountId: v, cardId: null });
      }}
    >
      <SelectTrigger id={id} className="w-full min-w-0 overflow-hidden" aria-invalid={invalid || undefined}>
        <SelectValue placeholder="Elige una cuenta o tarjeta" />
      </SelectTrigger>
      <SelectContent>
        {credit.length ? (
          <SelectGroup>
            <SelectLabel>Tarjetas de crédito</SelectLabel>
            {credit.map((c) => cardItem(c, null))}
          </SelectGroup>
        ) : null}
        {debit.length ? (
          <SelectGroup>
            <SelectLabel>Tarjetas de débito</SelectLabel>
            {debit.map((c) => cardItem(c, accountName.get(c.accountId) ?? null))}
          </SelectGroup>
        ) : null}
        <AccountItems accounts={plain} />
      </SelectContent>
    </Select>
  );
}

export function CategorySelect({
  id,
  categories,
  kind,
  value,
  onChange,
  allowNone = true,
}: {
  id?: string;
  categories: CategoryChoice[];
  kind: CategoryKind;
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  allowNone?: boolean;
}) {
  const options = categories.filter((c) => c.kind === kind);
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger id={id} className="w-full min-w-0 overflow-hidden">
        <SelectValue placeholder="Sin categoría" />
      </SelectTrigger>
      <SelectContent>
        {allowNone ? <SelectItem value={NONE}>Sin categoría</SelectItem> : null}
        {options.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            <CategoryIcon icon={c.icon} color={c.color} className="size-5 rounded-md" />
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
