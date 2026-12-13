import { Flame, Gauge, ShieldCheck } from "lucide-react";
import type { RiskProfile } from "@/generated/prisma/enums";
import { Badge } from "@/components/ui/badge";
import { RISK_PROFILE_LABELS } from "../schemas";

const ICONS = { CONSERVATIVE: ShieldCheck, MODERATE: Gauge, AGGRESSIVE: Flame } as const;

/** Perfil de riesgo: texto + ícono (nunca solo color). */
export function RiskBadge({ profile }: { profile: RiskProfile }) {
  const Icon = ICONS[profile];
  return (
    <Badge variant="outline" title="Perfil de riesgo">
      <Icon aria-hidden />
      Riesgo {RISK_PROFILE_LABELS[profile].toLowerCase()}
    </Badge>
  );
}
