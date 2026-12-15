import type { IsoDate } from "@/lib/dates";
import { paymentOptions, statementState, type PaymentOptions, type StatementState } from "../domain/statement";
import type { CardStatementRow, CardSummary } from "../queries";
import type { StatementChoice } from "./statement-dialog";

type CreditInfo = NonNullable<CardSummary["credit"]>;

/** El extracto que pagaría un pago hoy y los montos sugeridos de cada tipo de pago. */
export type PaymentPreview = {
  statement: {
    closingDate: IsoDate;
    dueDate: IsoDate;
    statementBalance: number;
    minimumPayment: number | null;
    state: StatementState;
    /** Aún no se cierra: el saldo es estimado y no hay mínimo. */
    estimated: boolean;
  } | null;
  options: PaymentOptions;
  debt: number;
};

/**
 * Igual que `payCard` en el servidor: paga el último corte antes de hoy. Si ese corte aún no tiene extracto, se
 * estima con la deuda a esa fecha (y sin pagos: cualquier pago posterior lo habría cerrado).
 */
export function paymentPreview(credit: CreditInfo, today: IsoDate): PaymentPreview {
  const { unclosed, lastStatement, debt } = credit;
  let statement: PaymentPreview["statement"] = null;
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

/** Cortes recientes para "Registrar extracto", con lo que ya se sabe de cada uno. */
export function statementChoices(credit: CreditInfo, statements: CardStatementRow[] = []): StatementChoice[] {
  const known = new Map(
    [...statements, ...(credit.lastStatement ? [credit.lastStatement] : [])].map((s) => [s.closingDate, s]),
  );
  return credit.recentClosings.map((closingDate) => {
    const s = known.get(closingDate);
    if (s) return { closingDate, statementBalance: s.statementBalance, minimumPayment: s.minimumPayment };
    const estimated = credit.unclosed?.closingDate === closingDate ? credit.unclosed.estimatedBalance : null;
    return { closingDate, statementBalance: estimated, minimumPayment: null };
  });
}
