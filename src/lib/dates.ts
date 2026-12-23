/**
 * Utilidades de fechas contables.
 *
 * Las fechas de negocio (movimientos, CDTs, snapshots) se manejan como
 * strings ISO `YYYY-MM-DD` sin hora ni zona horaria. Así evitamos el error
 * clásico de que un gasto del 31 a las 9 p.m. (Colombia) quede el día 1
 * porque el servidor (Vercel) corre en UTC.
 *
 * En la BD se guardan como `@db.Date`; Prisma las devuelve como Date a
 * medianoche UTC, por eso `fromDbDate` / `toDbDate` trabajan en UTC.
 */

export const APP_TIMEZONE = "America/Bogota";
export const APP_LOCALE = "es-CO";

export type IsoDate = string; // "2026-12-13"
export type MonthKey = string; // "2026-12"

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export function isIsoDate(value: string): value is IsoDate {
  return ISO_RE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** Fecha de hoy en Colombia. */
export function todayIso(now: Date = new Date()): IsoDate {
  // en-CA formatea como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function toDbDate(iso: IsoDate): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function fromDbDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  return fromDbDate(new Date(toDbDate(iso).getTime() + days * DAY_MS));
}

/** Días calendario de `from` a `to` (positivo si `to` es posterior). */
export function diffDays(from: IsoDate, to: IsoDate): number {
  return Math.round((toDbDate(to).getTime() - toDbDate(from).getTime()) / DAY_MS);
}

export function monthKey(iso: IsoDate): MonthKey {
  return iso.slice(0, 7);
}

export function isMonthKey(value: string): value is MonthKey {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function addMonths(key: MonthKey, months: number): MonthKey {
  const [y, m] = key.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Suma meses a una fecha conservando el día (ajustado al último día del mes). */
export function addMonthsToDate(iso: IsoDate, months: number): IsoDate {
  const day = Number(iso.slice(8, 10));
  const key = addMonths(monthKey(iso), months);
  const last = Number(monthRange(key).to.slice(8, 10));
  return `${key}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** Primer y último día del mes. */
export function monthRange(key: MonthKey): { from: IsoDate; to: IsoDate } {
  const from = `${key}-01`;
  const to = addDays(`${addMonths(key, 1)}-01`, -1);
  return { from, to };
}

/** El día `day` (1–31) de un mes, o el último día si el mes es más corto (31 → 30/04, 28/02). */
export function dayInMonth(month: MonthKey, day: number): IsoDate {
  const last = monthRange(month).to;
  return Number(last.slice(8, 10)) < day ? last : `${month}-${String(day).padStart(2, "0")}`;
}

/** Lista de `count` meses terminando en `end` (incluido), del más antiguo al más reciente. */
export function lastMonths(end: MonthKey, count: number): MonthKey[] {
  return Array.from({ length: count }, (_, i) => addMonths(end, i - count + 1));
}

export function minDate(a: IsoDate, b: IsoDate): IsoDate {
  return a < b ? a : b;
}

export function maxDate(a: IsoDate, b: IsoDate): IsoDate {
  return a > b ? a : b;
}

// ───────────── Formato para UI ─────────────

export function formatDate(iso: IsoDate): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function formatDateLong(iso: IsoDate): string {
  return new Intl.DateTimeFormat(APP_LOCALE, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(toDbDate(iso));
}

export function formatMonth(key: MonthKey): string {
  return new Intl.DateTimeFormat(APP_LOCALE, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(toDbDate(`${key}-01`));
}

export function formatMonthShort(key: MonthKey): string {
  const label = new Intl.DateTimeFormat(APP_LOCALE, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(toDbDate(`${key}-01`));
  return label.replace(".", "");
}
