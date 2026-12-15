import { AlertTriangle, CheckCircle2, CircleDashed, CircleDot, Clock, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CARD_NETWORK_LABELS, STATEMENT_STATUS_LABELS } from "../domain/labels";
import type { CycleRule } from "../domain/cycle";
import type { StatementStatus } from "../domain/statement";

const STATUS_ICONS: Record<StatementStatus, LucideIcon> = {
  NOTHING_DUE: CheckCircle2,
  PENDING: Clock,
  MINIMUM_COVERED: ShieldCheck,
  PARTIAL: CircleDashed,
  PAID: CheckCircle2,
  OVERDUE: AlertTriangle,
};

/** Estado de un extracto con texto e ícono (nunca solo color). */
export function StatementStatusBadge({ status }: { status: StatementStatus }) {
  const Icon = STATUS_ICONS[status];
  const variant =
    status === "OVERDUE" ? "destructive" : status === "PENDING" || status === "PARTIAL" ? "outline" : "secondary";
  return (
    <Badge variant={variant}>
      <Icon /> {STATEMENT_STATUS_LABELS[status]}
    </Badge>
  );
}

/** "Visa •••• 4321" o solo la franquicia. */
export function cardLabel(card: { network: keyof typeof CARD_NETWORK_LABELS; last4: string | null }) {
  const network = CARD_NETWORK_LABELS[card.network];
  return card.last4 ? `${network} •••• ${card.last4}` : network;
}

/** Marca de "por registrar" para un extracto estimado (aún sin cerrar). */
export function EstimatedBadge() {
  return (
    <Badge variant="outline" title="El extracto se cierra al pagar o al registrar los datos del banco">
      <CircleDot /> Estimado
    </Badge>
  );
}

/** "Corte el 15 · pago 15 días después" o "Corte el 25 · pago el 5". */
export function describeCycle(rule: Pick<CycleRule, "closingDay" | "dueDay" | "dueDaysAfterClosing">) {
  const due =
    rule.dueDaysAfterClosing !== null ? `pago ${rule.dueDaysAfterClosing} días después` : `pago el ${rule.dueDay}`;
  return `Corte el ${rule.closingDay} · ${due}`;
}
