"use client";

import "./globals.css";

/**
 * Último recurso: errores en el layout raíz. Reemplaza todo el documento, así
 * que no tiene tema ni fuentes de la app; se mantiene mínimo y en español.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es-CO">
      <body className="grid min-h-dvh place-items-center p-6 text-center">
        <title>Error · Mis Finanzas</title>
        <div className="grid max-w-md gap-3">
          <h1 className="text-xl font-semibold">Algo salió mal</h1>
          <p className="text-sm text-muted-foreground">La app no pudo cargar. Intenta de nuevo en unos segundos.</p>
          <div>
            <button
              type="button"
              onClick={() => retry()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Reintentar
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
