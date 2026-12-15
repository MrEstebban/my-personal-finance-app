import { addDays, isIsoDate, type IsoDate } from "@/lib/dates";
import { parseAmountText } from "@/lib/money";

/**
 * Intérprete determinista de mensajes del bot (sin IA).
 *
 *   gasto 25000 almuerzo            → gasto de 25.000, nota "almuerzo"
 *   g 25k almuerzo #comida @nequi    → con pista de categoría y cuenta
 *   ingreso 6.667.000 salario        → ingreso
 *   i 1,5M freelance ayer            → ingreso con fecha relativa
 *   25000 taxi                       → sin palabra clave: gasto
 *   +50000 venta                     → signo + : ingreso
 *   /gasto … · /ingreso …            → comandos equivalentes
 *
 * Fechas: hoy, ayer, antier, 15/11, 15/11/2026, 2026-11-15.
 * `#palabra` = categoría, `@palabra` = cuenta (`_` se lee como espacio).
 */

export type EntryType = "INCOME" | "EXPENSE";

export type ParsedEntry = {
  type: EntryType;
  /** true si el usuario indicó el tipo (palabra clave, comando o signo). */
  explicitType: boolean;
  amount: number;
  date: IsoDate;
  categoryHint: string | null;
  accountHint: string | null;
  note: string | null;
};

export type ParseFailure = "empty" | "no_amount" | "invalid_date";

export type ParseResult = { ok: true; entry: ParsedEntry } | { ok: false; reason: ParseFailure };

const EXPENSE_WORDS = new Set(["gasto", "gaste", "gasté", "g", "pague", "pagué", "compre", "compré"]);
const INCOME_WORDS = new Set(["ingreso", "i", "recibi", "recibí", "me pagaron"]);
const COMMANDS: Record<string, EntryType> = { gasto: "EXPENSE", g: "EXPENSE", ingreso: "INCOME", i: "INCOME" };

/** Palabras que pueden ir separadas del número: "25 mil", "1.5 millones", "2 palos". */
const AMOUNT_SUFFIXES = new Set([
  "k",
  "mil",
  "m",
  "millon",
  "millón",
  "millones",
  "mill",
  "palo",
  "palos",
  "luca",
  "lucas",
]);

/** Conectores que sobran al inicio de la nota: "25000 en almuerzo" → "almuerzo". */
const LEADING_FILLERS = new Set(["en", "de", "del", "por", "para", "a", "al", "el", "la", "los", "las", "un", "una"]);

const RELATIVE_DATES: Record<string, number> = { hoy: 0, ayer: -1, antier: -2, anteayer: -2, antes_de_ayer: -2 };

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

/** Convierte una pista `#cuidado_personal` en "cuidado personal". */
function cleanHint(raw: string): string | null {
  const hint = raw
    .slice(1)
    .replace(/[_-]+/g, " ")
    .replace(/[.,;:!?]+$/, "")
    .trim();
  return hint ? hint : null;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Interpreta un token de fecha; `undefined` si no es fecha, `null` si parece fecha pero es inválida. */
export function parseDateToken(token: string, today: IsoDate): IsoDate | null | undefined {
  const t = stripAccents(token.toLowerCase()).replace(/[.,;:!?]+$/, "");
  if (t in RELATIVE_DATES) return addDays(today, RELATIVE_DATES[t]);

  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const value = `${iso[1]}-${pad(Number(iso[2]))}-${pad(Number(iso[3]))}`;
    return isValidCalendarDate(value) ? value : null;
  }

  const dmy = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = dmy[3] ? Number(dmy[3]) : Number(today.slice(0, 4));
    if (dmy[3]?.length === 2) year += 2000;
    let value = `${year}-${pad(month)}-${pad(day)}`;
    if (!isValidCalendarDate(value)) return null;
    // Sin año y en el futuro: casi siempre es del año pasado (28/12 escrito en enero).
    if (!dmy[3] && value > today) {
      value = `${year - 1}-${pad(month)}-${pad(day)}`;
      if (!isValidCalendarDate(value)) return null;
    }
    return value;
  }
  return undefined;
}

function isValidCalendarDate(value: string): boolean {
  if (!isIsoDate(value)) return false;
  // Date.parse acepta 2026-02-31 y lo corre de mes: se verifica ida y vuelta.
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

/** Quita el comando inicial (/gasto, /g@MiBot…) y devuelve el tipo que implica. */
function stripCommand(text: string): { rest: string; type: EntryType | null } {
  const match = text.match(/^\/([a-záéíóú]+)(?:@\w+)?(?:\s+|$)/i);
  if (!match) return { rest: text, type: null };
  const type = COMMANDS[stripAccents(match[1].toLowerCase())] ?? null;
  return { rest: text.slice(match[0].length), type };
}

function looksLikeAmount(token: string): boolean {
  return /^[+-]?\$?\d/.test(token);
}

export function parseEntry(input: string, today: IsoDate): ParseResult {
  const text = input.replace(/\s+/g, " ").trim();
  if (!text) return { ok: false, reason: "empty" };

  const command = stripCommand(text);
  let type: EntryType | null = command.type;
  const tokens = command.rest.split(" ").filter(Boolean);
  if (!tokens.length) return { ok: false, reason: command.type ? "no_amount" : "empty" };

  // Palabra clave de tipo, solo como primera palabra.
  if (!type) {
    const first = stripAccents(tokens[0].toLowerCase());
    const twoWords = tokens.length > 1 ? `${first} ${stripAccents(tokens[1].toLowerCase())}` : "";
    if (INCOME_WORDS.has(twoWords)) {
      type = "INCOME";
      tokens.splice(0, 2);
    } else if (EXPENSE_WORDS.has(first) || EXPENSE_WORDS.has(tokens[0].toLowerCase())) {
      type = "EXPENSE";
      tokens.shift();
    } else if (INCOME_WORDS.has(first) || INCOME_WORDS.has(tokens[0].toLowerCase())) {
      type = "INCOME";
      tokens.shift();
    }
  }

  let amount: number | null = null;
  let date: IsoDate | null = null;
  let invalidDate = false;
  let categoryHint: string | null = null;
  let accountHint: string | null = null;
  const noteWords: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (token.length > 1 && token.startsWith("#")) {
      categoryHint ??= cleanHint(token);
      continue;
    }
    if (token.length > 1 && token.startsWith("@")) {
      accountHint ??= cleanHint(token);
      continue;
    }

    // "$ 25.000": el signo pesos suelto se ignora.
    if (token === "$") continue;

    if (amount === null && looksLikeAmount(token)) {
      let raw = token;
      let sign: "+" | "-" | null = null;
      if (raw.startsWith("+") || raw.startsWith("-")) {
        sign = raw[0] as "+" | "-";
        raw = raw.slice(1);
      }
      const next = tokens[i + 1]?.toLowerCase();
      let consumedNext = false;
      if (next && AMOUNT_SUFFIXES.has(next) && /^\$?[\d.,]+$/.test(raw)) {
        raw = `${raw}${stripAccents(next)}`;
        consumedNext = true;
      }
      const value = parseAmountText(raw);
      if (value !== null) {
        amount = value;
        if (sign && !type) type = sign === "+" ? "INCOME" : "EXPENSE";
        if (consumedNext) i++;
        continue;
      }
    }

    // "antes de ayer"
    if (
      date === null &&
      token.toLowerCase() === "antes" &&
      tokens[i + 1]?.toLowerCase() === "de" &&
      tokens[i + 2]?.toLowerCase() === "ayer"
    ) {
      date = addDays(today, -2);
      i += 2;
      continue;
    }

    if (date === null) {
      const parsed = parseDateToken(token, today);
      if (parsed === null) {
        invalidDate = true;
        continue;
      }
      if (parsed !== undefined) {
        date = parsed;
        continue;
      }
    }

    noteWords.push(token);
  }

  if (amount === null) return { ok: false, reason: "no_amount" };
  if (invalidDate && date === null) return { ok: false, reason: "invalid_date" };

  while (noteWords.length && LEADING_FILLERS.has(noteWords[0].toLowerCase())) noteWords.shift();
  const note = noteWords.join(" ").trim().slice(0, 300);

  return {
    ok: true,
    entry: {
      type: type ?? "EXPENSE",
      explicitType: type !== null,
      amount,
      date: date ?? today,
      categoryHint,
      accountHint,
      note: note || null,
    },
  };
}
