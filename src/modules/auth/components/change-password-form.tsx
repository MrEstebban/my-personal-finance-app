"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { useFormAction } from "@/hooks/use-form-action";
import { changePasswordAction } from "../actions";
import { changePasswordInput } from "../schemas";

export function ChangePasswordForm() {
  const form = useFormAction(changePasswordInput, changePasswordAction, {
    initial: { currentPassword: "", newPassword: "", confirmPassword: "" },
    resetOnSuccess: true,
    successMessage: "Contraseña actualizada. Se cerraron tus otras sesiones.",
  });
  const v = form.values;

  return (
    <form onSubmit={form.submit} className="grid max-w-md gap-4">
      <Field label="Contraseña actual" htmlFor="pw-current" error={form.errors.currentPassword}>
        <Input
          id="pw-current"
          type="password"
          autoComplete="current-password"
          value={v.currentPassword ?? ""}
          onChange={(e) => form.set("currentPassword", e.target.value)}
        />
      </Field>
      <Field
        label="Nueva contraseña"
        htmlFor="pw-new"
        error={form.errors.newPassword}
        hint="Mínimo 10 caracteres. Una frase larga es más segura."
      >
        <Input
          id="pw-new"
          type="password"
          autoComplete="new-password"
          value={v.newPassword ?? ""}
          onChange={(e) => form.set("newPassword", e.target.value)}
        />
      </Field>
      <Field label="Confirmar nueva contraseña" htmlFor="pw-confirm" error={form.errors.confirmPassword}>
        <Input
          id="pw-confirm"
          type="password"
          autoComplete="new-password"
          value={v.confirmPassword ?? ""}
          onChange={(e) => form.set("confirmPassword", e.target.value)}
        />
      </Field>
      <Button type="submit" disabled={form.pending} className="w-fit">
        {form.pending ? <Loader2 className="animate-spin" /> : null}
        Cambiar contraseña
      </Button>
    </form>
  );
}
