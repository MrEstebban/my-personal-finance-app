"use client";

import { useState, type ReactNode } from "react";
import { Archive, ArchiveRestore, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CATEGORY_ICON_LABELS, CATEGORY_ICONS, CategoryIcon } from "@/components/category-icon";
import { Field } from "@/components/forms/field";
import { useFormAction } from "@/hooks/use-form-action";
import { cn } from "@/lib/utils";
import { archiveCategoryAction, saveCategoryAction } from "../actions";
import { categoryInput } from "../schemas";

type Category = {
  id: string;
  kind: "INCOME" | "EXPENSE";
  name: string;
  icon: string | null;
  color: string | null;
  keywords: string[];
  archived: boolean;
};

export function CategoriesManager({ categories }: { categories: Category[] }) {
  return (
    <Tabs defaultValue="EXPENSE">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList>
          <TabsTrigger value="EXPENSE">Gastos</TabsTrigger>
          <TabsTrigger value="INCOME">Ingresos</TabsTrigger>
        </TabsList>
      </div>
      {(["EXPENSE", "INCOME"] as const).map((kind) => (
        <TabsContent key={kind} value={kind} className="mt-3 grid gap-3">
          <div>
            <CategoryDialog
              kind={kind}
              trigger={
                <Button size="sm">
                  <Plus /> Nueva categoría
                </Button>
              }
            />
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {categories
              .filter((c) => c.kind === kind)
              .map((c) => (
                <li
                  key={c.id}
                  className={cn("flex items-center gap-3 rounded-lg border px-3 py-2", c.archived && "opacity-50")}
                >
                  <CategoryIcon icon={c.icon} color={c.color} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.name}</p>
                    {c.keywords.length ? (
                      <p className="truncate text-xs text-muted-foreground">{c.keywords.join(", ")}</p>
                    ) : null}
                  </div>
                  <CategoryDialog
                    kind={kind}
                    initial={c}
                    trigger={
                      <Button variant="ghost" size="icon-xs" aria-label={`Editar ${c.name}`}>
                        <Pencil />
                      </Button>
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={c.archived ? `Restaurar ${c.name}` : `Archivar ${c.name}`}
                    onClick={async () => {
                      const r = await archiveCategoryAction({ id: c.id, archived: !c.archived });
                      if (r.ok) toast.success(c.archived ? "Categoría restaurada" : "Categoría archivada");
                      else toast.error(r.error);
                    }}
                  >
                    {c.archived ? <ArchiveRestore /> : <Archive />}
                  </Button>
                </li>
              ))}
          </ul>
        </TabsContent>
      ))}
    </Tabs>
  );
}

function CategoryDialog({
  kind,
  trigger,
  initial,
}: {
  kind: "INCOME" | "EXPENSE";
  trigger: ReactNode;
  initial?: Category;
}) {
  const [open, setOpen] = useState(false);
  const form = useFormAction(categoryInput, saveCategoryAction, {
    initial: {
      id: initial?.id,
      kind,
      name: initial?.name ?? "",
      icon: initial?.icon ?? "tag",
      color: initial?.color ?? "#8847ba",
      keywords: initial?.keywords.join(", ") ?? "",
    },
    resetOnSuccess: !initial,
    successMessage: initial ? "Categoría actualizada" : "Categoría creada",
    onSuccess: () => setOpen(false),
  });
  const v = form.values;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {initial ? "Editar categoría" : `Nueva categoría de ${kind === "INCOME" ? "ingreso" : "gasto"}`}
          </DialogTitle>
          <DialogDescription>
            Las palabras clave ayudan al bot de Telegram a elegir la categoría solo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.submit} className="grid gap-4">
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <Field label="Nombre" htmlFor="cat-name" error={form.errors.name}>
              <Input id="cat-name" value={v.name ?? ""} onChange={(e) => form.set("name", e.target.value)} />
            </Field>
            <Field label="Color" htmlFor="cat-color">
              <Input
                id="cat-color"
                type="color"
                className="h-9 w-16 p-1"
                value={v.color ?? "#8847ba"}
                onChange={(e) => form.set("color", e.target.value)}
              />
            </Field>
          </div>
          <Field label="Ícono">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ícono">
              {Object.keys(CATEGORY_ICONS).map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-label={CATEGORY_ICON_LABELS[name] ?? name}
                  title={CATEGORY_ICON_LABELS[name] ?? name}
                  aria-pressed={v.icon === name}
                  onClick={() => form.set("icon", name)}
                  className={cn("rounded-lg p-0.5 ring-offset-2", v.icon === name && "ring-2 ring-primary")}
                >
                  <CategoryIcon icon={name} color={v.color} />
                </button>
              ))}
            </div>
          </Field>
          <Field
            label="Palabras clave (separadas por coma)"
            htmlFor="cat-keywords"
            hint="Ej. almuerzo, rappi, restaurante"
          >
            <Input
              id="cat-keywords"
              value={(v.keywords as string | undefined) ?? ""}
              onChange={(e) => form.set("keywords", e.target.value)}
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
