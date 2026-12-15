"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Copy, KeyRound, Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Field } from "@/components/forms/field";
import { useFormAction } from "@/hooks/use-form-action";
import {
  confirmTotpSetupAction,
  disableTotpAction,
  regenerateRecoveryCodesAction,
  startTotpSetupAction,
} from "../actions";
import { passwordAndCodeInput, passwordInput } from "../schemas";

/** Activa / desactiva la verificación en dos pasos (Google Authenticator, Authy, 1Password…). */
export function TwoFactorSettings({ enabled, recoveryCodesLeft }: { enabled: boolean; recoveryCodesLeft: number }) {
  // Los códigos recién generados viven aquí (no en EnableTwoFactor): al activar 2FA la acción
  // revalida la página, `enabled` pasa a true y EnableTwoFactor se desmonta. Solo se muestran una vez.
  const [freshCodes, setFreshCodes] = useState<string[] | null>(null);

  if (freshCodes) return <RecoveryCodes codes={freshCodes} onDone={() => setFreshCodes(null)} />;
  if (!enabled) return <EnableTwoFactor onEnabled={setFreshCodes} />;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Badge className="border-transparent bg-income/10 text-income">
          <ShieldCheck /> Activa
        </Badge>
        <span className="text-sm text-muted-foreground">
          Códigos de recuperación disponibles: {recoveryCodesLeft} de 10
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <PasswordAndCodeDialog
          title="Generar nuevos códigos de recuperación"
          description="Los códigos anteriores dejarán de funcionar."
          trigger={
            <Button variant="outline">
              <KeyRound /> Nuevos códigos de recuperación
            </Button>
          }
          kind="regenerate"
        />
        <PasswordAndCodeDialog
          title="Desactivar verificación en dos pasos"
          description="Tu cuenta quedará protegida solo con la contraseña. No es recomendable."
          trigger={
            <Button variant="destructive">
              <ShieldOff /> Desactivar
            </Button>
          }
          kind="disable"
        />
      </div>
    </div>
  );
}

function EnableTwoFactor({ onEnabled }: { onEnabled: (recoveryCodes: string[]) => void }) {
  const [step, setStep] = useState<"idle" | "scan">("idle");
  const [setup, setSetup] = useState<{ qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [pending, startTransition] = useTransition();
  // Paso 1: confirmar la contraseña antes de generar el QR.
  const start = useFormAction(passwordInput, startTotpSetupAction, {
    initial: { password: "" },
    onSuccess: (data) => {
      setSetup(data);
      setStep("scan");
    },
  });

  if (step === "scan" && setup) {
    return (
      <div className="grid max-w-lg gap-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Abre Google Authenticator (o Authy, 1Password…) y toca “+” → “Escanear código QR”.</li>
          <li>Escanea este código. Si no puedes, ingresa la clave manualmente.</li>
          <li>Escribe el código de 6 dígitos que aparece en la app.</li>
        </ol>
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL generada en el servidor */}
          <img
            src={setup.qr}
            alt="Código QR para Google Authenticator"
            className="size-44 rounded-lg border bg-white p-1"
          />
          <div className="grid gap-2 text-sm">
            <span className="text-muted-foreground">Clave manual:</span>
            <code className="rounded bg-muted px-2 py-1 font-mono text-xs break-all">{setup.secret}</code>
          </div>
        </div>
        <InputOTP maxLength={6} value={code} onChange={setCode} inputMode="numeric" aria-label="Código de verificación">
          <InputOTPGroup>
            {Array.from({ length: 6 }, (_, i) => (
              <InputOTPSlot key={i} index={i} className="size-10" />
            ))}
          </InputOTPGroup>
        </InputOTP>
        <div className="flex gap-2">
          <Button
            disabled={pending || code.length !== 6}
            onClick={() =>
              startTransition(async () => {
                const result = await confirmTotpSetupAction({ code });
                if (!result.ok) {
                  toast.error(result.error);
                  setCode("");
                  return;
                }
                toast.success("Verificación en dos pasos activada");
                onEnabled(result.data.recoveryCodes);
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            Activar
          </Button>
          <Button variant="ghost" onClick={() => setStep("idle")}>
            Cancelar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <p className="max-w-xl text-sm text-muted-foreground">
        Además de tu contraseña, te pediremos un código que cambia cada 30 segundos en tu celular. Si alguien descubre
        tu contraseña, igual no podrá entrar.
      </p>
      <form onSubmit={start.submit} className="grid max-w-sm gap-3">
        <Field
          label="Tu contraseña"
          htmlFor="totp-password"
          error={start.errors.password}
          hint="La pedimos para confirmar que eres tú antes de mostrar el código QR."
        >
          <Input
            id="totp-password"
            type="password"
            autoComplete="current-password"
            value={start.values.password ?? ""}
            onChange={(e) => start.set("password", e.target.value)}
          />
        </Field>
        <Button type="submit" className="w-fit" disabled={start.pending}>
          {start.pending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
          Activar verificación en dos pasos
        </Button>
      </form>
    </div>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <div className="grid max-w-lg gap-3">
      <p className="flex items-center gap-2 font-medium">
        <CheckCircle2 className="size-5 text-income" /> Guarda tus códigos de recuperación
      </p>
      <p className="text-sm text-muted-foreground">
        Si pierdes el celular, cada código te deja entrar una vez. Guárdalos en un lugar seguro (gestor de contraseñas).
        No se volverán a mostrar.
      </p>
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-4 font-mono text-sm">
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(codes.join("\n"));
            toast.success("Códigos copiados");
          }}
        >
          <Copy /> Copiar
        </Button>
        <Button onClick={onDone}>Ya los guardé</Button>
      </div>
    </div>
  );
}

function PasswordAndCodeDialog({
  title,
  description,
  trigger,
  kind,
}: {
  title: string;
  description: string;
  trigger: React.ReactNode;
  kind: "disable" | "regenerate";
}) {
  const [open, setOpen] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const form = useFormAction<typeof passwordAndCodeInput, unknown>(
    passwordAndCodeInput,
    kind === "disable" ? disableTotpAction : regenerateRecoveryCodesAction,
    {
      initial: { password: "", code: "" },
      successMessage: kind === "disable" ? "Verificación en dos pasos desactivada" : "Códigos regenerados",
      onSuccess: (data) => {
        if (kind === "regenerate") setCodes((data as { recoveryCodes: string[] }).recoveryCodes);
        else setOpen(false);
      },
    },
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setCodes(null);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {codes ? (
          <RecoveryCodes codes={codes} onDone={() => setOpen(false)} />
        ) : (
          <form onSubmit={form.submit} className="grid gap-4">
            <Field label="Contraseña" htmlFor="pc-password" error={form.errors.password}>
              <Input
                id="pc-password"
                type="password"
                autoComplete="current-password"
                value={form.values.password ?? ""}
                onChange={(e) => form.set("password", e.target.value)}
              />
            </Field>
            <Field label="Código de Google Authenticator" htmlFor="pc-code" error={form.errors.code}>
              <Input
                id="pc-code"
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                value={form.values.code ?? ""}
                onChange={(e) => form.set("code", e.target.value.replace(/\D/g, ""))}
              />
            </Field>
            <Button type="submit" variant={kind === "disable" ? "destructive" : "default"} disabled={form.pending}>
              {form.pending ? <Loader2 className="animate-spin" /> : null}
              Confirmar
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
