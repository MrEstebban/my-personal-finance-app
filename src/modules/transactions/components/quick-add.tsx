"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AccountChoice, CardChoice, CategoryChoice } from "@/components/forms/entity-selects";
import { TransactionForm } from "./transaction-form";

/**
 * Registro rápido disponible en toda la app: botón en el encabezado (escritorio)
 * y botón flotante sobre la barra inferior (celular).
 */
export function QuickAdd({
  accounts,
  cards,
  categories,
  defaultAccountId,
}: {
  accounts: AccountChoice[];
  cards: CardChoice[];
  categories: CategoryChoice[];
  defaultAccountId: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)} className="hidden lg:inline-flex" size="lg">
        <Plus /> Registrar
      </Button>
      <button
        type="button"
        aria-label="Registrar movimiento"
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-40 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 lg:hidden"
      >
        <Plus className="size-6" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Registrar movimiento</DialogTitle>
            <DialogDescription>Ingreso, gasto o transferencia entre tus cuentas.</DialogDescription>
          </DialogHeader>
          {accounts.length ? (
            <TransactionForm
              accounts={accounts}
              cards={cards}
              categories={categories}
              defaultAccountId={defaultAccountId}
              onDone={() => setOpen(false)}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Primero crea una cuenta en la sección <strong>Cuentas</strong>.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
