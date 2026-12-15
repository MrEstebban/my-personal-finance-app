import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Contenido de las páginas 404 (`not-found.tsx`). */
export function NotFoundState() {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-4 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
        <SearchX className="size-6" aria-hidden />
      </span>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">No encontramos esta página</h1>
        <p className="text-sm text-muted-foreground">
          Puede que el enlace esté mal escrito o que lo que buscas (una cajita, un fondo…) se haya eliminado.
        </p>
      </div>
      <Button asChild>
        <Link href="/resumen">Ir al resumen</Link>
      </Button>
    </div>
  );
}
