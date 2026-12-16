"use client";

import { useState } from "react";
import { ArrowRight, Bot, CreditCard, Pencil, Repeat, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Amount } from "@/components/amount";
import { ConfirmAction } from "@/components/confirm-action";
import type { AccountChoice, CardChoice, CategoryChoice } from "@/components/forms/entity-selects";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { deleteTransactionAction } from "../actions";
import { accountDelta, TRANSACTION_SOURCE_LABELS, TRANSACTION_TYPE_LABELS } from "../domain/ledger";
import type { TransactionRow } from "../queries";
import { TransactionForm } from "./transaction-form";

const EDITABLE = new Set(["INCOME", "EXPENSE", "TRANSFER"]);

/** Monto con signo desde el punto de vista de la cuenta principal (transferencias neutras). */
function signedAmount(row: TransactionRow): number {
  return row.type === "TRANSFER" ? row.amount : accountDelta(row.type, row.amount);
}

function TypeBadge({ row }: { row: TransactionRow }) {
  const tone =
    row.type === "INCOME" || row.type === "YIELD"
      ? "bg-income/10 text-income"
      : row.type === "EXPENSE" || row.type === "TAX" || row.type === "FEE"
        ? "bg-expense/10 text-expense"
        : "bg-secondary text-secondary-foreground";
  return (
    <Badge variant="outline" className={cn("border-transparent", tone)}>
      {TRANSACTION_TYPE_LABELS[row.type]}
    </Badge>
  );
}

/** Insignia de la tarjeta usada (una de débito no se ve en el nombre de la cuenta). */
function CardBadge({ card }: { card: NonNullable<TransactionRow["card"]> }) {
  const label = card.last4 ? `•••• ${card.last4}` : card.name;
  return (
    <Badge variant="outline" className="shrink-0 gap-1 px-1.5 font-normal" title={`Con la tarjeta ${card.name}`}>
      <CreditCard aria-hidden />
      <span className="sr-only">Tarjeta </span>
      {label}
    </Badge>
  );
}

function AccountCell({ row }: { row: TransactionRow }) {
  return (
    <span className="flex min-w-0 items-center gap-1">
      <span className="truncate">{row.account.name}</span>
      {row.counterpartAccount ? (
        <>
          <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-label="hacia" />
          <span className="truncate">{row.counterpartAccount.name}</span>
        </>
      ) : null}
      {row.card ? <CardBadge card={row.card} /> : null}
    </span>
  );
}

function SourceIcon({ row }: { row: TransactionRow }) {
  if (row.source === "TELEGRAM")
    return <Bot className="size-3.5 text-muted-foreground" aria-label="Registrado por Telegram" />;
  if (row.source === "SYSTEM")
    return <Repeat className="size-3.5 text-muted-foreground" aria-label={TRANSACTION_SOURCE_LABELS.SYSTEM} />;
  return null;
}

export function TransactionsTable({
  rows,
  accounts,
  cards,
  categories,
}: {
  rows: TransactionRow[];
  accounts: AccountChoice[];
  cards: CardChoice[];
  categories: CategoryChoice[];
}) {
  const [editing, setEditing] = useState<TransactionRow | null>(null);

  const actions = (row: TransactionRow) => (
    <div className="flex justify-end gap-0.5">
      {EDITABLE.has(row.type) ? (
        <Button variant="ghost" size="icon-sm" aria-label="Editar" onClick={() => setEditing(row)}>
          <Pencil />
        </Button>
      ) : null}
      {/* Las operaciones de inversión se editan y borran desde Inversiones (valida las ventas). */}
      {row.isTrade ? null : (
        <ConfirmAction
          title="¿Eliminar este movimiento?"
          description="El saldo de las cuentas involucradas se recalculará."
          confirmLabel="Eliminar"
          successMessage="Movimiento eliminado"
          onConfirm={() => deleteTransactionAction({ id: row.id })}
          trigger={
            <Button variant="ghost" size="icon-sm" aria-label="Eliminar" className="text-expense">
              <Trash2 />
            </Button>
          }
        />
      )}
    </div>
  );

  return (
    <>
      {/* Escritorio: tabla */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Fecha</TableHead>
              <TableHead className="w-32">Tipo</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead>Cuenta</TableHead>
              <TableHead>Nota</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="w-20" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="tabular text-muted-foreground">{formatDate(row.date)}</TableCell>
                <TableCell>
                  <TypeBadge row={row} />
                </TableCell>
                <TableCell>
                  {row.category ? (
                    <span className="flex items-center gap-1.5">
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: row.category.color ?? "#a29aa8" }}
                      />
                      {row.category.name}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="max-w-56">
                  <AccountCell row={row} />
                </TableCell>
                <TableCell className="max-w-64">
                  <span className="flex items-center gap-1.5">
                    <SourceIcon row={row} />
                    <span className="truncate">{row.note ?? ""}</span>
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <Amount
                    value={signedAmount(row)}
                    currency={row.account.currency}
                    signed={row.type !== "TRANSFER"}
                    className="font-medium"
                  />
                </TableCell>
                <TableCell>{actions(row)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Celular: lista compacta */}
      <ul className="divide-y md:hidden">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                <SourceIcon row={row} />
                {row.category?.name ?? row.note ?? TRANSACTION_TYPE_LABELS[row.type]}
              </p>
              <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                {formatDate(row.date)} · <AccountCell row={row} />
              </p>
            </div>
            <div className="text-right">
              <Amount
                value={signedAmount(row)}
                currency={row.account.currency}
                signed={row.type !== "TRANSFER"}
                className="text-sm font-semibold"
              />
              <p className="text-[11px] text-muted-foreground">{TRANSACTION_TYPE_LABELS[row.type]}</p>
            </div>
            {actions(row)}
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Editar movimiento</DialogTitle>
          </DialogHeader>
          {editing ? (
            <TransactionForm
              accounts={accounts}
              cards={cards}
              categories={categories}
              initial={{
                id: editing.id,
                type: editing.type as "INCOME" | "EXPENSE" | "TRANSFER",
                amount: editing.amount,
                date: editing.date,
                accountId: editing.account.id,
                categoryId: editing.category?.id ?? null,
                cardId: editing.type === "EXPENSE" ? (editing.card?.id ?? null) : null,
                counterpartAccountId: editing.counterpartAccount?.id,
                counterpartAmount: editing.counterpartAmount,
                note: editing.note,
              }}
              onDone={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
