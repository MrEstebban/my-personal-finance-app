import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Tableros" };

// Temporal: se construye en la Fase 10.
export default function DashboardsPage() {
  return (
    <ComingSoon
      title="Tableros"
      description="Comparativos para entender tu dinero a fondo."
      phase="Fase 10"
      icon={BarChart3}
      features={[
        "Mes vs mes y año vs año por categoría",
        "Rentabilidad comparada de cajitas, CDTs y fondos",
        "Flujo de caja mensual y top de gastos",
      ]}
    />
  );
}
