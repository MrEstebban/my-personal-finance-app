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
  const groups = Object.entries(
    accounts.reduce<Record<string, AccountChoice[]>>((acc, a) => {
      (acc[a.type] ??= []).push(a);
      return acc;
    }, {}),
  );
  return (
    <Select value={value ?? ""} onValueChange={onChange}>
      <SelectTrigger
        id={id}
        className="w-full min-w-0 overflow-hidden"
        aria-invalid={invalid || undefined}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {groups.map(([type, items]) => (
          <SelectGroup key={type}>
            <SelectLabel>
              {ACCOUNT_TYPE_LABELS[type as AccountType]}
            </SelectLabel>
            {items.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
                {a.institutionName ? (
                  <span className="text-muted-foreground">
                    {" "}
                    · {a.institutionName}
                  </span>
                ) : null}
                {a.currency !== "COP" ? (
                  <span className="text-muted-foreground"> ({a.currency})</span>
                ) : null}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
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
    <Select
      value={value ?? NONE}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
    >
      <SelectTrigger id={id} className="w-full min-w-0 overflow-hidden">
        <SelectValue placeholder="Sin categoría" />
      </SelectTrigger>
      <SelectContent>
        {allowNone ? <SelectItem value={NONE}>Sin categoría</SelectItem> : null}
        {options.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            <CategoryIcon
              icon={c.icon}
              color={c.color}
              className="size-5 rounded-md"
            />
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
