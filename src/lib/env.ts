import "server-only";
import { z } from "zod";

/**
 * Variables de entorno validadas. Se evalúan de forma perezosa para que
 * `next build` no falle si una variable opcional (Telegram, IA) no existe.
 * Ver .env.example y docs/DEPLOYMENT.md.
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  /** Firma de la cookie temporal de 2FA. Mínimo 32 caracteres. */
  SESSION_SECRET: z.string().min(32),
  /** Clave AES-256 en base64 (32 bytes) para cifrar el secreto TOTP. */
  ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, "base64").length === 32, {
    message: "ENCRYPTION_KEY debe ser 32 bytes en base64 (openssl rand -base64 32)",
  }),
  APP_URL: z.url().default("http://localhost:3000"),
  CRON_SECRET: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-haiku-5-5"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    const raw = Object.fromEntries(
      Object.entries(process.env).map(([k, v]) => [k, v === "" ? undefined : v]),
    );
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
      throw new Error(`Variables de entorno inválidas:\n${issues.join("\n")}`);
    }
    cached = parsed.data;
  }
  return cached;
}
