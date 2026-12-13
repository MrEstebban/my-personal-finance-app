"use client";

import { useState, type ReactNode } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ConfirmAction } from "@/components/confirm-action";
import { Field } from "@/components/forms/field";
import { useFormAction } from "@/hooks/use-form-action";
import { deleteInstitutionAction, saveInstitutionAction } from "../actions";
import { institutionInput } from "../schemas";

type Institution = { id: string; name: string; color: string | null; accountCount: number };

export function InstitutionsManager({ institutions }: { institutions: Institution[] }) {
  return (
    <div className="grid gap-3">
      <div>
        <InstitutionDialog
          trigger={
            <Button size="sm">
              <Plus /> Nueva entidad
            </Button>
          }
        />
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {institutions.map((i) => (
          <li key={i.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
            <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: i.color ?? "#a29aa8" }} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{i.name}</span>
            <span className="text-muted-foreground text-xs">
              {i.accountCount} {i.accountCount === 1 ? "producto" : "productos"}
            </span>
            <InstitutionDialog
              initial={i}
              trigger={
                <Button variant="ghost" size="icon-xs" aria-label={`Editar ${i.name}`}>
                  <Pencil />
                </Button>
              }
            />
            <ConfirmAction
              title={`¿Eliminar "${i.name}"?`}
              description="Las cuentas asociadas no se borran; quedarán sin entidad."
              confirmLabel="Eliminar"
              successMessage="Entidad eliminada"
              onConfirm={() => deleteInstitutionAction({ id: i.id })}
              trigger={
                <Button variant="ghost" size="icon-xs" aria-label={`Eliminar ${i.name}`} className="text-expense">
                  <Trash2 />
                </Button>
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function InstitutionDialog({ trigger, initial }: { trigger: ReactNode; initial?: Institution }) {
  const [open, setOpen] = useState(false);
  const form = useFormAction(institutionInput, saveInstitutionAction, {
    initial: { id: initial?.id, name: initial?.name ?? "", color: initial?.color ?? "#8847ba" },
    resetOnSuccess: !initial,
    successMessage: initial ? "Entidad actualizada" : "Entidad creada",
    onSuccess: () => setOpen(false),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar entidad" : "Nueva entidad"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.submit} className="grid gap-4">
          <Field label="Nombre" htmlFor="inst-name" error={form.errors.name}>
            <Input
              id="inst-name"
              placeholder="Ej. Banco de Occidente, Hapi, Interactive Brokers"
              value={form.values.name ?? ""}
              onChange={(e) => form.set("name", e.target.value)}
            />
          </Field>
          <Field label="Color" htmlFor="inst-color" error={form.errors.color}>
            <Input
              id="inst-color"
              type="color"
              className="h-9 w-20 p-1"
              value={form.values.color ?? "#8847ba"}
              onChange={(e) => form.set("color", e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={form.pending}>
            {form.pending ? <Loader2 className="animate-spin" /> : null}
            Guardar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
