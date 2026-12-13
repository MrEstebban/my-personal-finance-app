"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import type { z } from "zod";
import type { ActionResult } from "@/lib/action-result";

/**
 * Patrón único de formularios de la app:
 *  - estado local con los valores,
 *  - validación inmediata con el MISMO esquema Zod que usa el servidor,
 *  - llamada a la Server Action y manejo de errores/toasts.
 *
 *   const form = useFormAction(accountInput, createAccountAction, {
 *     initial: { type: "BANK", name: "" },
 *     onSuccess: () => setOpen(false),
 *     successMessage: "Cuenta creada",
 *   });
 *   <form onSubmit={form.submit}> <Input value={form.values.name} onChange={(e) => form.set("name", e.target.value)} />
 */
export function useFormAction<S extends z.ZodType, R>(
  schema: S,
  action: (input: z.input<S>) => Promise<ActionResult<R>>,
  options: {
    initial: Partial<z.input<S>>;
    onSuccess?: (data: R) => void;
    successMessage?: string | ((data: R) => string);
    resetOnSuccess?: boolean;
  },
) {
  type Values = Partial<z.input<S>>;
  const [values, setValues] = useState<Values>(options.initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key as string]) return prev;
      const next = { ...prev };
      delete next[key as string];
      return next;
    });
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".") || "_"] ??= issue.message;
      setErrors(fieldErrors);
      return;
    }
    startTransition(async () => {
      // Se envían los valores crudos: el servidor vuelve a validar y transformar.
      const result = await action(values as z.input<S>);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
        return;
      }
      setErrors({});
      const message =
        typeof options.successMessage === "function" ? options.successMessage(result.data) : options.successMessage;
      if (message) toast.success(message);
      if (options.resetOnSuccess) setValues(options.initial);
      options.onSuccess?.(result.data);
    });
  }

  return { values, set, setValues, errors, pending, submit };
}
