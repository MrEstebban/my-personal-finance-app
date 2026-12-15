"use client";

import { ErrorFallback } from "@/components/error-fallback";

/** Errores al cargar una página de la zona privada (la navegación sigue visible). */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorFallback error={error} retry={retry} />;
}
