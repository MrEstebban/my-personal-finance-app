import type { IsoDate } from "@/lib/dates";
import { paymentOptions, statementState, type PaymentOptions, type StatementState } from "./domain/statement";
import type { CardSummary } from "./queries";

/**
 * El extracto que paga un pago hoy (lo mismo que decide `payCard`) y el próximo pago entre varias tarjetas. Puro:
 * trabaja sobre `CardSummary`; lo usan la pantalla Tarjetas, sus diálogos y el resumen (`getCardsOverview`).
 */

type CreditInfo = NonNullable<CardSummary["credit"]>;

export type PreviewStatement = {
  closingDate: IsoDate;
  dueDate: IsoDate;
  statementBalance: number;
  minimumPayment: number | null;
  state: StatementState;
  /** Aún no se cierra: el saldo es estimado y no hay mínimo. */
  estimated: boolean;
};

/** El extracto que pagaría un pago hoy y los montos sugeridos de cada tipo de pago. */
export type PaymentPreview = {
  statement: PreviewStatement | null;
  options: PaymentOptions;
  debt: number;
};

/**
 * Igual que `payCard` en el servidor: paga el último corte antes de hoy. Si ese corte aún no tiene extracto, se
 * estima con la deuda a esa fecha (y sin pagos: cualquier pago posterior lo habría cerrado).
 */
export function paymentPreview(credit: CreditInfo, today: IsoDate): PaymentPreview {
  const { unclosed, lastStatement, debt } = credit;
  let statement: PreviewStatement | null = null;
  if (unclosed) {
    const input = { statementBalance: unclosed.estimatedBalance, minimumPayment: null, dueDate: unclosed.dueDate };
    statement = {
      ...input,
      closingDate: unclosed.closingDate,
      state: statementState({ ...input, payments: [] }, today),
      estimated: true,
    };
  } else if (lastStatement) {
    statement = { ...lastStatement, estimated: false };
  }
  return { statement, options: paymentOptions(statement?.state ?? null, debt), debt };
}

export type NextCardPayment = {
  cardId: string;
  name: string;
  dueDate: IsoDate;
  /** Lo que falta del mínimo, o del total si no se conoce el mínimo. */
  amount: number;
  /** El monto es el mínimo (true) o el total del extracto (false). */
  isMinimum: boolean;
  status: StatementState["status"];
};

/** El pago más cercano entre las tarjetas: un extracto con algo pendiente y el mínimo sin cubrir. */
export function nextCardPayment(cards: CardSummary[], today: IsoDate): NextCardPayment | null {
  const candidates = cards.flatMap((card) => {
    const statement = card.credit ? paymentPreview(card.credit, today).statement : null;
    if (!statement || statement.state.remaining === 0 || statement.state.status === "MINIMUM_COVERED") return [];
    const { minimumRemaining, remaining, status } = statement.state;
    return [
      {
        cardId: card.id,
        name: card.name,
        dueDate: statement.dueDate,
        amount: minimumRemaining ?? remaining,
        isMinimum: minimumRemaining !== null,
        status,
      },
    ];
  });
  return candidates.sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null;
}
