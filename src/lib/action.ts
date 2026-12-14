import "server-only";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { fail, ok, UserError, type ActionResult } from "./action-result";
import { requireUser, type CurrentUser } from "@/modules/auth/session";

/**
 * Crea una Server Action autenticada y validada:
 *  1. Verifica la sesión (defensa en profundidad: el proxy no basta).
 *  2. Valida el input con Zod.
 *  3. Ejecuta el caso de uso y convierte errores en `ActionResult`.
 *  4. Revalida la UI (por defecto toda la app: es una app personal y
 *     prima la consistencia sobre micro-optimizar el caché).
 *
 * Uso en un archivo "use server":
 *   export const createAccount = authedAction(schema, (input, user) => service.create(user.id, input));
 */
export function authedAction<S extends z.ZodType, O>(
  schema: S,
  handler: (input: z.output<S>, user: CurrentUser) => Promise<O>,
  options: { revalidate?: boolean } = {},
): (input: z.input<S>) => Promise<ActionResult<O>> {
  return async (raw) => {
    const user = await requireUser();
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "_";
        fieldErrors[key] ??= issue.message;
      }
      return fail(
        Object.values(fieldErrors)[0] ?? "Datos inválidos",
        fieldErrors,
      );
    }
    try {
      const data = await handler(parsed.data, user);
      if (options.revalidate !== false) revalidatePath("/", "layout");
      return ok(data);
    } catch (error) {
      unstable_rethrow(error);
      if (error instanceof UserError)
        return fail(
          error.message,
          error.field ? { [error.field]: error.message } : undefined,
        );
      console.error("[action]", error);
      return fail("Ocurrió un error inesperado. Intenta de nuevo.");
    }
  };
}
