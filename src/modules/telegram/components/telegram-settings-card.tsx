"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  MessageCircle,
  RefreshCw,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/confirm-action";
import { formatDate } from "@/lib/dates";
import {
  generateTelegramLinkCodeAction,
  unlinkTelegramChatAction,
} from "../actions";
import type { TelegramLinkRow } from "../queries";

const EXAMPLES = [
  ["g 25k almuerzo", "Gasto de $ 25.000 en la cuenta predeterminada"],
  ["gasto 18.500 uber #transporte @nequi", "Con categoría (#) y cuenta (@)"],
  ["i 1,5M freelance ayer", "Ingreso de $ 1.500.000 con fecha de ayer"],
  [
    "/saldo  ·  /resumen  ·  /ultimos",
    "Saldos, el mes y los últimos movimientos",
  ],
  ["/deshacer", "Borra el último movimiento registrado por chat"],
] as const;

function useCountdown(expiresAt: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  if (!expiresAt) return null;
  return Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 1000));
}

/** Vincular el bot de Telegram: generar código, chats vinculados y cómo usarlo. */
export function TelegramSettingsCard({
  configured,
  webhookSecretConfigured,
  botUsername,
  links,
}: {
  /** Hay TELEGRAM_BOT_TOKEN. */
  configured: boolean;
  webhookSecretConfigured: boolean;
  botUsername: string | null;
  links: TelegramLinkRow[];
}) {
  const router = useRouter();
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();
  const [refreshing, startRefresh] = useTransition();
  const secondsLeft = useCountdown(code?.expiresAt ?? null);
  const expired = secondsLeft === 0;

  if (!configured) {
    return (
      <div className="grid gap-3 text-sm">
        <p>El bot de Telegram aún no está configurado. Para activarlo:</p>
        <ol className="text-muted-foreground list-inside list-decimal space-y-1">
          <li>
            En Telegram, abre{" "}
            <strong className="text-foreground">@BotFather</strong>, envía{" "}
            <code>/newbot</code> y copia el token.
          </li>
          <li>
            Ponlo en <code>TELEGRAM_BOT_TOKEN</code> (en <code>.env</code> en tu
            computador, o en las variables de Vercel).
          </li>
          <li>
            En local: corre <code>npm run bot:dev</code>. En producción:{" "}
            <code>npm run telegram:set-webhook</code> (ver docs/DEPLOYMENT.md).
          </li>
          <li>Vuelve aquí para vincular tu chat.</li>
        </ol>
      </div>
    );
  }

  const generate = () =>
    startTransition(async () => {
      const r = await generateTelegramLinkCodeAction({});
      if (r.ok) setCode(r.data);
      else toast.error(r.error);
    });

  const command = code ? `/vincular ${code.code}` : "";
  const deepLink =
    code && botUsername
      ? `https://t.me/${botUsername}?start=${code.code}`
      : null;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <MessageCircle className="text-muted-foreground size-5" aria-hidden />
        {botUsername ? (
          <>
            <span>
              Bot: <strong>@{botUsername}</strong>
            </span>
            <Button asChild size="sm" variant="outline">
              <a
                href={`https://t.me/${botUsername}`}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink /> Abrir en Telegram
              </a>
            </Button>
          </>
        ) : (
          <span className="text-muted-foreground">
            Bot configurado (no se pudo consultar su nombre a Telegram en este
            momento).
          </span>
        )}
        {!webhookSecretConfigured ? (
          <span className="text-muted-foreground text-xs">
            Sin <code>TELEGRAM_WEBHOOK_SECRET</code>: funciona con{" "}
            <code>npm run bot:dev</code>, pero en producción el webhook lo
            necesita.
          </span>
        ) : null}
      </div>

      <section className="grid gap-3" aria-labelledby="tg-link">
        <h3 id="tg-link" className="text-sm font-medium">
          Vincular un chat
        </h3>
        {code && !expired ? (
          <div className="bg-accent/40 grid gap-3 rounded-xl border p-4">
            <p className="text-muted-foreground text-xs">
              Código de un solo uso:
            </p>
            <p
              className="font-mono text-3xl font-semibold tracking-[0.3em]"
              aria-live="polite"
            >
              {code.code}
            </p>
            <div className="flex flex-wrap gap-2">
              {deepLink ? (
                <Button asChild size="sm">
                  <a href={deepLink} target="_blank" rel="noreferrer">
                    <ExternalLink /> Abrir el bot y vincular
                  </a>
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(command);
                    toast.success("Copiado");
                  } catch {
                    toast.error("No se pudo copiar; escríbelo a mano");
                  }
                }}
              >
                <Copy /> Copiar <code>{command}</code>
              </Button>
            </div>
            <p className="text-muted-foreground text-xs">
              {deepLink
                ? "Toca “Abrir el bot y vincular” y luego “Iniciar”, o envíale "
                : "Envíale al bot "}
              <code>{command}</code>. Vence en{" "}
              {Math.floor((secondsLeft ?? 0) / 60)}:
              {String((secondsLeft ?? 0) % 60).padStart(2, "0")}.
            </p>
            <div>
              <Button
                size="sm"
                variant="ghost"
                disabled={refreshing}
                onClick={() => startRefresh(() => router.refresh())}
              >
                {refreshing ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <RefreshCw />
                )}
                Ya lo vinculé: actualizar
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={generate} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <KeyRound />}
              {expired ? "Generar otro código" : "Generar código"}
            </Button>
            <p className="text-muted-foreground text-xs">
              {expired ? "El código venció. " : ""}El código sirve una vez y
              vence en 10 minutos.
            </p>
          </div>
        )}
      </section>

      <section className="grid gap-2" aria-labelledby="tg-chats">
        <h3 id="tg-chats" className="text-sm font-medium">
          Chats vinculados
        </h3>
        {links.length ? (
          <ul className="divide-y rounded-lg border">
            {links.map((l) => {
              const label = l.username ? `@${l.username}` : `Chat ${l.chatId}`;
              return (
                <li
                  key={l.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{label}</span>
                    <span className="text-muted-foreground text-xs">
                      {" "}
                      · desde el {formatDate(l.createdAt.slice(0, 10))}
                    </span>
                  </span>
                  <ConfirmAction
                    title={`¿Desvincular ${label}?`}
                    description="Ese chat dejará de poder registrar movimientos hasta que lo vuelvas a vincular. Los movimientos ya registrados se conservan."
                    confirmLabel="Desvincular"
                    successMessage="Chat desvinculado"
                    onConfirm={() => unlinkTelegramChatAction({ id: l.id })}
                    trigger={
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                      >
                        <Unlink /> Desvincular
                      </Button>
                    }
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground text-sm">
            Aún no hay chats vinculados.
          </p>
        )}
      </section>

      <section className="grid gap-2" aria-labelledby="tg-help">
        <h3 id="tg-help" className="text-sm font-medium">
          Cómo usarlo
        </h3>
        <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-4">
          {EXAMPLES.map(([example, meaning]) => (
            <div key={example} className="contents">
              <dt>
                <code className="bg-muted rounded px-1.5 py-0.5 text-xs">
                  {example}
                </code>
              </dt>
              <dd className="text-muted-foreground">{meaning}</dd>
            </div>
          ))}
        </dl>
        <p className="text-muted-foreground text-xs">
          Montos como 25000, 25.000, 25k, 25 mil o 1,5M. Sin @ usa tu cuenta
          predeterminada (Preferencias). Cada movimiento llega con botones para
          deshacer o cambiar la categoría.
        </p>
      </section>
    </div>
  );
}
