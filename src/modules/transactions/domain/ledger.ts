import type { AccountType, TransactionSource, TransactionType } from "@/generated/prisma/enums";

/**
 * Reglas del libro contable único (ver docs/DATA_MODEL.md).
 *
 * Cada Transaction afecta a `accountId` según su tipo, y las transferencias
 * además suman a `counterpartAccountId`. `amount` es positivo salvo en
 * YIELD y ADJUSTMENT, que llevan signo.
 */

const INFLOW: ReadonlySet<TransactionType> = new Set(["INCOME", "INVESTMENT_SELL"]);
const SIGNED: ReadonlySet<TransactionType> = new Set(["YIELD", "ADJUSTMENT"]);

/** Efecto de un movimiento sobre su cuenta principal. */
export function accountDelta(type: TransactionType, amount: number): number {
  if (SIGNED.has(type)) return amount;
  return INFLOW.has(type) ? amount : -amount;
}

/** Efecto de una transferencia sobre la cuenta destino. */
export function counterpartDelta(amount: number, counterpartAmount: number | null): number {
  return counterpartAmount ?? amount;
}

/** Tipos que cuentan como "ingreso" o "gasto" en los reportes de flujo de caja. */
export const CASHFLOW_TYPES = ["INCOME", "EXPENSE"] as const satisfies TransactionType[];

/** SQL equivalente a `accountDelta`, para agregaciones en la BD. Mantener sincronizado. */
export const SQL_ACCOUNT_DELTA = `CASE WHEN t.type IN ('INCOME','INVESTMENT_SELL','YIELD','ADJUSTMENT') THEN t.amount ELSE -t.amount END`;

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  INCOME: "Ingreso",
  EXPENSE: "Gasto",
  TRANSFER: "Transferencia",
  YIELD: "Rendimiento",
  TAX: "Impuesto",
  FEE: "Comisión",
  ADJUSTMENT: "Ajuste",
  INVESTMENT_BUY: "Compra inversión",
  INVESTMENT_SELL: "Venta inversión",
};

export const TRANSACTION_SOURCE_LABELS: Record<TransactionSource, string> = {
  WEB: "Web",
  TELEGRAM: "Telegram",
  SYSTEM: "Automático",
};

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  BANK: "Cuenta bancaria",
  WALLET: "Billetera digital",
  CASH: "Efectivo",
  POCKET: "Cajita",
  CDT: "CDT",
  FUND: "Fondo (FIC)",
  BROKERAGE: "Inversiones",
  CREDIT_CARD: "Tarjeta de crédito",
  LOAN_RECEIVABLE: "Préstamo que me deben",
  LOAN_PAYABLE: "Préstamo que debo",
};

/** Tipos de cuenta que se gestionan en "Cuentas"; el resto tiene su propia sección. */
export const BASIC_ACCOUNT_TYPES = ["BANK", "WALLET", "CASH"] as const satisfies AccountType[];

/** Cuentas de préstamos entre personas (D-31): me deben (activo) y debo (pasivo, saldo negativo). */
export const LOAN_ACCOUNT_TYPES = ["LOAN_RECEIVABLE", "LOAN_PAYABLE"] as const satisfies AccountType[];

export const ACCOUNT_TYPE_ROUTES: Record<AccountType, string> = {
  BANK: "/cuentas",
  WALLET: "/cuentas",
  CASH: "/cuentas",
  POCKET: "/cajitas",
  CDT: "/cdts",
  FUND: "/fondos",
  BROKERAGE: "/inversiones",
  CREDIT_CARD: "/tarjetas",
  LOAN_RECEIVABLE: "/prestamos",
  LOAN_PAYABLE: "/prestamos",
};
