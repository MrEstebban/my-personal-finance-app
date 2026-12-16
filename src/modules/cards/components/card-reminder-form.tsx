"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setCardReminderDaysAction } from "../actions";
import { CARD_REMINDER_DAY_OPTIONS } from "../domain/reminders";

const OFF = "0";

/**
 * Recordatorios de pago de las tarjetas por Telegram: N días antes de la fecha límite, el mismo día y un aviso si
 * vence sin cubrir el mínimo. "No enviar" los apaga todos.
 */
export function CardReminderForm({ currentDays, hasTelegram }: { currentDays: number | null; hasTelegram: boolean }) {
  const current = currentDays === null ? OFF : String(currentDays);
  const [value, setValue] = useState(current);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="grid max-w-md gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await setCardReminderDaysAction({ days: Number(value) });
          if (r.ok) toast.success(value === OFF ? "Recordatorios apagados" : "Recordatorios actualizados");
          else toast.error(r.error);
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="pref-card-reminders">Avisarme</Label>
        <Select value={value} onValueChange={setValue}>
          <SelectTrigger id="pref-card-reminders" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CARD_REMINDER_DAY_OPTIONS.map((days) => (
              <SelectItem key={days} value={String(days)}>
                {days === 1 ? "1 día antes" : `${days} días antes`} de la fecha límite
              </SelectItem>
            ))}
            <SelectItem value={OFF}>No enviar recordatorios</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {value === OFF
            ? "No te llegará ningún aviso de pago de tarjetas."
            : "También el mismo día y, si vence sin cubrir el mínimo, un aviso al día siguiente."}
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
