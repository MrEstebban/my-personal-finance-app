/**
 * Emparejamiento difuso de pistas del bot con categorías y cuentas del
 * usuario. Puro: recibe listas ya cargadas, no toca la BD.
 * Insensible a mayúsculas y tildes ("Educacion" = "Educación").
 */
import { normalizeText } from "@/lib/text";

export type CategoryKindValue = "INCOME" | "EXPENSE";

export type MatchableCategory = { id: string; name: string; kind: CategoryKindValue; keywords: string[] };
export type MatchableAccount = { id: string; name: string; institutionName: string | null };

export type CategoryMatch<C extends MatchableCategory> = {
  category: C | null;
  matchedBy: "hint" | "keyword" | "fallback" | "none";
  /** El usuario escribió #algo y no se encontró. */
  hintUnmatched: boolean;
};

export type AccountMatch<A extends MatchableAccount> = {
  account: A | null;
  matchedBy: "hint" | "default" | "first" | "none";
  hintUnmatched: boolean;
};

// Vive en lib/text.ts (también la usan las tarjetas); se re-exporta por compatibilidad.
export { normalizeText };

function words(value: string): string[] {
  return normalizeText(value).split(" ").filter(Boolean);
}

/** Distancia de Levenshtein (para tolerar errores de tipeo). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = curr;
  }
  return prev[b.length];
}

/** Errores de tipeo tolerados según la longitud de la palabra. */
function typoTolerance(length: number): number {
  if (length >= 8) return 2;
  if (length >= 5) return 1;
  return 0;
}

/**
 * Compara dos palabras: exacta, plural simple o con un error de tipeo. El error
 * de tipeo exige la misma primera letra (casi nunca es la que se escribe mal):
 * así "venta" no se confunde con "renta".
 */
function similarWord(a: string, b: string): number {
  if (a === b) return 3;
  if (a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`) return 2.5;
  const tolerance = typoTolerance(Math.min(a.length, b.length));
  if (tolerance && a[0] === b[0] && levenshtein(a, b) <= tolerance) return 1;
  return 0;
}

/**
 * Puntaje de una pista contra un texto candidato (nombre de categoría,
 * palabra clave, nombre de cuenta…). 0 = no coincide.
 */
export function scoreText(hint: string, candidate: string): number {
  const h = normalizeText(hint);
  const c = normalizeText(candidate);
  if (!h || !c) return 0;
  if (h === c) return 100;
  if (h.length >= 3 && c.startsWith(h)) return 80;
  if (c.length >= 3 && h.startsWith(c)) return 70;
  const cWords = c.split(" ");
  const hWords = h.split(" ");
  if (h.length >= 3 && cWords.some((w) => w.startsWith(h))) return 65;
  if (h.length >= 4 && c.includes(h)) return 55;
  // Palabra por palabra con tolerancia a tipeo ("restaurante" ~ "restaurantes").
  let best = 0;
  for (const hw of hWords) {
    for (const cw of cWords) {
      const s = similarWord(hw, cw);
      if (s > best) best = s;
    }
  }
  return best ? 20 + best * 10 : 0;
}

function fallbackCategory<C extends MatchableCategory>(categories: C[], kind: CategoryKindValue): C | null {
  const of = categories.filter((c) => c.kind === kind);
  const preferred = kind === "EXPENSE" ? "otros gastos" : "otros ingresos";
  return (
    of.find((c) => normalizeText(c.name) === preferred) ??
    of.find((c) => normalizeText(c.name).startsWith("otro")) ??
    null
  );
}

/** Busca palabras clave de categorías dentro de la nota ("almuerzo" → Restaurantes). */
function matchByNote<C extends MatchableCategory>(categories: C[], note: string): C | null {
  const noteNorm = ` ${normalizeText(note)} `;
  const noteWords = words(note);
  if (!noteWords.length) return null;
  let best: { category: C; score: number } | null = null;
  for (const category of categories) {
    const terms = [...category.keywords, category.name];
    for (const term of terms) {
      const t = normalizeText(term);
      if (!t) continue;
      let score = 0;
      if (t.includes(" ")) {
        // Frases ("me pagaron"): deben aparecer completas.
        if (noteNorm.includes(` ${t} `)) score = 4;
      } else {
        for (const w of noteWords) score = Math.max(score, similarWord(w, t));
      }
      if (score && (!best || score > best.score)) best = { category, score };
    }
  }
  return best?.category ?? null;
}

export function matchCategory<C extends MatchableCategory>(
  categories: C[],
  kind: CategoryKindValue,
  hint: string | null,
  note: string | null,
): CategoryMatch<C> {
  const candidates = categories.filter((c) => c.kind === kind);
  let hintUnmatched = false;

  if (hint) {
    let best: { category: C; score: number } | null = null;
    for (const category of candidates) {
      const byName = scoreText(hint, category.name);
      const byKeyword = Math.max(0, ...category.keywords.map((k) => scoreText(hint, k) - 5));
      const score = Math.max(byName, byKeyword);
      if (score > 0 && (!best || score > best.score)) best = { category, score };
    }
    if (best) return { category: best.category, matchedBy: "hint", hintUnmatched: false };
    hintUnmatched = true;
  }

  if (note) {
    const byNote = matchByNote(candidates, note);
    if (byNote) return { category: byNote, matchedBy: "keyword", hintUnmatched };
  }

  const fallback = fallbackCategory(categories, kind);
  return { category: fallback, matchedBy: fallback ? "fallback" : "none", hintUnmatched };
}

/** Puntaje de una pista `@…` contra una cuenta: su nombre o, un poco menos, su entidad. */
export function scoreAccount(hint: string, account: MatchableAccount): number {
  const byName = scoreText(hint, account.name);
  const byInstitution = account.institutionName ? scoreText(hint, account.institutionName) - 5 : 0;
  return Math.max(byName, byInstitution);
}

export function matchAccount<A extends MatchableAccount>(
  accounts: A[],
  hint: string | null,
  defaultAccountId: string | null,
): AccountMatch<A> {
  let hintUnmatched = false;

  if (hint) {
    let bestScore = 0;
    let tied: A[] = [];
    for (const account of accounts) {
      const score = scoreAccount(hint, account);
      if (score <= 0) continue;
      if (score > bestScore) {
        bestScore = score;
        tied = [account];
      } else if (score === bestScore) {
        tied.push(account);
      }
    }
    if (tied.length) {
      // Varias cuentas de la misma entidad: se prefiere la predeterminada.
      const account = tied.find((a) => a.id === defaultAccountId) ?? tied[0];
      return { account, matchedBy: "hint", hintUnmatched: false };
    }
    hintUnmatched = true;
  }

  const byDefault = defaultAccountId ? accounts.find((a) => a.id === defaultAccountId) : undefined;
  if (byDefault) return { account: byDefault, matchedBy: "default", hintUnmatched };
  if (accounts.length) return { account: accounts[0], matchedBy: "first", hintUnmatched };
  return { account: null, matchedBy: "none", hintUnmatched };
}

/** Alias sugerido para escribir en el chat: "Cuidado personal" → "cuidado_personal". */
export function chatAlias(name: string): string {
  return normalizeText(name).replace(/ /g, "_");
}

// ───────────── Tarjetas ─────────────

export type MatchableCard = {
  id: string;
  name: string;
  kind: "CREDIT" | "DEBIT";
  network: "VISA" | "MASTERCARD" | "AMEX" | "OTHER";
  last4: string | null;
};

/** Cómo se escribe cada franquicia en el chat. */
const NETWORK_ALIASES: Record<MatchableCard["network"], string[]> = {
  VISA: ["visa"],
  MASTERCARD: ["mastercard", "master"],
  AMEX: ["amex", "american express"],
  OTHER: [],
};

/**
 * Puntaje de una pista contra una tarjeta: últimos 4 dígitos exactos (100), su nombre o, un poco menos, su
 * franquicia ("@visa"). Los 4 dígitos pueden ir solos o junto al nombre ("visa 4321").
 */
export function scoreCard(hint: string, card: MatchableCard): number {
  const h = normalizeText(hint);
  const digits = h.match(/\b\d{4}\b/)?.[0];
  if (digits && card.last4 === digits) return 100;
  const words = h.replace(/\b\d{4}\b/, " ").trim();
  if (!words) return 0;
  const byName = scoreText(words, card.name);
  const byNetwork = Math.max(0, ...NETWORK_ALIASES[card.network].map((alias) => scoreText(words, alias) - 10));
  return Math.max(byName, byNetwork);
}

/**
 * La tarjeta que mejor coincide con la pista (0 si ninguna). En empate, la de crédito (el uso más común en el chat)
 * y luego la primera.
 */
export function matchCard<C extends MatchableCard>(cards: C[], hint: string | null): { card: C | null; score: number } {
  if (!hint) return { card: null, score: 0 };
  let best: { card: C; score: number } | null = null;
  for (const card of cards) {
    const score = scoreCard(hint, card);
    if (score <= 0) continue;
    if (
      !best ||
      score > best.score ||
      (score === best.score && card.kind === "CREDIT" && best.card.kind !== "CREDIT")
    ) {
      best = { card, score };
    }
  }
  return best ? { card: best.card, score: best.score } : { card: null, score: 0 };
}

/** Alias de una tarjeta para el chat: nombre y, si tiene, los últimos 4 dígitos. */
export function cardAliases(card: MatchableCard): string[] {
  return [chatAlias(card.name), ...(card.last4 ? [card.last4] : [])];
}

// ───────────── Préstamos ─────────────

export type MatchableLoan = { id: string; name: string; counterparty: string };

/** Puntaje mínimo para que una persona coincida: la palabra exacta (o mejor), no un tipeo suelto. */
export const MIN_LOAN_SCORE = 50;

/** Cada palabra de la pista está en el nombre (exacta, plural, con un error de tipeo o como inicio de una palabra). */
function allWordsIn(hint: string, name: string): boolean {
  const nameWords = words(name);
  return words(hint).every((hw) =>
    nameWords.some((nw) => similarWord(hw, nw) > 0 || (hw.length >= 3 && nw.startsWith(hw))),
  );
}

/**
 * El préstamo cuya persona mejor coincide con la pista. Cada palabra de la pista debe estar en el nombre: una pista con
 * otra palabra es otra persona ("Juan Pablo" y "Juan Carlos" no son "Juan", ni "Juan Carlos" es "Juan Pablo").
 * `ambiguous` trae los empatados si hay más de uno (p. ej. dos préstamos con "Juan"); sin coincidencia suficiente,
 * `loan` es null.
 */
export function matchLoan<L extends MatchableLoan>(loans: L[], hint: string): { loan: L | null; ambiguous: L[] } {
  const scored = loans
    .filter((loan) => allWordsIn(hint, loan.counterparty))
    .map((loan) => ({ loan, score: scoreText(hint, loan.counterparty) }))
    .filter((s) => s.score >= MIN_LOAN_SCORE)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return { loan: null, ambiguous: [] };
  const top = scored.filter((s) => s.score === scored[0].score).map((s) => s.loan);
  return top.length > 1 ? { loan: null, ambiguous: top } : { loan: top[0], ambiguous: [] };
}
