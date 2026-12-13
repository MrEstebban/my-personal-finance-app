import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getPreAuthUserId } from "@/modules/auth/session";
import { TwoFactorForm } from "./two-factor-form";

export const metadata: Metadata = { title: "Verificación en dos pasos" };

export default async function TwoFactorPage() {
  if (!(await getPreAuthUserId())) redirect("/login?expired=1");

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Verificación en dos pasos</h1>
        <p className="text-muted-foreground text-sm">
          Escribe el código de 6 dígitos de Google Authenticator (o un código de recuperación).
        </p>
      </div>
      <TwoFactorForm />
    </div>
  );
}
