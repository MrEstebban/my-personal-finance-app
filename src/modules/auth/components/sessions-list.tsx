"use client";

import { Monitor, Smartphone, XCircle, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/confirm-action";
import { revokeSessionAction } from "../actions";
import type { SecurityOverview } from "../queries";

function describeAgent(ua: string | null): string {
  if (!ua) return "Dispositivo desconocido";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Navegador";
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} en ${os}` : browser;
}

const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(
    new Date(iso),
  );

export function SessionsList({
  sessions,
  currentSessionId,
}: {
  sessions: SecurityOverview["sessions"];
  currentSessionId: string;
}) {
  return (
    <ul className="divide-y">
      {sessions.map((s) => {
        const mobile = /iPhone|Android|Mobile/.test(s.userAgent ?? "");
        const Icon = mobile ? Smartphone : Monitor;
        const current = s.id === currentSessionId;
        return (
          <li key={s.id} className="flex items-center gap-3 py-3">
            <Icon className="size-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                {describeAgent(s.userAgent)}
                {current ? <Badge variant="secondary">Esta sesión</Badge> : null}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {s.ip ?? "IP desconocida"} · última actividad {dateTime(s.lastSeenAt)}
              </p>
            </div>
            {!current ? (
              <ConfirmAction
                title="¿Cerrar esta sesión?"
                description="Ese dispositivo tendrá que iniciar sesión de nuevo."
                confirmLabel="Cerrar sesión"
                successMessage="Sesión cerrada"
                onConfirm={() => revokeSessionAction({ sessionId: s.id })}
                trigger={
                  <Button variant="ghost" size="sm">
                    Cerrar
                  </Button>
                }
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function LoginAttempts({ attempts }: { attempts: SecurityOverview["attempts"] }) {
  if (!attempts.length) return <p className="text-sm text-muted-foreground">Sin registros.</p>;
  return (
    <ul className="grid gap-2 text-sm">
      {attempts.map((a) => (
        <li key={a.id} className="flex items-center gap-2">
          {a.success ? (
            <CheckCircle2 className="size-4 text-income" aria-label="Exitoso" />
          ) : (
            <XCircle className="size-4 text-expense" aria-label="Fallido" />
          )}
          <span>{a.success ? "Inicio de sesión" : "Intento fallido"}</span>
          <span className="text-muted-foreground">
            · {dateTime(a.createdAt)} · {a.ip ?? "IP desconocida"}
          </span>
        </li>
      ))}
    </ul>
  );
}
