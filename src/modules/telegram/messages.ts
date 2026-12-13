import { addDays, formatDate, formatMonth, type IsoDate, type MonthKey } from "@/lib/dates";
import { formatMoney, type CurrencyCode } from "@/lib/money";
import { chatAlias } from "./matching";

/**
 * Textos del bot (HTML de Telegram). Puros para poder probarlos.
 * Todo texto que venga del usuario pasa por `escapeHtml`.
 */

export const BOT_COMMANDS = [
  { command: "gasto", description: "Registrar un gasto: /gasto 25000 almuerzo" },
  { command: "ingreso", description: "Registrar un ingreso: /ingreso 6.667.000 salario" },
  { command: "deshacer", description: "Borrar el último movimiento registrado por chat" },
  { command: "saldo", description: "Saldos de tus cuentas" },
  { command: "resumen", description: "Ingresos y gastos del mes" },
  { command: "ultimos", description: "Últimos 5 movimientos" },
  { command: "cuentas", description: "Cuentas que puedes usar con @" },
  { command: "categorias", description: "Categorías que puedes usar con #" },
  { command: "vincular", description: "Vincular este chat: /vincular CODIGO" },
  { command: "desvincular", description: "Desvincular este chat" },
  { command: "ayuda", description: "Cómo usar el bot" },
] as const;

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function dateLabel(date: IsoDate, today: IsoDate): string {
  if (date === today) return `hoy (${formatDate(date)})`;
  if (date === addDays(today, -1)) return `ayer (${formatDate(date)})`;
  return formatDate(date);
}

export const HELP_TEXT = [
  "<b>¿Cómo registro movimientos?</b>",
  "Escríbeme el monto y una descripción:",
  "• <code>25000 almuerzo</code> → gasto (por defecto)",
  "• <code>g 25k taxi @nequi</code> → gasto desde Nequi",
  "• <code>gasto 120 mil mercado #mercado ayer</code>",
  "• <code>ingreso 6.667.000 salario @bancolombia</code>",
  "• <code>i 1,5M freelance 15/11</code>",
  "• <code>+50000 venta</code> → ingreso",
  "",
  "<b>Pistas</b>",
  "• <code>#categoria</code> elige la categoría (si no, la adivino por la descripción)",
  "• <code>@cuenta</code> elige la cuenta (si no, uso tu cuenta predeterminada)",
  "• Fechas: hoy, ayer, antier, 15/11, 15/11/2026 o 2026-11-15",
  "• Montos: 25000, 25.000, 25k, 25 mil, 1,5M, 2 palos",
  "",
  "<b>Comandos</b>",
  "/saldo · /resumen · /ultimos · /cuentas · /categorias · /deshacer",
].join("\n");

export function startText(linkedName: string | null): string {
  if (linkedName) {
    return `¡Hola, ${escapeHtml(linkedName)}! 👋 Este chat ya está vinculado.\n\n${HELP_TEXT}`;
  }
  return [
    "¡Hola! 👋 Soy tu bot de finanzas personales.",
    "",
    "Para empezar, vincula este chat con tu cuenta:",
    "1. Abre la app → <b>Configuración</b> → <b>Telegram</b>.",
    "2. Toca <b>Generar código</b>.",
    "3. Envíame <code>/vincular CODIGO</code>.",
  ].join("\n");
}

export const NOT_LINKED_TEXT =
  "Este chat no está vinculado 🔒. Genera un código en la app (Configuración → Telegram) y envíame <code>/vincular CODIGO</code>.";

export const GENERIC_ERROR_TEXT = "Uy, algo salió mal 😕. Intenta de nuevo en un momento.";

export const NOT_UNDERSTOOD_TEXT =
  "No entendí el monto 🤔. Prueba con algo como <code>25000 almuerzo</code> o <code>ingreso 1,5M freelance</code>.\nEscribe /ayuda para ver más ejemplos.";

export const INVALID_DATE_TEXT = "Esa fecha no existe 📅. Usa hoy, ayer, antier, 15/11 o 2026-11-15.";

export type EntrySummary = {
  type: "INCOME" | "EXPENSE";
  amount: number;
  currency: CurrencyCode;
  date: IsoDate;
  categoryName: string | null;
  accountName: string;
  note: string | null;
};

export function entryLines(s: EntrySummary, today: IsoDate): string {
  const lines = [
    `${s.type === "INCOME" ? "💰 Ingreso" : "💸 Gasto"}: <b>${escapeHtml(formatMoney(s.amount, s.currency))}</b>`,
    `🏷️ ${s.categoryName ? escapeHtml(s.categoryName) : "Sin categoría"}`,
    `🏦 ${escapeHtml(s.accountName)}`,
    `📅 ${dateLabel(s.date, today)}`,
  ];
  if (s.note) lines.push(`📝 ${escapeHtml(s.note)}`);
  return lines.join("\n");
}

export function recordedText(s: EntrySummary, today: IsoDate, warnings: string[] = []): string {
  const title = s.type === "INCOME" ? "✅ Ingreso registrado" : "✅ Gasto registrado";
  const extra = warnings.length ? `\n\n${warnings.map((w) => `⚠️ ${w}`).join("\n")}` : "";
  return `<b>${title}</b>\n${entryLines(s, today)}${extra}`;
}

export function draftText(s: EntrySummary, today: IsoDate): string {
  return `<b>🤖 Esto fue lo que entendí:</b>\n${entryLines(s, today)}\n\n¿Lo guardo?`;
}

export function undoneText(s: EntrySummary, today: IsoDate): string {
  return `<b>↩️ Movimiento eliminado</b>\n<s>${entryLines(s, today)}</s>`;
}

// ───────────── Consultas ─────────────

export type BalanceLine = {
  name: string;
  currency: CurrencyCode;
  balance: number;
  institutionName: string | null;
};

export function balancesText(accounts: BalanceLine[]): string {
  if (!accounts.length) return "Aún no tienes cuentas. Créalas en la app 🏦.";
  const groups = new Map<string, BalanceLine[]>();
  for (const a of accounts) {
    const key = a.institutionName ?? "Sin entidad";
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  const blocks: string[] = [];
  for (const [institution, items] of groups) {
    const subtotal = items.filter((a) => a.currency === "COP").reduce((sum, a) => sum + a.balance, 0);
    const header =
      items.some((a) => a.currency === "COP") && items.length > 1
        ? `<b>${escapeHtml(institution)}</b> · ${escapeHtml(formatMoney(subtotal))}`
        : `<b>${escapeHtml(institution)}</b>`;
    const lines = items.map((a) => `  • ${escapeHtml(a.name)}: ${escapeHtml(formatMoney(a.balance, a.currency))}`);
    blocks.push([header, ...lines].join("\n"));
  }
  const totalCop = accounts.filter((a) => a.currency === "COP").reduce((sum, a) => sum + a.balance, 0);
  const usd = accounts.filter((a) => a.currency === "USD");
  const totalUsd = usd.reduce((sum, a) => sum + a.balance, 0);
  const footer = [`<b>Total COP: ${escapeHtml(formatMoney(totalCop))}</b>`];
  if (usd.length) footer.push(`<b>Total USD: ${escapeHtml(formatMoney(totalUsd, "USD"))}</b>`);
  return `<b>🏦 Tus saldos</b>\n\n${blocks.join("\n\n")}\n\n${footer.join("\n")}`;
}

export type MonthSummary = {
  month: MonthKey;
  income: number;
  expense: number;
  topCategories: { name: string; amount: number }[];
};

export function monthSummaryText(s: MonthSummary): string {
  const net = s.income - s.expense;
  const lines = [
    `<b>📊 Resumen de ${escapeHtml(formatMonth(s.month))}</b>`,
    "",
    `💰 Ingresos: <b>${escapeHtml(formatMoney(s.income))}</b>`,
    `💸 Gastos: <b>${escapeHtml(formatMoney(s.expense))}</b>`,
    `${net >= 0 ? "🟢" : "🔴"} Neto: <b>${net < 0 ? "−" : ""}${escapeHtml(formatMoney(Math.abs(net)))}</b>`,
  ];
  if (s.topCategories.length) {
    lines.push("", "<b>Top gastos</b>");
    s.topCategories.forEach((c, i) => {
      const pct = s.expense > 0 ? Math.round((c.amount / s.expense) * 100) : 0;
      lines.push(`${i + 1}. ${escapeHtml(c.name)}: ${escapeHtml(formatMoney(c.amount))} (${pct} %)`);
    });
  }
  lines.push("", "<i>Solo cuentas en COP.</i>");
  return lines.join("\n");
}

export type MovementLine = {
  date: IsoDate;
  type: string;
  typeLabel: string;
  amount: number;
  currency: CurrencyCode;
  accountName: string;
  counterpartName: string | null;
  categoryName: string | null;
  note: string | null;
};

const INFLOW_TYPES = new Set(["INCOME", "INVESTMENT_SELL"]);
const SIGNED_TYPES = new Set(["YIELD", "ADJUSTMENT"]);

export function lastMovementsText(rows: MovementLine[]): string {
  if (!rows.length) return "Aún no tienes movimientos 📭.";
  const lines = rows.map((r) => {
    let sign = "−";
    if (r.type === "TRANSFER") sign = "↔ ";
    else if (SIGNED_TYPES.has(r.type)) sign = r.amount >= 0 ? "+" : "−";
    else if (INFLOW_TYPES.has(r.type)) sign = "+";
    const money = `${sign}${formatMoney(Math.abs(r.amount), r.currency)}`;
    const where = r.counterpartName ? `${r.accountName} → ${r.counterpartName}` : r.accountName;
    const label = r.categoryName ?? r.typeLabel;
    const note = r.note ? ` · <i>${escapeHtml(r.note)}</i>` : "";
    return `${formatDate(r.date).slice(0, 5)} · <b>${escapeHtml(money)}</b> · ${escapeHtml(label)} · ${escapeHtml(where)}${note}`;
  });
  return `<b>🧾 Últimos movimientos</b>\n\n${lines.join("\n")}`;
}

export function accountsListText(
  accounts: { id: string; name: string; institutionName: string | null }[],
  defaultAccountId: string | null,
): string {
  if (!accounts.length) return "Aún no tienes cuentas. Créalas en la app 🏦.";
  const lines = accounts.map((a) => {
    const star = a.id === defaultAccountId ? " ⭐" : "";
    const inst = a.institutionName ? ` (${escapeHtml(a.institutionName)})` : "";
    return `• <code>@${escapeHtml(chatAlias(a.name))}</code> — ${escapeHtml(a.name)}${inst}${star}`;
  });
  const institutions = [...new Set(accounts.map((a) => a.institutionName).filter((n): n is string => Boolean(n)))];
  const hint = institutions.length
    ? `\n\nTambién puedes usar la entidad: ${institutions.map((i) => `<code>@${escapeHtml(chatAlias(i))}</code>`).join(", ")}.`
    : "";
  return `<b>🏦 Cuentas para usar con @</b>\n⭐ = predeterminada (se usa si no indicas cuenta)\n\n${lines.join("\n")}${hint}`;
}

export function categoriesListText(categories: { name: string; kind: "INCOME" | "EXPENSE" }[]): string {
  const block = (kind: "INCOME" | "EXPENSE") =>
    categories
      .filter((c) => c.kind === kind)
      .map((c) => `<code>#${escapeHtml(chatAlias(c.name))}</code>`)
      .join(" ");
  const expense = block("EXPENSE");
  const income = block("INCOME");
  return [
    "<b>🏷️ Categorías para usar con #</b>",
    "",
    "<b>Gastos</b>",
    expense || "—",
    "",
    "<b>Ingresos</b>",
    income || "—",
    "",
    "Si no pones #, la adivino por la descripción.",
  ].join("\n");
}

export function linkedText(displayName: string): string {
  return `¡Listo, ${escapeHtml(displayName)}! ✅ Este chat quedó vinculado.\n\n${HELP_TEXT}`;
}
