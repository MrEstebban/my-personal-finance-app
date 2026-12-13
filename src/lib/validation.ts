import { z } from "zod";
import { isIsoDate } from "@/lib/dates";

/** Esquemas Zod compartidos entre formularios (cliente) y acciones (servidor). */

export const isoDate = z.string().refine(isIsoDate, "Fecha inválida");
export const money = z.coerce.number({ error: "Monto inválido" }).finite().max(1e13, "Monto demasiado grande");
export const positiveMoney = money.positive("El monto debe ser mayor a 0");
export const ratePct = z.coerce.number({ error: "Tasa inválida" }).min(-100).max(1000);
export const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));
export const optionalId = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));
export const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color inválido")
  .optional()
  .nullable()
  .transform((v) => v ?? null);
