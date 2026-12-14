"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  AccountSelect,
  type AccountChoice,
} from "@/components/forms/entity-selects";
import { setDefaultAccountAction } from "../actions";

/**
 * Cuenta que viene elegida al registrar un movimiento (web y bot de Telegram).
 * Solo bancos, billeteras y efectivo activos (la lista ya viene filtrada).
 */
export function DefaultAccountForm({
  accounts,
  currentId,
}: {
  accounts: AccountChoice[];
  currentId: string | null;
}) {
  const [value, setValue] = useState(currentId ?? "");
  const [pending, startTransition] = useTransition();

  if (!accounts.length) {
    return (
      <p className="text-muted-foreground text-sm">
        Crea primero una cuenta de banco, billetera o efectivo en Cuentas.
      </p>
    );
  }

  return (
    <form
      className="grid max-w-md gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await setDefaultAccountAction({ id: value });
          if (r.ok) toast.success("Cuenta predeterminada actualizada");
          else toast.error(r.error);
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="pref-default-account">Cuenta predeterminada</Label>
        <AccountSelect
          id="pref-default-account"
          accounts={accounts}
          value={value}
          onChange={setValue}
        />
      </div>
      <div>
        <Button
          type="submit"
          disabled={pending || !value || value === currentId}
        >
          {pending ? <Loader2 className="animate-spin" /> : null}
          Guardar
        </Button>
      </div>
    </form>
  );
}
