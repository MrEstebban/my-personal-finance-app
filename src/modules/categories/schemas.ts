import { z } from "zod";
import { hexColor } from "@/lib/validation";

export const categoryInput = z.object({
  id: z.string().optional(),
  kind: z.enum(["INCOME", "EXPENSE"]),
  name: z.string().trim().min(1, "Ponle un nombre").max(50),
  icon: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((v) => v || null),
  color: hexColor,
  /** Palabras clave separadas por coma; el bot de Telegram las usa para adivinar la categoría. */
  keywords: z
    .string()
    .max(500)
    .nullish()
    .transform((v) =>
      (v ?? "")
        .split(",")
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean),
    ),
});
