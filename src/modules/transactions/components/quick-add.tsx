"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AccountChoice, CategoryChoice } from "@/components/forms/entity-selects";
import { TransactionForm } from "./transaction-form";

/**
 * Registro rápido disponible en toda la app: botón en el encabezado (escritorio)
 * y botón flotante sobre la barra inferior (celular).
 */
export function QuickAdd({
  accounts,
  categories,
  defaultAccountId,
}: {
  accounts: AccountChoice[];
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
        className="bg-primary text-primary-foreground fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-40 grid size-14 place-items-center rounded-full shadow-lg shadow-primary/30 lg:hidden"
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
              categories={categories}
              defaultAccountId={defaultAccountId}
              onDone={() => setOpen(false)}
            />
          ) : (
            <p className="text-muted-foreground text-sm">
              Primero crea una cuenta en la sección <strong>Cuentas</strong>.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
