"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setLoanReminderDaysAction } from "../actions";
import { LOAN_REMINDER_DAY_OPTIONS } from "../domain/reminders";

const OFF = "0";

/**
 * Recordatorios de cobro y de pago de los préstamos por Telegram: N días antes de una cuota o de la fecha esperada, el
 * mismo día y un aviso si pasa sin cubrirse. "No enviar" los apaga todos.
 */
export function LoanReminderForm({ currentDays, hasTelegram }: { currentDays: number | null; hasTelegram: boolean }) {
  const current = currentDays === null ? OFF : String(currentDays);
  const [value, setValue] = useState(current);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="grid max-w-md gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await setLoanReminderDaysAction({ days: Number(value) });
          if (r.ok) toast.success(value === OFF ? "Recordatorios apagados" : "Recordatorios actualizados");
          else toast.error(r.error);
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="pref-loan-reminders">Avisarme</Label>
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger id="pref-loan-reminders" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LOAN_REMINDER_DAY_OPTIONS.map((days) => (
              <SelectItem key={days} value={String(days)}>
                {days === 1 ? "1 día antes" : `${days} días antes`} de cada cobro o pago
              </SelectItem>
            ))}
            <SelectItem value={OFF}>No enviar recordatorios</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {value === OFF
            ? "No te llegará ningún aviso de cobro ni de pago de préstamos."
            : "También el mismo día y, si pasa sin cubrirse, un aviso al día siguiente."}
          {hasTelegram ? null : " Vincula Telegram (pestaña Telegram) para recibirlos."}
        </p>
      </div>
      <div>
        <Button type="submit" disabled={pending || value === current}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Guardar
        </Button>
      </div>
    </form>
  );
}
