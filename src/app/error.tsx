"use client";

import { ErrorFallback } from "@/components/error-fallback";

/**
 * Errores que no atrapa `(app)/error.tsx`: los del layout privado (por ejemplo,
 * si la BD no responde al validar la sesión) y los del login.
 */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="px-4">
      <ErrorFallback error={error} retry={retry} />
    </main>
  );
}
