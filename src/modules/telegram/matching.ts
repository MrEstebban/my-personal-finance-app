/**
 * Emparejamiento difuso de pistas del bot con categorías y cuentas del
 * usuario. Puro: recibe listas ya cargadas, no toca la BD.
 * Insensible a mayúsculas y tildes ("Educacion" = "Educación").
 */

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

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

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
      const byName = scoreText(hint, account.name);
      const byInstitution = account.institutionName ? scoreText(hint, account.institutionName) - 5 : 0;
      const score = Math.max(byName, byInstitution);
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
