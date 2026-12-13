import type { Metadata } from "next";
import { TrendingUp } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Inversiones" };

// Temporal: la lógica de inversiones y TRM ya existe (src/modules/investments, fx); falta la interfaz (Fase 7).
export default function InvestmentsPage() {
  return (
    <ComingSoon
      title="Inversiones"
      description="ETFs y acciones en tus plataformas de inversión."
      phase="Fase 7"
      icon={TrendingUp}
      features={[
        "Cuentas de inversión (Trii, Tyba, Interactive Brokers…) en COP o USD",
        "Compras, ventas y dividendos con costo promedio y ganancia/pérdida",
        "Precios y TRM manuales",
        "Distribución del portafolio",
      ]}
    />
  );
}
