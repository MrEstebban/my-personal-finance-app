"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Contenido de los límites de error (`error.tsx`). En producción Next no envía
 * el mensaje de los errores del servidor, solo un `digest` que permite
 * encontrarlo en los logs de Vercel: por eso se muestra como "código".
 */
export function ErrorFallback({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div role="alert" className="mx-auto grid max-w-md justify-items-center gap-4 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive">
        <TriangleAlert className="size-6" aria-hidden />
      </span>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Algo salió mal</h1>
        <p className="text-sm text-muted-foreground">
          No pudimos cargar esta página. Suele ser algo temporal (por ejemplo, la conexión con la base de datos):
          intenta de nuevo en unos segundos.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>
          <RotateCw /> Reintentar
        </Button>
        <Button asChild variant="outline">
          <Link href="/resumen">Ir al resumen</Link>
        </Button>
      </div>
      {digest ? <p className="text-xs text-muted-foreground">Código del error: {digest}</p> : null}
    </div>
  );
}
