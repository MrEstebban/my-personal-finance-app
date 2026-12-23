import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { env } from "@/lib/env";
import type { IsoDate } from "@/lib/dates";
import { aiEntrySchema, aiExtractionSchema, type AiEntry, type AiExtraction } from "./schemas";

/**
 * Interpretación con IA (opcional) de mensajes que el parser determinista no
 * entiende ("ayer me gasté veinte lucas en el cine"). Solo se usa si hay
 * ANTHROPIC_API_KEY. El resultado NUNCA se guarda directo: el bot crea un
 * borrador y pide confirmación.
 */

export function isAiConfigured(): boolean {
  return Boolean(env().ANTHROPIC_API_KEY);
}

let client: Anthropic | undefined;

function getClient(): Anthropic {
  client ??= new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, timeout: 20_000, maxRetries: 1 });
  return client;
}

const SYSTEM_PROMPT = `You extract a single personal-finance movement from a short chat message written in Colombian Spanish.
Rules:
- type: INCOME if the user received money, EXPENSE if they spent or paid money. If unclear, EXPENSE.
- amount: a positive number in the account's currency (normally Colombian pesos). "mil" or "luca(s)" = 1,000; "k" = 1,000; "millón"/"palo(s)" = 1,000,000. "25.000" means twenty-five thousand (dot is the thousands separator).
- date: ISO YYYY-MM-DD. Resolve relative dates ("hoy", "ayer", "antier", "el lunes") against today's date given below. Default to today.
- category: exactly one of the allowed category names for that type, or null if none fits.
- account: exactly one of the allowed account names (match banks/wallets by name or institution), or null if not mentioned.
- card: exactly one of the allowed card names if the user says they paid with a card (by its name, its last 4 digits or its network such as "visa" or "master"), or null. When a card is given, account may be null.
- note: a short description (max 80 chars) in the user's words, or null.
- isTransaction: false if the message is not about registering money spent or received (greetings, questions, paying a credit card bill, lending money to or borrowing money from a person, or paying back such a personal loan — the people with loans are listed below; etc.); then fill the other fields with any placeholder values.`;

export type AiContext = {
  today: IsoDate;
  expenseCategories: string[];
  incomeCategories: string[];
  accounts: string[];
  /** Nombres de las tarjetas, con franquicia y últimos 4 dígitos como ayuda ("Visa Oro (Visa •••• 4321)"). */
  cards: { name: string; detail: string }[];
  /** Personas con préstamos (me deben o debo): un mensaje sobre prestarles o pagarles no es un gasto ni un ingreso. */
  loanPeople: string[];
};

export type AiResult = { ok: true; entry: AiEntry } | { ok: false; reason: "not_transaction" | "invalid" | "error" };

const MAX_MESSAGE_CHARS = 500;

/** Mensaje de usuario: contexto (fecha, nombres permitidos) y el texto del chat delimitado. */
export function buildUserContent(text: string, context: AiContext): string {
  // Sin "<" ni ">" el texto no puede cerrar la etiqueta <message> e inyectar instrucciones.
  const message = text.slice(0, MAX_MESSAGE_CHARS).replace(/[<>]/g, " ");
  return [
    `Today's date in Bogotá: ${context.today}`,
    `Allowed EXPENSE categories: ${JSON.stringify(context.expenseCategories)}`,
    `Allowed INCOME categories: ${JSON.stringify(context.incomeCategories)}`,
    `Allowed accounts: ${JSON.stringify(context.accounts)}`,
    `Allowed cards (name: details): ${JSON.stringify(context.cards.map((c) => `${c.name}: ${c.detail}`))}`,
    `People with personal loans: ${JSON.stringify(context.loanPeople)}`,
    "",
    "Message:",
    `<message>${message}</message>`,
  ].join("\n");
}

/**
 * Convierte la respuesta de Claude en un resultado: revisa por qué paró,
 * valida con el esquema estricto y descarta categorías/cuentas inventadas.
 */
export function interpretExtraction(
  response: { stop_reason: Anthropic.StopReason | null; parsed_output: AiExtraction | null },
  context: AiContext,
): AiResult {
  if (response.stop_reason === "refusal") {
    console.warn("[telegram-ai] Claude declinó interpretar el mensaje");
    return { ok: false, reason: "invalid" };
  }
  if (response.stop_reason === "max_tokens") {
    console.warn("[telegram-ai] respuesta cortada por max_tokens");
    return { ok: false, reason: "invalid" };
  }
  const raw = response.parsed_output;
  if (!raw) return { ok: false, reason: "invalid" };
  if (!raw.isTransaction) return { ok: false, reason: "not_transaction" };

  const parsed = aiEntrySchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  const entry = parsed.data;
  // Solo se aceptan nombres que existen; si la IA inventa, se descarta la pista.
  const allowedCategories = entry.type === "INCOME" ? context.incomeCategories : context.expenseCategories;
  if (entry.category && !allowedCategories.includes(entry.category)) entry.category = null;
  if (entry.account && !context.accounts.includes(entry.account)) entry.account = null;
  if (entry.card && !context.cards.some((c) => c.name === entry.card)) entry.card = null;
  return { ok: true, entry };
}

/** Pide a Claude extraer el movimiento. Devuelve `ok: false` ante cualquier problema. */
export async function extractEntryWithAi(text: string, context: AiContext): Promise<AiResult> {
  if (!isAiConfigured()) return { ok: false, reason: "error" };
  try {
    // Salida estructurada (output_config.format): Claude responde JSON que cumple
    // el esquema y el SDK lo deja ya validado en parsed_output. El modelo sale de
    // ANTHROPIC_MODEL; debe aceptar `effort` (Haiku 5.5 o posterior).
    const response = await getClient().messages.parse({
      model: env().ANTHROPIC_MODEL,
      max_tokens: 4096, // incluye el razonamiento adaptativo; la respuesta en sí es corta
      output_config: { effort: "low", format: zodOutputFormat(aiExtractionSchema) },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserContent(text, context) }],
    });
    return interpretExtraction(response, context);
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      console.warn("[telegram-ai] límite de uso de la API alcanzado");
    } else if (error instanceof Anthropic.APIError) {
      console.error(`[telegram-ai] error del API (${error.status ?? "sin estado"}): ${error.message}`);
    } else {
      console.error("[telegram-ai] error inesperado", error);
    }
    return { ok: false, reason: "error" };
  }
}
