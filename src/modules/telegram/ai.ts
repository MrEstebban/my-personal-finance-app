import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { env } from "@/lib/env";
import type { IsoDate } from "@/lib/dates";
import { aiEntrySchema, aiExtractionSchema, type AiEntry } from "./schemas";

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
- note: a short description (max 80 chars) in the user's words, or null.
- isTransaction: false if the message is not about registering money spent or received (greetings, questions, etc.); then fill the other fields with any placeholder values.`;

export type AiContext = {
  today: IsoDate;
  expenseCategories: string[];
  incomeCategories: string[];
  accounts: string[];
};

export type AiResult = { ok: true; entry: AiEntry } | { ok: false; reason: "not_transaction" | "invalid" | "error" };

/** Pide a Claude extraer el movimiento. Devuelve `ok: false` ante cualquier problema. */
export async function extractEntryWithAi(text: string, context: AiContext): Promise<AiResult> {
  if (!isAiConfigured()) return { ok: false, reason: "error" };
  const userContent = [
    `Today's date in Bogotá: ${context.today}`,
    `Allowed EXPENSE categories: ${JSON.stringify(context.expenseCategories)}`,
    `Allowed INCOME categories: ${JSON.stringify(context.incomeCategories)}`,
    `Allowed accounts: ${JSON.stringify(context.accounts)}`,
    "",
    "Message:",
    `<message>${text.slice(0, 500)}</message>`,
  ].join("\n");

  try {
    const response = await getClient().messages.parse({
      model: env().ANTHROPIC_MODEL,
      max_tokens: 4096,
      output_config: { effort: "low", format: zodOutputFormat(aiExtractionSchema) },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userContent }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return { ok: false, reason: "invalid" };
    const raw = response.parsed_output;
    if (!raw.isTransaction) return { ok: false, reason: "not_transaction" };

    const parsed = aiEntrySchema.safeParse(raw);
    if (!parsed.success) return { ok: false, reason: "invalid" };
    const entry = parsed.data;
    // Solo se aceptan nombres que existen; si la IA inventa, se descarta la pista.
    const allowedCategories = entry.type === "INCOME" ? context.incomeCategories : context.expenseCategories;
    if (entry.category && !allowedCategories.includes(entry.category)) entry.category = null;
    if (entry.account && !context.accounts.includes(entry.account)) entry.account = null;
    return { ok: true, entry };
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
