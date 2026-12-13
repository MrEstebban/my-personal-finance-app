import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Configuración" };

// Temporal: los componentes ya existen (contraseña, 2FA, sesiones, entidades, categorías); falta la página (Fase 8).
export default function SettingsPage() {
  return (
    <ComingSoon
      title="Configuración"
      description="Seguridad, entidades, categorías y bot de Telegram."
      phase="Fase 8"
      icon={Settings}
      features={[
        "Cambiar contraseña y activar la verificación en dos pasos (Google Authenticator)",
        "Sesiones activas e intentos de inicio de sesión",
        "Entidades financieras y categorías",
        "Vincular el bot de Telegram y movimientos recurrentes",
      ]}
    />
  );
}
