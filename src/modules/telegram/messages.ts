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
  { command: "tarjetas", description: "Deuda, cupo, corte y pago mínimo de tus tarjetas" },
  { command: "pagar", description: "Pagar una tarjeta: /pagar visa minimo @nomina" },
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
  "• <code>@tarjeta</code> paga con una tarjeta: por nombre, últimos 4 dígitos (<code>@4321</code>) o franquicia (<code>@visa</code>)",
  "• Fechas: hoy, ayer, antier, 15/11, 15/11/2026 o 2026-11-15",
  "• Montos: 25000, 25.000, 25k, 25 mil, 1,5M, 2 palos",
  "",
  "<b>Tarjetas</b>",
  "• <code>pago tarjeta visa minimo @nomina</code> → pago mínimo",
  "• <code>pago tarjeta 4321 total</code> → total del extracto",
  "• <code>pago tarjeta visa deuda</code> → toda la deuda",
  "• <code>pago tarjeta visa 200k</code> → abono",
  "Siempre te pido confirmar antes de pagar.",
  "",
  "<b>Comandos</b>",
  "/saldo · /resumen · /ultimos · /cuentas · /categorias · /tarjetas · /pagar · /deshacer",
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
  /** Tarjeta con la que se pagó ("Visa Oro •••• 4321"), si hubo. */
  cardLabel?: string | null;
  note: string | null;
};

export function entryLines(s: EntrySummary, today: IsoDate): string {
  const lines = [
    `${s.type === "INCOME" ? "💰 Ingreso" : "💸 Gasto"}: <b>${escapeHtml(formatMoney(s.amount, s.currency))}</b>`,
    `🏷️ ${s.categoryName ? escapeHtml(s.categoryName) : "Sin categoría"}`,
    s.cardLabel ? `💳 ${escapeHtml(s.cardLabel)}` : `🏦 ${escapeHtml(s.accountName)}`,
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

// ───────────── Tarjetas ─────────────

export type StatementStatusText = "NOTHING_DUE" | "PENDING" | "MINIMUM_COVERED" | "PARTIAL" | "PAID" | "OVERDUE";

const STATUS_TEXT: Record<StatementStatusText, string> = {
  NOTHING_DUE: "✅ Sin saldo por pagar",
  PENDING: "🕒 Pendiente",
  MINIMUM_COVERED: "🛡️ Mínimo cubierto",
  PARTIAL: "◐ Pago parcial",
  PAID: "✅ Pagado",
  OVERDUE: "⚠️ Vencido",
};

export type CardLine = {
  name: string;
  /** "Visa •••• 4321". */
  label: string;
  kind: "CREDIT" | "DEBIT";
  /** Débito: la cuenta que debita. */
  accountName: string;
  debt: number;
  creditInFavor: number;
  /** Capital de compras a cuotas aún sin facturar (está en la deuda, no en el extracto). */
  deferred: number;
  available: number | null;
  creditLimit: number | null;
  nextClosing: IsoDate | null;
  /** El extracto que se paga hoy (cerrado o estimado). */
  statement: {
    closingDate: IsoDate;
    dueDate: IsoDate;
    balance: number;
    minimumPayment: number | null;
    minimumRemaining: number | null;
    remaining: number;
    status: StatementStatusText;
    estimated: boolean;
  } | null;
  /** Débito: lo gastado este mes con la tarjeta. */
  spentThisMonth: number | null;
};

function creditCardBlock(c: CardLine): string {
  const money = (n: number) => escapeHtml(formatMoney(n));
  const lines = [`<b>💳 ${escapeHtml(c.name)}</b> · ${escapeHtml(c.label)}`];
  lines.push(
    c.creditInFavor > 0 ? `Saldo a favor: <b>${money(c.creditInFavor)}</b>` : `Debes: <b>${money(c.debt)}</b>`,
  );
  if (c.deferred > 0) lines.push(`Diferido a cuotas: ${money(c.deferred)} (aún sin facturar)`);
  if (c.creditLimit !== null && c.available !== null) {
    lines.push(`Cupo disponible: ${money(c.available)} de ${money(c.creditLimit)}`);
  }
  if (c.nextClosing) lines.push(`Próximo corte: ${formatDate(c.nextClosing)}`);
  const s = c.statement;
  if (s && s.balance > 0) {
    const estimated = s.estimated ? " (estimado)" : "";
    lines.push(`Extracto del ${formatDate(s.closingDate)}${estimated}: ${money(s.balance)}`);
    lines.push(`Fecha límite: ${formatDate(s.dueDate)}`);
    if (s.minimumPayment !== null) {
      const left = s.minimumRemaining ? ` (faltan ${money(s.minimumRemaining)})` : "";
      lines.push(`Pago mínimo: ${money(s.minimumPayment)}${left}`);
    } else {
      lines.push("Pago mínimo: sin registrar (cópialo del extracto en la app)");
    }
    lines.push(STATUS_TEXT[s.status]);
  }
  return lines.join("\n");
}

/** /tarjetas: cada tarjeta de crédito con deuda, cupo, corte, fecha límite, mínimo y estado; luego las de débito. */
export function cardsText(cards: CardLine[]): string {
  if (!cards.length) return "Aún no tienes tarjetas 💳. Créalas en la app (Tarjetas).";
  const credit = cards.filter((c) => c.kind === "CREDIT");
  const debit = cards.filter((c) => c.kind === "DEBIT");
  const blocks = credit.map(creditCardBlock);
  if (debit.length) {
    const lines = debit.map((c) => {
      const spent = c.spentThisMonth ? ` · este mes ${escapeHtml(formatMoney(c.spentThisMonth))}` : "";
      return `• ${escapeHtml(c.name)} (${escapeHtml(c.label)}) → ${escapeHtml(c.accountName)}${spent}`;
    });
    blocks.push(["<b>Débito</b>", ...lines].join("\n"));
  }
  const total = credit.reduce((sum, c) => sum + c.debt, 0);
  const footer = credit.length > 1 ? `\n\n<b>Deuda total: ${escapeHtml(formatMoney(total))}</b>` : "";
  return `<b>💳 Tus tarjetas</b>\n\n${blocks.join("\n\n")}${footer}\n\nPara pagar: <code>pago tarjeta ${escapeHtml(
    credit[0] ? chatAlias(credit[0].name) : "visa",
  )} minimo</code>`;
}

export type CardPaymentSummary = {
  cardName: string;
  cardLabel: string;
  kindLabel: string;
  /** Monto (calculado o escrito). */
  amount: number;
  fromAccountName: string;
  date: IsoDate;
  /** El extracto que paga, si hay. */
  statement: { closingDate: IsoDate; dueDate: IsoDate; estimated: boolean } | null;
};

function paymentLines(s: CardPaymentSummary, today: IsoDate): string {
  const lines = [
    `💳 ${escapeHtml(s.cardName)} · ${escapeHtml(s.cardLabel)}`,
    `💵 ${escapeHtml(s.kindLabel)}: <b>${escapeHtml(formatMoney(s.amount))}</b>`,
    `🏦 Desde ${escapeHtml(s.fromAccountName)}`,
    `📅 ${dateLabel(s.date, today)}`,
  ];
  if (s.statement) {
    const estimated = s.statement.estimated ? " (estimado)" : "";
    lines.push(
      `🧾 Extracto del ${formatDate(s.statement.closingDate)}${estimated} · fecha límite ${formatDate(s.statement.dueDate)}`,
    );
  }
  return lines.join("\n");
}

export function cardPaymentDraftText(s: CardPaymentSummary, today: IsoDate, warning: string | null): string {
  const extra = warning ? `\n\n⚠️ ${escapeHtml(warning)}` : "";
  return `<b>💳 ¿Registro este pago?</b>\n${paymentLines(s, today)}${extra}\n\nPagar la tarjeta no es un gasto: es una transferencia (las compras ya se contaron).`;
}

export function cardPaymentRecordedText(s: CardPaymentSummary, today: IsoDate, warning: string | null = null): string {
  const extra = warning ? `\n\n⚠️ ${escapeHtml(warning)}` : "";
  return `<b>✅ Pago registrado</b>\n${paymentLines(s, today)}${extra}`;
}

export function cardPaymentUndoneText(s: CardPaymentSummary, today: IsoDate): string {
  return `<b>↩️ Pago eliminado</b>\n<s>${paymentLines(s, today)}</s>`;
}

export const CARD_PAYMENT_HELP_TEXT = [
  "Dime qué pagar 💳, por ejemplo:",
  "• <code>pago tarjeta visa minimo @nomina</code>",
  "• <code>pago tarjeta 4321 total</code>",
  "• <code>pago tarjeta visa deuda</code>",
  "• <code>pago tarjeta visa 200k</code>",
].join("\n");

// ───────────── Recordatorios de tarjetas (cron) ─────────────

export type CardReminderItem = {
  kind: "SOON" | "TODAY" | "OVERDUE";
  cardName: string;
  dueDate: IsoDate;
  /** Lo que falta del mínimo (null si no se registró el mínimo). */
  minimumRemaining: number | null;
  /** Lo que falta del total del extracto. */
  remaining: number;
};

function reminderLine(item: CardReminderItem, today: IsoDate): string {
  const money = (n: number) => escapeHtml(formatMoney(n));
  const amount =
    item.minimumRemaining !== null
      ? `mínimo ${money(item.minimumRemaining)} (total ${money(item.remaining)})`
      : `total ${money(item.remaining)} (sin mínimo registrado)`;
  if (item.kind === "OVERDUE")
    return `• ${escapeHtml(item.cardName)}: ${amount} · venció el ${formatDate(item.dueDate)}`;
  if (item.kind === "TODAY") return `• ${escapeHtml(item.cardName)}: ${amount}`;
  const days = Math.round((Date.parse(item.dueDate) - Date.parse(today)) / 86_400_000);
  const when = days === 1 ? "mañana" : `en ${days} días`;
  return `• ${escapeHtml(item.cardName)}: ${amount} · antes del ${formatDate(item.dueDate)} (${when})`;
}

/**
 * Recordatorio diario de pagos de tarjetas: lo que vence pronto, lo que vence hoy y lo que ya venció sin cubrir el
 * mínimo. Incluye montos (son del propio usuario, en su chat privado vinculado).
 */
export function cardReminderText(items: CardReminderItem[], today: IsoDate, appUrl: string): string {
  const group = (kind: CardReminderItem["kind"]) => items.filter((i) => i.kind === kind);
  const blocks = ["<b>🔔 Recordatorio de tarjetas</b>"];
  const dueToday = group("TODAY");
  const soon = group("SOON");
  const overdue = group("OVERDUE");
  if (dueToday.length) blocks.push(`<b>Vencen hoy</b>\n${dueToday.map((i) => reminderLine(i, today)).join("\n")}`);
  if (soon.length) blocks.push(`<b>Vencen pronto</b>\n${soon.map((i) => reminderLine(i, today)).join("\n")}`);
  if (overdue.length) {
    blocks.push(
      `<b>⚠️ Vencidos sin cubrir el mínimo</b>\n${overdue.map((i) => reminderLine(i, today)).join("\n")}\nEl banco puede cobrar intereses de mora: paga al menos el mínimo cuanto antes.`,
    );
  }
  const first = items[0];
  // Sin mínimo registrado, "minimo" daría error: el ejemplo usa el total del extracto.
  const kindWord = first?.minimumRemaining === null ? "total" : "minimo";
  blocks.push(
    [
      first ? `Para pagar: <code>pago tarjeta ${escapeHtml(chatAlias(first.cardName))} ${kindWord}</code>` : null,
      `O en la app: ${escapeHtml(`${appUrl.replace(/\/$/, "")}/tarjetas`)}`,
      "Cambia o apaga estos avisos en Configuración → Preferencias.",
    ]
      .filter(Boolean)
      .join("\n"),
  );
  return blocks.join("\n\n");
}
