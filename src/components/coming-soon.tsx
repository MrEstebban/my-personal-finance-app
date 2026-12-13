import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Construction } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";

/**
 * Página temporal para secciones que aún no están construidas (ver
 * docs/DEVELOPMENT_PLAN.md). Evita errores 404 desde la navegación.
 */
export function ComingSoon({
  title,
  description,
  phase,
  icon: Icon = Construction,
  features,
}: {
  title: string;
  description: string;
  /** Fase del plan donde se construye, ej. "Fase 5". */
  phase: string;
  icon?: LucideIcon;
  features: string[];
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card className="items-center gap-4 px-6 py-12 text-center">
        <span className="bg-accent text-accent-foreground grid size-12 place-items-center rounded-2xl">
          <Icon className="size-6" />
        </span>
        <div className="space-y-1">
          <p className="font-medium">Sección en construcción</p>
          <p className="text-muted-foreground text-sm">
            Se construye en la <strong>{phase}</strong> del plan de desarrollo. Incluirá:
          </p>
        </div>
        <ul className="text-muted-foreground max-w-md list-inside list-disc text-left text-sm">
          {features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <Button asChild variant="outline">
          <Link href="/movimientos">Ir a Movimientos</Link>
        </Button>
      </Card>
    </>
  );
}
