import { round2 } from "@/lib/money";

/**
 * Tablas de amortización compartidas (compras diferidas de tarjetas, 18.13, y préstamos entre personas, Fase 19).
 * Puro. La tasa es **mensual** como fracción (0,02 = 2 % mensual); quien tenga una E.A. la convierte antes
 * (`monthlyRateFromEa`).
 *
 * - `FIXED_PRINCIPAL` (abono fijo a capital): capital = monto / n; intereses sobre el capital pendiente, así que la
 *   cuota baja cada mes.
 * - `FIXED_PAYMENT` (cuota fija, sistema francés): cuota = monto × i / (1 − (1 + i)^−n) (o monto / n sin intereses);
 *   intereses sobre el capital pendiente.
 * - `FLAT` (interés sobre el monto inicial): capital = monto / n e intereses = monto × i en todas las cuotas.
 *
 * La última cuota salda el capital que quede (absorbe el redondeo a centavos).
 */

export type AmortizationMethod = "FIXED_PRINCIPAL" | "FIXED_PAYMENT" | "FLAT";

export type AmortizationRow = {
  number: number;
  /** Capital de la cuota. */
  principal: number;
  interest: number;
  /** Capital + intereses. */
  payment: number;
  /** Capital que queda por pagar después de esta cuota. */
  balance: number;
};

export function amortize({
  amount,
  installments,
  monthlyRate,
  method,
}: {
  amount: number;
  installments: number;
  monthlyRate: number;
  method: AmortizationMethod;
}): AmortizationRow[] {
  const n = Math.max(1, Math.floor(installments));
  const i = Math.max(0, monthlyRate);
  const total = round2(amount);
  const fixedPayment = i === 0 ? total / n : (total * i) / (1 - Math.pow(1 + i, -n));
  const rows: AmortizationRow[] = [];
  let balance = total;
  for (let k = 1; k <= n; k++) {
    const interest = round2((method === "FLAT" ? total : balance) * i);
    const scheduled = method === "FIXED_PAYMENT" ? fixedPayment - interest : total / n;
    const principal = k === n ? balance : round2(Math.min(balance, Math.max(0, scheduled)));
    balance = round2(balance - principal);
    rows.push({ number: k, principal, interest, payment: round2(principal + interest), balance });
  }
  return rows;
}
