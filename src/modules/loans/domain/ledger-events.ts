import type { TransactionType } from "@/generated/prisma/enums";
import { type IsoDate } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { accountDelta, counterpartDelta } from "@/modules/transactions/domain/ledger";
import type { LoanEvent } from "./loan";

/**
 * De los movimientos del libro a la línea de tiempo de un préstamo (D-31). Puro: sin BD.
 *
 * Lo que se debe es el saldo de la cuenta con signo: en un préstamo que me deben (`LOAN_RECEIVABLE`) el saldo positivo;
 * en uno que debo (`LOAN_PAYABLE`) el saldo negativo. Cada movimiento que sube lo que se debe es un desembolso y cada
 * uno que lo baja es un abono, sea cual sea su tipo (transferencias de la app o de Movimientos, ajustes), salvo:
 * - los intereses causados por la app (`interestIds`): no son eventos; `accrueInterest` los toma de `recorded`;
 * - el movimiento de "Dar por perdido" / "Me la perdonaron" (`writeOffId`): cierre sin pago.
 */

export type LoanDirection = "RECEIVABLE" | "PAYABLE";

export function loanDirection(type: "LOAN_RECEIVABLE" | "LOAN_PAYABLE"): LoanDirection {
  return type === "LOAN_RECEIVABLE" ? "RECEIVABLE" : "PAYABLE";
}

/** Lo que se debe a partir del saldo contable de la cuenta del préstamo. */
export function owedFromBalance(direction: LoanDirection, balance: number): number {
  return round2(direction === "RECEIVABLE" ? balance : -balance);
}

export type LedgerMovement = {
  id: string;
  type: TransactionType;
  date: IsoDate;
  amount: number;
  accountId: string;
  counterpartAccountId: string | null;
  counterpartAmount: number | null;
};

export function loanEventsFromLedger({
  accountId,
  direction,
  openingBalance,
  openingDate,
  movements,
  interestIds,
  writeOffId,
}: {
  accountId: string;
  direction: LoanDirection;
  openingBalance: number;
  openingDate: IsoDate;
  movements: readonly LedgerMovement[];
  interestIds: ReadonlySet<string>;
  writeOffId: string | null;
}): LoanEvent[] {
  const events: LoanEvent[] = [];
  const opening = owedFromBalance(direction, openingBalance);
  if (opening > 0) events.push({ kind: "DISBURSEMENT", date: openingDate, amount: opening });
  else if (opening < 0) events.push({ kind: "PAYMENT", date: openingDate, amount: -opening });

  for (const m of movements) {
    if (interestIds.has(m.id)) continue;
    let delta = 0;
    if (m.accountId === accountId) delta += accountDelta(m.type, m.amount);
    if (m.counterpartAccountId === accountId) delta += counterpartDelta(m.amount, m.counterpartAmount);
    const owed = owedFromBalance(direction, delta);
    if (owed === 0) continue;
    if (m.id === writeOffId) events.push({ kind: "WRITE_OFF", date: m.date, amount: -owed, id: m.id });
    else if (owed > 0) events.push({ kind: "DISBURSEMENT", date: m.date, amount: owed, id: m.id });
    else events.push({ kind: "PAYMENT", date: m.date, amount: -owed, id: m.id });
  }
  return events;
}
