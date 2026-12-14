"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type InstitutionChoice = {
  id: string;
  name: string;
  color: string | null;
};

const NONE = "__none__";

export function InstitutionSelect({
  id,
  institutions,
  value,
  onChange,
  allowNone = true,
  invalid,
}: {
  id?: string;
  institutions: InstitutionChoice[];
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  /** false cuando la entidad es obligatoria (ej. CDTs). */
  allowNone?: boolean;
  invalid?: boolean;
}) {
  return (
    <Select
      value={value ?? (allowNone ? NONE : "")}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
    >
      <SelectTrigger
        id={id}
        className="w-full min-w-0 overflow-hidden"
        aria-invalid={invalid || undefined}
      >
        <SelectValue
          placeholder={allowNone ? "Sin entidad" : "Elige la entidad"}
        />
      </SelectTrigger>
      <SelectContent>
        {allowNone ? <SelectItem value={NONE}>Sin entidad</SelectItem> : null}
        {institutions.map((i) => (
          <SelectItem key={i.id} value={i.id}>
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: i.color ?? "#a29aa8" }}
            />
            {i.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
