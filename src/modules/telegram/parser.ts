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
 *   venta 50000 bicicleta            → "venta"/"vendí" al inicio: ingreso (la palabra queda en la nota)
 *   taxi 2 personas 20000            → con varios números, el que parece dinero (o el mayor): 20.000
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
/** Palabras al inicio que indican ingreso pero también describen el movimiento: se quedan en la nota ("venta" → Ventas). */
const INCOME_NOTE_WORDS = new Set(["venta", "vendi", "vendimos"]);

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

type AmountToken = {
  value: number;
  sign: "+" | "-" | null;
  /** Se usó también la palabra siguiente ("25 mil"). */
  consumedNext: boolean;
  /** Tiene marca de dinero: signo, $, sufijo (k, mil, M, palos…) o separador de miles. */
  marked: boolean;
};

/** Intenta leer un monto en `tokens[i]` (y su sufijo en `tokens[i + 1]`). */
function readAmount(tokens: string[], i: number): AmountToken | null {
  const token = tokens[i];
  if (!looksLikeAmount(token)) return null;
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
  if (value === null) return null;
  const marked =
    sign !== null ||
    consumedNext ||
    raw.startsWith("$") ||
    tokens[i - 1] === "$" ||
    /[a-z]/i.test(raw) ||
    /^\$?\d{1,3}([.,]\d{3})+([.,]\d+)?$/.test(raw);
  return { value, sign, consumedNext, marked };
}

/**
 * Posición del monto cuando el mensaje trae varios números ("taxi 2 personas
 * 20000"): primero los que tienen marca de dinero y, entre ellos (o si ninguno
 * la tiene), el mayor; en empate, el primero. Los demás números quedan en la nota.
 */
function pickAmountIndex(tokens: string[]): number | null {
  let best: { index: number; amount: AmountToken } | null = null;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].startsWith("#") || tokens[i].startsWith("@")) continue;
    const amount = readAmount(tokens, i);
    if (!amount) continue;
    const better =
      !best ||
      (amount.marked && !best.amount.marked) ||
      (amount.marked === best.amount.marked && amount.value > best.amount.value);
    if (better) best = { index: i, amount };
    if (amount.consumedNext) i++;
  }
  return best?.index ?? null;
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
    } else if (INCOME_NOTE_WORDS.has(first)) {
      type = "INCOME";
    }
  }

  const amountIndex = pickAmountIndex(tokens);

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

    if (i === amountIndex) {
      const read = readAmount(tokens, i)!;
      amount = read.value;
      if (read.sign && !type) type = read.sign === "+" ? "INCOME" : "EXPENSE";
      if (read.consumedNext) i++;
      continue;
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

// ───────────── Pago de tarjeta ─────────────

/**
 *   pago tarjeta visa minimo @nomina   → pago mínimo de la Visa desde Nómina
 *   pagar tarjeta 4321 total           → pago total del extracto
 *   pago tarjeta master deuda          → pago total de la deuda (incluye lo del periodo en curso)
 *   pagué la tarjeta nu 200k ayer      → abono de 200.000 con fecha de ayer
 *   /pagar visa min                    → comando equivalente
 *
 * Empieza con pago/pagar/pagué (+ "de", "la") y "tarjeta" (en /pagar, "tarjeta" es opcional). Lo demás: la tarjeta
 * (nombre, últimos 4 dígitos o franquicia), el tipo o el monto, `@cuenta de origen` y la fecha.
 */

export type CardPaymentKindText = "MINIMUM" | "STATEMENT_TOTAL" | "FULL_BALANCE" | "PARTIAL";

export type ParsedCardPayment = {
  cardHint: string | null;
  kind: CardPaymentKindText;
  /** Solo en un abono (PARTIAL). */
  amount: number | null;
  accountHint: string | null;
  date: IsoDate;
};

export type CardPaymentParse =
  { ok: true; payment: ParsedCardPayment } | { ok: false; reason: "not_payment" | "no_kind" | "invalid_date" };

const PAY_WORDS = new Set(["pago", "pagar", "pague", "pagare", "abono", "abonar", "abone"]);
const PAY_FILLERS = new Set(["de", "la", "a", "mi", "el"]);
const KIND_WORDS: Record<string, Exclude<CardPaymentKindText, "PARTIAL">> = {
  minimo: "MINIMUM",
  min: "MINIMUM",
  total: "STATEMENT_TOTAL",
  extracto: "STATEMENT_TOTAL",
  deuda: "FULL_BALANCE",
  todo: "FULL_BALANCE",
  toda: "FULL_BALANCE",
};

/** ¿El mensaje es un pago de tarjeta? Si no empieza como uno, devuelve `not_payment` (se trata como movimiento). */
export function parseCardPayment(input: string, today: IsoDate): CardPaymentParse {
  const text = input.replace(/\s+/g, " ").trim();
  const command = text.match(/^\/pagar(?:@\w+)?(?:\s+|$)/i);
  let tokens = (command ? text.slice(command[0].length) : text).split(" ").filter(Boolean);
  const word = (i: number) => stripAccents(tokens[i]?.toLowerCase() ?? "");

  if (!command) {
    // pago [de] [la] tarjeta …
    if (!PAY_WORDS.has(word(0))) return { ok: false, reason: "not_payment" };
    let i = 1;
    while (PAY_FILLERS.has(word(i))) i++;
    if (word(i) !== "tarjeta") return { ok: false, reason: "not_payment" };
    tokens = tokens.slice(i + 1);
  } else if (word(0) === "tarjeta") {
    tokens = tokens.slice(1);
  }

  let kind: CardPaymentKindText | null = null;
  let amount: number | null = null;
  let accountHint: string | null = null;
  let date: IsoDate | null = null;
  let invalidDate = false;
  const cardWords: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const plain = stripAccents(token.toLowerCase()).replace(/[.,;:!?]+$/, "");
    if (token.length > 1 && token.startsWith("@")) {
      accountHint ??= cleanHint(token);
      continue;
    }
    // El primer tipo manda; los siguientes ("toda la deuda") se consumen sin cambiarlo.
    if (plain in KIND_WORDS) {
      kind ??= KIND_WORDS[plain];
      continue;
    }
    // "desde @nomina", "de la deuda", "tarjeta de crédito": palabras que no son parte del nombre de la tarjeta.
    if (PAY_FILLERS.has(plain) || plain === "desde" || plain === "pago" || plain === "credito") continue;
    // Últimos 4 dígitos: un número de 4 cifras sin marca de dinero es la tarjeta, no un monto.
    if (/^\d{4}$/.test(plain) && !cardWords.some((w) => /^\d{4}$/.test(w))) {
      cardWords.push(plain);
      continue;
    }
    if (amount === null && !kind) {
      const read = readAmount(tokens, i);
      if (read) {
        amount = read.value;
        if (read.consumedNext) i++;
        continue;
      }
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
    cardWords.push(token);
  }

  if (invalidDate && date === null) return { ok: false, reason: "invalid_date" };
  if (!kind && amount === null) return { ok: false, reason: "no_kind" };
  const cardHint = cardWords.join(" ").trim();
  return {
    ok: true,
    payment: {
      cardHint: cardHint || null,
      kind: kind ?? "PARTIAL",
      amount: kind ? null : amount,
      accountHint,
      date: date ?? today,
    },
  };
}

// ───────────── Préstamos entre personas (D-34) ─────────────

/**
 *   juan me pagó 200k @nequi        → abono a lo que me debe Juan (llega a Nequi)
 *   le pagué a mamá 300k @nomina    → abono a lo que le debo a Mamá (sale de Nómina)
 *   le presté 500k a juan @nequi    → le presto a Juan (préstamo nuevo o más)
 *   mamá me prestó 1M al 2%         → me presta Mamá (al 2 % mensual si es nuevo)
 *
 * El verbo decide el tipo; lo demás: la persona, el monto, `@cuenta`, la fecha y, en un préstamo, la tasa ("al 2%").
 */

export type LoanMessageKind = "PAYMENT_IN" | "PAYMENT_OUT" | "LEND" | "BORROW";

export type ParsedLoanMessage = {
  kind: LoanMessageKind;
  personHint: string;
  amount: number;
  accountHint: string | null;
  date: IsoDate;
  /** Tasa mensual en % ("al 2%"), solo para un préstamo nuevo. */
  monthlyRatePct: number | null;
};

export type LoanMessageParse =
  | { ok: true; loan: ParsedLoanMessage }
  | { ok: false; reason: "not_loan" | "no_amount" | "no_person" | "invalid_date"; kind?: LoanMessageKind };

/** Verbos después de "me" (me pagó, me prestó) y de "le" (le pagué, le presté). */
const LOAN_VERBS_ME: Record<string, LoanMessageKind> = {
  pago: "PAYMENT_IN",
  abono: "PAYMENT_IN",
  devolvio: "PAYMENT_IN",
  presto: "BORROW",
};
const LOAN_VERBS_LE: Record<string, LoanMessageKind> = {
  pague: "PAYMENT_OUT",
  abone: "PAYMENT_OUT",
  devolvi: "PAYMENT_OUT",
  preste: "LEND",
};
const LOAN_FILLERS = new Set(["a", "al", "de", "del", "la", "el", "mi", "desde", "en", "con", "interes", "mensual"]);
/** Después de la persona: lo que sigue es una nota ("… a juan para el arriendo"), no parte del nombre. */
const LOAN_PERSON_STOPS = new Set(["para", "por", "porque", "que", "pues"]);
/** Un tipo explícito al inicio ("i juan me pagó 200k", "/g …") manda: es un movimiento, no un préstamo. */
const EXPLICIT_TYPE = new Set(["i", "g", "ingreso", "gasto"]);

/** Encuentra el verbo de préstamo (y dónde está) o null si el mensaje no habla de un préstamo. */
function findLoanVerb(words: string[]): { kind: LoanMessageKind; start: number; length: number } | null {
  for (let i = 0; i < words.length - 1; i++) {
    if (words[i] === "me" && words[i + 1] in LOAN_VERBS_ME)
      return { kind: LOAN_VERBS_ME[words[i + 1]], start: i, length: 2 };
    if (words[i] === "le" && words[i + 1] in LOAN_VERBS_LE)
      return { kind: LOAN_VERBS_LE[words[i + 1]], start: i, length: 2 };
  }
  // "presté 500k a juan" (sin "le") también es prestar.
  if (words[0] === "preste") return { kind: "LEND", start: 0, length: 1 };
  return null;
}

/** ¿El mensaje es de un préstamo? Si no hay un verbo de préstamo, `not_loan` (se trata como movimiento). */
export function parseLoanMessage(input: string, today: IsoDate): LoanMessageParse {
  const tokens = input.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const words = tokens.map((t) => stripAccents(t.toLowerCase()).replace(/[.,;:!?]+$/, ""));
  if (words.length && EXPLICIT_TYPE.has(words[0].replace(/^\//, "").replace(/@.*$/, ""))) {
    return { ok: false, reason: "not_loan" };
  }
  const verb = findLoanVerb(words);
  if (!verb) return { ok: false, reason: "not_loan" };

  let amount: number | null = null;
  let accountHint: string | null = null;
  let date: IsoDate | null = null;
  let invalidDate = false;
  let monthlyRatePct: number | null = null;
  // La persona es el primer grupo seguido de palabras libres (antes o después del verbo): el verbo, el monto, la
  // cuenta, la fecha, la tasa o "para…" lo cierran y lo que sobre después no cuenta ("juan me pagó 200k de la deuda").
  const person: string[] = [];
  let personClosed = false;
  const closePerson = () => {
    if (person.length) personClosed = true;
  };

  for (let i = 0; i < tokens.length; i++) {
    if (i >= verb.start && i < verb.start + verb.length) {
      closePerson();
      continue;
    }
    const token = tokens[i];
    const word = words[i];
    if (token.length > 1 && token.startsWith("@")) {
      accountHint ??= cleanHint(token);
      closePerson();
      continue;
    }
    // Tasa: "2%", "1,5%" o "2 %".
    const rate =
      word.match(/^(\d+(?:[.,]\d+)?)%$/) ?? (words[i + 1] === "%" ? word.match(/^(\d+(?:[.,]\d+)?)$/) : null);
    if (rate) {
      monthlyRatePct ??= Number(rate[1].replace(",", "."));
      if (words[i + 1] === "%") i++;
      closePerson();
      continue;
    }
    if (LOAN_FILLERS.has(word)) continue;
    if (LOAN_PERSON_STOPS.has(word)) {
      closePerson();
      continue;
    }
    if (amount === null) {
      const read = readAmount(tokens, i);
      if (read) {
        amount = read.value;
        if (read.consumedNext) i++;
        closePerson();
        continue;
      }
    }
    if (date === null) {
      const parsed = parseDateToken(token, today);
      if (parsed === null) {
        invalidDate = true;
        continue;
      }
      if (parsed !== undefined) {
        date = parsed;
        closePerson();
        continue;
      }
    }
    if (!personClosed) person.push(token.replace(/[.,;:!?]+$/, ""));
  }

  const personHint = person.join(" ").trim();
  // "me pagaron 500k" sin persona es un ingreso normal; prestar sin persona necesita saber a quién.
  if (!personHint) {
    return verb.kind === "LEND" || verb.kind === "BORROW"
      ? { ok: false, reason: "no_person", kind: verb.kind }
      : { ok: false, reason: "not_loan" };
  }
  if (invalidDate && date === null) return { ok: false, reason: "invalid_date", kind: verb.kind };
  if (amount === null || amount <= 0) return { ok: false, reason: "no_amount", kind: verb.kind };
  return {
    ok: true,
    loan: { kind: verb.kind, personHint, amount, accountHint, date: date ?? today, monthlyRatePct },
  };
}
