import type { InterestPayment } from "@/generated/prisma/enums";
import { addDays, diffDays, type IsoDate } from "@/lib/dates";
import { compoundInterest } from "@/lib/finance";
import { round2 } from "@/lib/money";

/**
 * Cálculos de CDTs (ver docs/FINANCIAL_CALCULATIONS.md).
 * Tasas en porcentaje E.A.; plazo en días calendario sobre base 365.
 */

export const DEFAULT_WITHHOLDING_PCT = 4;

export function maturityDate(start: IsoDate, termDays: number): IsoDate {
  return addDays(start, termDays);
}

/** Interés bruto al vencimiento: principal × ((1 + EA)^(días/365) − 1). */
export function grossInterest(
  principal: number,
  rateEa: number,
  termDays: number,
): number {
  return round2(compoundInterest(principal, rateEa, termDays));
}

/** Retención en la fuente sobre los rendimientos (por defecto 4 %). */
export function withholding(
  gross: number,
  pct: number = DEFAULT_WITHHOLDING_PCT,
): number {
  return round2((Math.max(0, gross) * pct) / 100);
}

export function netInterest(
  gross: number,
  pct: number = DEFAULT_WITHHOLDING_PCT,
): number {
  return round2(gross - withholding(gross, pct));
}

const PERIOD_MONTHS: Record<Exclude<InterestPayment, "AT_MATURITY">, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  SEMIANNUAL: 6,
};

export const INTEREST_PAYMENT_LABELS: Record<InterestPayment, string> = {
  AT_MATURITY: "Al vencimiento",
  MONTHLY: "Mensual",
  QUARTERLY: "Trimestral",
  SEMIANNUAL: "Semestral",
};

export type PeriodicInterest = {
  periods: number;
  periodDays: number;
  grossPerPeriod: number;
  withholdingPerPeriod: number;
  netPerPeriod: number;
};

/**
 * Pago periódico de intereses (informativo). Cada período es de 30 días por
 * mes y el interés no capitaliza: el banco lo paga al final de cada período.
 * Null para pago al vencimiento.
 */
export function periodicInterest(
  principal: number,
  rateEa: number,
  termDays: number,
  payment: InterestPayment,
  withholdingPct: number = DEFAULT_WITHHOLDING_PCT,
): PeriodicInterest | null {
  if (payment === "AT_MATURITY") return null;
  const periodDays = PERIOD_MONTHS[payment] * 30;
  const periods = Math.max(1, Math.round(termDays / periodDays));
  const grossPerPeriod = round2(
    compoundInterest(principal, rateEa, periodDays),
  );
  const withholdingPerPeriod = withholding(grossPerPeriod, withholdingPct);
  return {
    periods,
    periodDays,
    grossPerPeriod,
    withholdingPerPeriod,
    netPerPeriod: round2(grossPerPeriod - withholdingPerPeriod),
  };
}

export type CdtTerms = {
  principal: number;
  rateEa: number;
  termDays: number;
  withholdingPct: number;
  interestPayment: InterestPayment;
};

/**
 * Proyección total del CDT. Con pago periódico, el interés total es la suma
 * de los pagos (sin capitalizar), que es algo menor que al vencimiento.
 */
export function cdtProjection(terms: CdtTerms) {
  const periodic = periodicInterest(
    terms.principal,
    terms.rateEa,
    terms.termDays,
    terms.interestPayment,
    terms.withholdingPct,
  );
  const gross = periodic
    ? round2(periodic.grossPerPeriod * periodic.periods)
    : grossInterest(terms.principal, terms.rateEa, terms.termDays);
  const tax = withholding(gross, terms.withholdingPct);
  const net = round2(gross - tax);
  return {
    gross,
    withholding: tax,
    net,
    total: round2(terms.principal + net),
    periodic,
  };
}

/** Días transcurridos del plazo a `asOf` (entre 0 y termDays). */
export function elapsedDays(
  startDate: IsoDate,
  termDays: number,
  asOf: IsoDate,
): number {
  return Math.min(termDays, Math.max(0, diffDays(startDate, asOf)));
}

/** Porcentaje del plazo transcurrido (0–100). */
export function elapsedPct(
  startDate: IsoDate,
  termDays: number,
  asOf: IsoDate,
): number {
  if (termDays <= 0) return 100;
  return (
    Math.round((elapsedDays(startDate, termDays, asOf) / termDays) * 1000) / 10
  );
}

/** Interés bruto causado a la fecha (valoración), con tope en el vencimiento. */
export function accruedInterestToDate(
  principal: number,
  rateEa: number,
  startDate: IsoDate,
  termDays: number,
  asOf: IsoDate,
): number {
  return round2(
    compoundInterest(principal, rateEa, elapsedDays(startDate, termDays, asOf)),
  );
}

export type CdtDisplayStatus = "ACTIVE" | "MATURED" | "LIQUIDATED";

/** ACTIVE vigente, MATURED vencido pendiente por liquidar, LIQUIDATED liquidado. */
export function cdtStatus(
  today: IsoDate,
  maturity: IsoDate,
  status: "ACTIVE" | "LIQUIDATED",
): CdtDisplayStatus {
  if (status === "LIQUIDATED") return "LIQUIDATED";
  return today >= maturity ? "MATURED" : "ACTIVE";
}

/** Nombre por defecto: "CDT Bancolombia · 180 días". */
export function defaultCdtName(
  institution: string | null,
  termDays: number,
): string {
  return `CDT${institution ? ` ${institution}` : ""} · ${termDays} días`;
}

/**
 * Intereses y retención sugeridos al liquidar en `date`, en pesos enteros (el
 * banco no paga centavos). Al vencimiento o después: la proyección completa;
 * antes: lo causado a esa fecha.
 */
export function suggestedLiquidation(
  terms: CdtTerms & { startDate: IsoDate },
  date: IsoDate,
) {
  const gross =
    date >= maturityDate(terms.startDate, terms.termDays)
      ? cdtProjection(terms).gross
      : accruedInterestToDate(
          terms.principal,
          terms.rateEa,
          terms.startDate,
          terms.termDays,
          date,
        );
  const rounded = Math.round(gross);
  return {
    gross: rounded,
    withholding: Math.round((rounded * terms.withholdingPct) / 100),
  };
}
