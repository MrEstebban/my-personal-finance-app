"use client";

import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Field } from "@/components/forms/field";

/** Día de corte y fecha límite de pago (día fijo del mes o N días después del corte). */
export function CycleFields({
  values,
  set,
  errors,
}: {
  values: Record<string, unknown>;
  set: (key: string, value: unknown) => void;
  errors: Record<string, string>;
}) {
  const fixedDay = values.dueMode === "DAY";
  const number = (value: string) => (value === "" ? undefined : Number(value));
  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <p className="text-sm font-medium">Fechas del extracto</p>
      <Field
        label="Día de corte"
        htmlFor="cy-closing"
        error={errors.closingDay}
        hint="Si el mes no tiene ese día (29–31), el corte es el último día del mes."
      >
        <Input
          id="cy-closing"
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          placeholder="15"
          value={(values.closingDay as number | undefined) ?? ""}
          onChange={(e) => set("closingDay", number(e.target.value))}
        />
      </Field>
      <div className="grid gap-2">
        <p className="text-sm font-medium" id="cy-due-mode">
          Fecha límite de pago
        </p>
        <ToggleGroup
          type="single"
          variant="outline"
          className="w-full"
          aria-labelledby="cy-due-mode"
          value={fixedDay ? "DAY" : "DAYS_AFTER"}
          onValueChange={(mode) => mode && set("dueMode", mode)}
        >
          <ToggleGroupItem value="DAYS_AFTER" className="flex-1">
            Días después del corte
          </ToggleGroupItem>
          <ToggleGroupItem value="DAY" className="flex-1">
            Día fijo del mes
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <Field
        label={fixedDay ? "Día del mes" : "Días después del corte"}
        htmlFor="cy-due"
        error={errors.dueValue}
        hint={
          fixedDay
            ? "El primer día con ese número después del corte (puede caer el mes siguiente)."
            : "Como lo dice tu extracto, p. ej. 15 días."
        }
      >
        <Input
          id="cy-due"
          type="number"
          inputMode="numeric"
          min={1}
          max={fixedDay ? 31 : 60}
          placeholder={fixedDay ? "5" : "15"}
          value={(values.dueValue as number | undefined) ?? ""}
          onChange={(e) => set("dueValue", number(e.target.value))}
        />
      </Field>
    </div>
  );
}
