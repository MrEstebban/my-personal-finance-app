import { AlertTriangle, Ban, CheckCircle2, CircleDashed, Clock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { InstallmentStatus } from "../domain/installments";
import { INSTALLMENT_STATUS_LABELS, loanStatusLabel } from "../domain/labels";
import type { LoanDirection } from "../domain/ledger-events";
import type { LoanStatus } from "../domain/loan";

const STATUS_ICONS: Record<LoanStatus, LucideIcon> = {
  CURRENT: Clock,
  OVERDUE: AlertTriangle,
  SETTLED: CheckCircle2,
  WRITTEN_OFF: Ban,
};

/** Estado de un préstamo con texto e ícono (nunca solo color). */
export function LoanStatusBadge({ status, direction }: { status: LoanStatus; direction: LoanDirection }) {
  const Icon = STATUS_ICONS[status];
  const variant = status === "OVERDUE" ? "destructive" : status === "CURRENT" ? "outline" : "secondary";
  return (
    <Badge variant={variant}>
      <Icon /> {loanStatusLabel(status, direction)}
    </Badge>
  );
}

const INSTALLMENT_ICONS: Record<InstallmentStatus, LucideIcon> = {
  PAID: CheckCircle2,
  PARTIAL: CircleDashed,
  PENDING: Clock,
  OVERDUE: AlertTriangle,
};

export function InstallmentStatusBadge({ status }: { status: InstallmentStatus }) {
  const Icon = INSTALLMENT_ICONS[status];
  const variant = status === "OVERDUE" ? "destructive" : status === "PAID" ? "secondary" : "outline";
  return (
    <Badge variant={variant}>
      <Icon /> {INSTALLMENT_STATUS_LABELS[status]}
    </Badge>
  );
}
