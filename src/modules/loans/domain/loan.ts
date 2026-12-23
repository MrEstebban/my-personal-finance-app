import { dayInMonth, monthKey, type IsoDate } from "@/lib/dates";
import { formatMoney, round2 } from "@/lib/money";

/**
 * Préstamos entre personas (D-31 a D-33). Puro: sin BD.
 *
 * Los montos van siempre en positivo, vistos desde el préstamo: lo que se debe (me deben o debo; el signo de la cuenta
 * lo pone el servicio). El estado sale de una línea de tiempo de eventos que el servicio arma con los movimientos de
 * la cuenta del préstamo:
 * - `DISBURSEMENT`: se prestó dinero (el saldo inicial o "prestar más"); sube el capital.
 * - `INTEREST`: intereses causados de un periodo; suben los intereses pendientes.
 * - `PAYMENT`: un abono. Paga **primero los intereses pendientes y luego el capital** (art. 1653 del Código Civil).
 * - `WRITE_OFF`: "Dar por perdido" / "Me la perdonaron": cierra lo que falte con el mismo orden, sin contar como pago.
 * El mismo día van primero los desembolsos, luego los intereses (se causan ese día) y luego los abonos.
 */

export const LOAN_INTEREST_BASES = ["OUTSTANDING", "ORIGINAL"] as const;
export type LoanInterestBase = (typeof LOAN_INTEREST_BASES)[number];

export const LOAN_INTEREST_BASE_LABELS: Record<LoanInterestBase, string> = {
  OUTSTANDING: "Sobre el saldo",
  ORIGINAL: "Sobre el monto prestado",
};

export const LOAN_REPAYMENTS = ["FLEXIBLE", "INSTALLMENTS"] as const;
export type LoanRepayment = (typeof LOAN_REPAYMENTS)[number];

export const LOAN_REPAYMENT_LABELS: Record<LoanRepayment, string> = {
  FLEXIBLE: "Cuando se pueda",
  INSTALLMENTS: "Cuotas fijas",
};

/** Tasa mensual máxima que acepta la app (en %): protege de escribir una E.A. o un monto por error. */
export const MAX_MONTHLY_RATE_PCT = 50;
export const MAX_LOAN_INSTALLMENTS = 120;

export type LoanTerms = {
  startDate: IsoDate;
  /** Tasa mensual en porcentaje (2 = 2 % mensual; 0 = sin interés). */
  monthlyRatePct: number;
  interestBase: LoanInterestBase;
  /** Día del mes en que se causan los intereses (1–31; en meses cortos, el último día). */
  interestDay: number;
  repayment: LoanRepayment;
  /** Cuotas fijas: número de cuotas y fecha de la primera (las demás, cada mes en `interestDay`). */
  installments: number | null;
  firstDueDate: IsoDate | null;
  /** Cuando se pueda: fecha en que se espera el pago total (opcional). */
  expectedPayoffDate: IsoDate | null;
};

/** Por qué unas condiciones no son válidas, o null si lo son. */
export type LoanTermsError = {
  field: "monthlyRatePct" | "interestDay" | "installments" | "firstDueDate" | "expectedPayoffDate";
  message: string;
};

/** Por qué unas condiciones no son válidas (con el campo del formulario), o null si lo son. */
export function validateLoanTerms(t: LoanTerms): LoanTermsError | null {
  const fail = (field: LoanTermsError["field"], message: string) => ({ field, message });
  if (!Number.isFinite(t.monthlyRatePct) || t.monthlyRatePct < 0) {
    return fail("monthlyRatePct", "La tasa no puede ser negativa");
  }
  if (t.monthlyRatePct > MAX_MONTHLY_RATE_PCT) {
    return fail("monthlyRatePct", `Revisa la tasa: es mensual en porcentaje (máximo ${MAX_MONTHLY_RATE_PCT} %)`);
  }
  if (!Number.isInteger(t.interestDay) || t.interestDay < 1 || t.interestDay > 31) {
    return fail("interestDay", "El día de pago debe estar entre 1 y 31");
  }
  if (t.repayment === "INSTALLMENTS") {
    if (!Number.isInteger(t.installments) || t.installments! < 1 || t.installments! > MAX_LOAN_INSTALLMENTS) {
      return fail("installments", `El número de cuotas debe estar entre 1 y ${MAX_LOAN_INSTALLMENTS}`);
    }
    if (!t.firstDueDate) return fail("firstDueDate", "Escribe la fecha de la primera cuota");
    if (t.firstDueDate <= t.startDate) {
      return fail("firstDueDate", "La primera cuota debe ser después de la fecha del préstamo");
    }
    if (t.firstDueDate !== dayInMonth(monthKey(t.firstDueDate), t.interestDay)) {
      return fail("firstDueDate", "La primera cuota debe caer el día de pago del mes");
    }
  }
  if (t.expectedPayoffDate && t.expectedPayoffDate <= t.startDate) {
    return fail("expectedPayoffDate", "La fecha esperada de pago debe ser después de la fecha del préstamo");
  }
  return null;
}

/** Día de pago si no se escribe uno: el de la primera cuota (cuotas fijas) o el del préstamo. */
export function defaultInterestDay(t: Pick<LoanTerms, "startDate" | "repayment" | "firstDueDate">): number {
  const date = t.repayment === "INSTALLMENTS" && t.firstDueDate ? t.firstDueDate : t.startDate;
  return Number(date.slice(8, 10));
}

export type LoanEventKind = "DISBURSEMENT" | "INTEREST" | "PAYMENT" | "WRITE_OFF";

export type LoanEvent = {
  kind: LoanEventKind;
  date: IsoDate;
  /** Siempre positivo. */
  amount: number;
  /** Id del movimiento (para mostrar el reparto de cada abono). */
  id?: string;
};

const KIND_ORDER: Record<LoanEventKind, number> = { DISBURSEMENT: 0, INTEREST: 1, PAYMENT: 2, WRITE_OFF: 3 };

/** Eventos en orden: por fecha y, el mismo día, desembolsos → intereses → abonos → cierre (estable). */
export function sortLoanEvents<T extends LoanEvent>(events: readonly T[]): T[] {
  return events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.date.localeCompare(b.e.date) || KIND_ORDER[a.e.kind] - KIND_ORDER[b.e.kind] || a.i - b.i)
    .map(({ e }) => e);
}

export type PaymentSplit = {
  id?: string;
  kind: "PAYMENT" | "WRITE_OFF";
  date: IsoDate;
  amount: number;
  /** Lo que pagó de intereses pendientes. */
  toInterest: number;
  /** Lo que pagó de capital. */
  toPrincipal: number;
  /** Lo que sobró después de pagar todo (pagado de más). */
  excess: number;
};

export type LoanState = {
  /** Capital pendiente. */
  principal: number;
  /** Intereses causados sin pagar (no generan intereses: D-32). */
  pendingInterest: number;
  /** Lo que se debe hoy: capital + intereses pendientes. */
  owed: number;
  /** Total prestado (base de los intereses "sobre el monto prestado"). */
  disbursed: number;
  interestAccrued: number;
  /** Total abonado (sin el cierre por "dar por perdido"). */
  paid: number;
  interestPaid: number;
  principalPaid: number;
  /** Lo que se cerró sin pagar. */
  writtenOff: number;
  /** Se pagó de más (saldo a favor de quien pagó). */
  overpaid: number;
  /** Reparto de cada abono y del cierre, en orden. */
  splits: PaymentSplit[];
};

/** Cómo reparte un abono (o un cierre) de `amount`: primero intereses pendientes, luego capital. */
export function splitPayment(
  state: Pick<LoanState, "principal" | "pendingInterest">,
  amount: number,
): { toInterest: number; toPrincipal: number; excess: number } {
  const value = round2(Math.max(0, amount));
  const toInterest = round2(Math.min(value, state.pendingInterest));
  const toPrincipal = round2(Math.min(value - toInterest, state.principal));
  return { toInterest, toPrincipal, excess: round2(value - toInterest - toPrincipal) };
}

/** Estado del préstamo con los eventos hasta `asOf` inclusive (todos si no se indica). */
export function loanState(events: readonly LoanEvent[], asOf?: IsoDate): LoanState {
  const s: LoanState = {
    principal: 0,
    pendingInterest: 0,
    owed: 0,
    disbursed: 0,
    interestAccrued: 0,
    paid: 0,
    interestPaid: 0,
    principalPaid: 0,
    writtenOff: 0,
    overpaid: 0,
    splits: [],
  };
  for (const e of sortLoanEvents(events)) {
    if (asOf !== undefined && e.date > asOf) break;
    const amount = round2(Math.max(0, e.amount));
    if (e.kind === "DISBURSEMENT") {
      // Si se había pagado de más, el nuevo préstamo primero se cruza con ese saldo a favor.
      const offset = Math.min(amount, s.overpaid);
      s.overpaid = round2(s.overpaid - offset);
      s.principal = round2(s.principal + amount - offset);
      s.disbursed = round2(s.disbursed + amount - offset);
    } else if (e.kind === "INTEREST") {
      s.pendingInterest = round2(s.pendingInterest + amount);
      s.interestAccrued = round2(s.interestAccrued + amount);
    } else {
      const split = splitPayment(s, amount);
      s.pendingInterest = round2(s.pendingInterest - split.toInterest);
      s.principal = round2(s.principal - split.toPrincipal);
      s.overpaid = round2(s.overpaid + split.excess);
      if (e.kind === "PAYMENT") {
        s.paid = round2(s.paid + amount);
        s.interestPaid = round2(s.interestPaid + split.toInterest);
        s.principalPaid = round2(s.principalPaid + split.toPrincipal);
      } else {
        s.writtenOff = round2(s.writtenOff + split.toInterest + split.toPrincipal);
      }
      s.splits.push({ id: e.id, kind: e.kind, date: e.date, amount, ...split });
    }
  }
  s.owed = round2(s.principal + s.pendingInterest);
  return s;
}

export type LoanPaymentCheck = { error: string | null };

/** Un abono debe ser mayor a 0 y no mayor que lo que se debe. */
export function checkLoanPayment(amount: number, owed: number): LoanPaymentCheck {
  const debt = round2(Math.max(0, owed));
  if (debt === 0) return { error: "El préstamo no tiene saldo pendiente" };
  if (!(amount > 0)) return { error: "El abono debe ser mayor a 0" };
  if (round2(amount) > debt) return { error: `El abono supera lo que se debe (${formatMoney(debt)})` };
  return { error: null };
}

export type LoanStatus = "CURRENT" | "OVERDUE" | "SETTLED" | "WRITTEN_OFF";

/**
 * Estado derivado (D-33): saldado si no se debe nada (cerrado sin pagar si fue por "dar por perdido" o "me la
 * perdonaron"); atrasado si hay una cuota vencida sin cubrir o, cuando se paga como se pueda, pasó la fecha esperada.
 */
export function loanStatus({
  state,
  terms,
  overdueInstallments,
  today,
}: {
  state: Pick<LoanState, "owed" | "writtenOff">;
  terms: Pick<LoanTerms, "repayment" | "expectedPayoffDate">;
  /** Cuotas vencidas sin cubrir (solo cuotas fijas). */
  overdueInstallments: number;
  today: IsoDate;
}): LoanStatus {
  if (state.owed <= 0) return state.writtenOff > 0 ? "WRITTEN_OFF" : "SETTLED";
  if (terms.repayment === "INSTALLMENTS") return overdueInstallments > 0 ? "OVERDUE" : "CURRENT";
  return terms.expectedPayoffDate && today > terms.expectedPayoffDate ? "OVERDUE" : "CURRENT";
}
