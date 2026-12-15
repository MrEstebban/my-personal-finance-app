"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { AccountChoice } from "@/components/forms/entity-selects";
import type { InstitutionChoice } from "@/components/forms/institution-select";
import { todayIso } from "@/lib/dates";
import type { CdtSummary } from "../queries";
import { RenewCdtForm } from "./cdt-form-dialog";

/**
 * Renovar un CDT liquidado. `autoOpen` lo abre al llegar desde "Liquidar" con
 * la opción de renovar (`/cdts?renovar=<id>`); al cerrarlo se limpia la URL.
 */
export function RenewCdtDialog({
  cdt,
  institutions,
  accounts,
  autoOpen = false,
  trigger,
}: {
  cdt: CdtSummary;
  institutions: InstitutionChoice[];
  accounts: AccountChoice[];
  autoOpen?: boolean;
  trigger: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(autoOpen);
  const [prevAutoOpen, setPrevAutoOpen] = useState(autoOpen);
  if (autoOpen !== prevAutoOpen) {
    setPrevAutoOpen(autoOpen);
    if (autoOpen) setOpen(true);
  }
  const change = (next: boolean) => {
    setOpen(next);
    if (!next && autoOpen) router.replace("/cdts", { scroll: false });
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Renovar {cdt.name}</DialogTitle>
          <DialogDescription>
            El CDT anterior ya está liquidado. El nuevo se abre con el dinero recibido; ajusta el monto, el plazo o la
            tasa si cambiaron.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <RenewCdtForm
            institutions={institutions}
            accounts={accounts}
            defaults={{
              previousCdtId: cdt.id,
              institutionId: cdt.institution?.id ?? "",
              principal: cdt.liquidation?.received || cdt.principal,
              startDate: cdt.liquidatedAt ?? todayIso(),
              termDays: cdt.termDays,
              rateEa: cdt.rateEa,
              interestPayment: cdt.interestPayment,
              withholdingPct: cdt.withholdingPct,
              autoRenew: cdt.autoRenew,
              fundingAccountId: cdt.liquidation?.destination?.id ?? null,
            }}
            onDone={() => change(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
