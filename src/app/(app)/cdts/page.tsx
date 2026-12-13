import type { Metadata } from "next";
import { ScrollText } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "CDTs" };

// Temporal: la lógica de CDTs ya existe (src/modules/cdts); falta la interfaz (Fase 5, pasos 5.4–5.6).
export default function CdtsPage() {
  return (
    <ComingSoon
      title="CDTs"
      description="Tus CDTs en distintos bancos, con su vencimiento y rendimientos."
      phase="Fase 5"
      icon={ScrollText}
      features={[
        "Lista de CDTs activos con días restantes y progreso del plazo",
        "Interés bruto, retención en la fuente y neto estimados",
        "Botón Liquidar: eliges a qué cuenta o cajita llega el dinero",
        "Renovar y revertir liquidaciones",
      ]}
    />
  );
}
