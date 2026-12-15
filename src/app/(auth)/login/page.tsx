import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/modules/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/resumen");
  const { expired } = await searchParams;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Iniciar sesión</h1>
        <p className="text-sm text-muted-foreground">Ingresa con tu usuario y contraseña.</p>
      </div>
      {expired ? (
        <p className="rounded-lg bg-secondary px-3 py-2 text-sm">Tu verificación expiró. Ingresa de nuevo.</p>
      ) : null}
      <LoginForm />
    </div>
  );
}
