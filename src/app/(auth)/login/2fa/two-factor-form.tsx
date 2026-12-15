"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { verifyTwoFactorAction } from "@/modules/auth/actions";

export function TwoFactorForm() {
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(value: string) {
    setError(null);
    startTransition(async () => {
      const result = await verifyTwoFactorAction({ code: value });
      if (result && !result.ok) {
        setError(result.error);
        setCode("");
      }
    });
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit(code);
      }}
    >
      {useRecovery ? (
        <Input
          aria-label="Código de recuperación"
          placeholder="XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
        />
      ) : (
        <InputOTP
          maxLength={6}
          value={code}
          onChange={(value) => {
            setCode(value);
            if (value.length === 6) submit(value);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          aria-label="Código de verificación"
          containerClassName="justify-center"
        >
          <InputOTPGroup>
            {Array.from({ length: 6 }, (_, i) => (
              <InputOTPSlot key={i} index={i} className="size-11 text-lg" />
            ))}
          </InputOTPGroup>
        </InputOTP>
      )}
      {error ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending || code.length < 6}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        Verificar
      </Button>
      <div className="flex justify-between text-sm">
        <button
          type="button"
          className="text-primary hover:underline"
          onClick={() => {
            setUseRecovery(!useRecovery);
            setCode("");
            setError(null);
          }}
        >
          {useRecovery ? "Usar código de la app" : "Usar código de recuperación"}
        </button>
        <Link href="/login" className="text-muted-foreground hover:underline">
          Volver
        </Link>
      </div>
    </form>
  );
}
