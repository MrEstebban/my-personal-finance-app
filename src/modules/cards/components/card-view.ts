import type { CardStatementRow, CardSummary } from "../queries";
import type { StatementChoice } from "./statement-dialog";

// El próximo pago se calcula en `../preview` (lo comparten la pantalla y el resumen).
export { paymentPreview, type PaymentPreview } from "../preview";

type CreditInfo = NonNullable<CardSummary["credit"]>;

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
