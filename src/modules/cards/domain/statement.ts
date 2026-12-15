import type { CardPaymentKind } from "@/generated/prisma/enums";
import type { IsoDate } from "@/lib/dates";
import { formatMoney, round2 } from "@/lib/money";

/**
 * Deuda, cupo, extractos y pagos de una tarjeta de crédito (D-27, D-29). Puro: sin BD.
 *
 * La cuenta `CREDIT_CARD` tiene saldo **negativo** cuando se debe: deuda = −saldo. Un saldo positivo es saldo a
 * favor (se pagó de más o hubo una devolución) y la deuda queda en 0.
 */

/** Deuda a partir del saldo contable de la tarjeta (nunca negativa). */
export function debtFromBalance(balance: number): number {
  return round2(Math.max(0, -balance));
}

/** Saldo a favor (si se pagó de más), 0 si no. */
export function creditInFavor(balance: number): number {
  return round2(Math.max(0, balance));
}

/** Cupo disponible = cupo − deuda (negativo si se está sobre el cupo). Null sin cupo registrado. */
export function availableCredit(creditLimit: number | null, balance: number): number | null {
  if (creditLimit === null) return null;
  return round2(creditLimit - debtFromBalance(balance) + creditInFavor(balance));
}

/** Porcentaje del cupo usado (0–100+), para la barra; null sin cupo. */
export function creditUsedPct(creditLimit: number | null, balance: number): number | null {
  if (creditLimit === null || creditLimit <= 0) return null;
  return Math.round((debtFromBalance(balance) / creditLimit) * 1000) / 10;
}

export type StatementStatus =
  /** El extracto no tiene saldo por pagar. */
  | "NOTHING_DUE"
  /** Sin pagos y antes de la fecha límite. */
  | "PENDING"
  /** Pagos que cubren el mínimo pero no el total. */
  | "MINIMUM_COVERED"
  /** Pagos que no cubren el mínimo (o sin mínimo conocido), antes de la fecha límite. */
  | "PARTIAL"
  /** Pagado el saldo facturado completo. */
  | "PAID"
  /** Pasó la fecha límite sin cubrir el mínimo (o el total, si no se conoce el mínimo). */
  | "OVERDUE";

export type StatementInput = {
  statementBalance: number;
  minimumPayment: number | null;
  dueDate: IsoDate;
  /** Montos de los pagos enlazados a este extracto. */
  payments: readonly number[];
};

export type StatementState = {
  status: StatementStatus;
  /** Total pagado al extracto. */
  paid: number;
  /** Lo que falta para el pago total del extracto. */
  remaining: number;
  /** Lo que falta para cubrir el mínimo (null si no se conoce el mínimo). */
  minimumRemaining: number | null;
};

/**
 * Estado de un extracto a una fecha, derivado de sus pagos (D-29: no se guarda). El mínimo cubierto antes o
 * después de la fecha límite deja el extracto al día; sin mínimo conocido, al día solo si se pagó el total.
 */
export function statementState(statement: StatementInput, today: IsoDate): StatementState {
  const paid = round2(statement.payments.reduce((sum, p) => sum + p, 0));
  const balance = round2(Math.max(0, statement.statementBalance));
  const remaining = round2(Math.max(0, balance - paid));
  const minimum = statement.minimumPayment === null ? null : round2(Math.min(statement.minimumPayment, balance));
  const minimumRemaining = minimum === null ? null : round2(Math.max(0, minimum - paid));
  const late = today > statement.dueDate;

  let status: StatementStatus;
  if (balance === 0) status = "NOTHING_DUE";
  else if (remaining === 0) status = "PAID";
  else if (minimumRemaining === 0) status = "MINIMUM_COVERED";
  else if (late) status = "OVERDUE";
  else status = paid > 0 ? "PARTIAL" : "PENDING";
  return { status, paid, remaining, minimumRemaining };
}

export type PaymentOptions = Record<CardPaymentKind, number | null>;

/**
 * Montos sugeridos para cada tipo de pago:
 * - MINIMUM: lo que falta del mínimo del extracto (null sin extracto o sin mínimo conocido).
 * - STATEMENT_TOTAL: lo que falta del saldo facturado (null sin extracto).
 * - FULL_BALANCE: toda la deuda actual (incluye las compras después del corte).
 * - PARTIAL (abono): sin monto sugerido; lo escribe la persona.
 * Nunca más que la deuda actual.
 */
export function paymentOptions(state: StatementState | null, currentDebt: number): PaymentOptions {
  const debt = round2(Math.max(0, currentDebt));
  const cap = (n: number | null) => (n === null ? null : round2(Math.min(n, debt)));
  return {
    MINIMUM: state && state.minimumRemaining !== null ? cap(state.minimumRemaining) : null,
    STATEMENT_TOTAL: state ? cap(state.remaining) : null,
    FULL_BALANCE: debt,
    PARTIAL: null,
  };
}

export type PaymentCheck = { error: string | null; warning: string | null };

/**
 * Valida el monto de un pago: mayor a 0 y no mayor que la deuda actual. Avisa (sin impedirlo) si un abono queda por
 * debajo del mínimo pendiente.
 */
export function checkPayment(
  kind: CardPaymentKind,
  amount: number,
  currentDebt: number,
  minimumRemaining: number | null,
): PaymentCheck {
  const debt = round2(Math.max(0, currentDebt));
  if (!(amount > 0)) return { error: "El pago debe ser mayor a 0", warning: null };
  if (debt === 0) return { error: "La tarjeta no tiene deuda por pagar", warning: null };
  if (round2(amount) > debt) {
    return { error: `El pago supera la deuda de la tarjeta (${formatMoney(debt)})`, warning: null };
  }
  const warning =
    kind === "PARTIAL" && minimumRemaining !== null && minimumRemaining > 0 && round2(amount) < minimumRemaining
      ? `Es menos que el pago mínimo pendiente (${formatMoney(minimumRemaining)}): el banco puede cobrar intereses de mora`
      : null;
  return { error: null, warning };
}

/** Los últimos 4 dígitos son opcionales; si se escriben, exactamente 4 números. */
export function isValidLast4(value: string | null): boolean {
  return value === null || /^\d{4}$/.test(value);
}
