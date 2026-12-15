"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { loginAction } from "@/modules/auth/actions";

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="grid gap-4"
      // Sin la validación nativa ("Completa este campo"): mensajes propios bajo cada campo, como en el resto de la app.
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const username = String(data.get("username") ?? "");
        const password = String(data.get("password") ?? "");
        const missing = {
          username: username.trim() ? undefined : "Ingresa tu usuario",
          password: password ? undefined : "Ingresa tu contraseña",
        };
        setFieldErrors(missing);
        setError(null);
        if (missing.username || missing.password) return;
        startTransition(async () => {
          // Si el login es correcto, la acción redirige (no retorna).
          const result = await loginAction({ username, password });
          if (result && !result.ok) setError(result.error);
        });
      }}
    >
      <Field label="Usuario" htmlFor="username" error={fieldErrors.username}>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          required
          autoFocus
          aria-invalid={Boolean(fieldErrors.username) || undefined}
        />
      </Field>
      <Field label="Contraseña" htmlFor="password" error={fieldErrors.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={Boolean(fieldErrors.password) || undefined}
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        Entrar
      </Button>
    </form>
  );
}
