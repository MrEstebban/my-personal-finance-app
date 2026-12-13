"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type InstitutionChoice = { id: string; name: string; color: string | null };

const NONE = "__none__";

export function InstitutionSelect({
  id,
  institutions,
  value,
  onChange,
}: {
  id?: string;
  institutions: InstitutionChoice[];
  value: string | null | undefined;
  onChange: (id: string | null) => void;
}) {
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Sin entidad" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Sin entidad</SelectItem>
        {institutions.map((i) => (
          <SelectItem key={i.id} value={i.id}>
            <span className="size-2.5 rounded-full" style={{ backgroundColor: i.color ?? "#a29aa8" }} />
            {i.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
