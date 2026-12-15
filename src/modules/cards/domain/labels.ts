import type { CardKind, CardNetwork, CardPaymentKind } from "@/generated/prisma/enums";
import type { StatementStatus } from "./statement";

export const CARD_KIND_LABELS: Record<CardKind, string> = {
  CREDIT: "Crédito",
  DEBIT: "Débito",
};

export const CARD_NETWORK_LABELS: Record<CardNetwork, string> = {
  VISA: "Visa",
  MASTERCARD: "Mastercard",
  AMEX: "American Express",
  OTHER: "Otra",
};

export const CARD_PAYMENT_KIND_LABELS: Record<CardPaymentKind, string> = {
  MINIMUM: "Pago mínimo",
  STATEMENT_TOTAL: "Pago total del extracto",
  FULL_BALANCE: "Pago total de la deuda",
  PARTIAL: "Abono",
};

export const STATEMENT_STATUS_LABELS: Record<StatementStatus, string> = {
  NOTHING_DUE: "Sin saldo por pagar",
  PENDING: "Pendiente",
  MINIMUM_COVERED: "Mínimo cubierto",
  PARTIAL: "Pago parcial",
  PAID: "Pagado",
  OVERDUE: "Vencido",
};
