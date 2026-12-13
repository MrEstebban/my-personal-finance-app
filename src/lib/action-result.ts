/**
 * Utilidades para Server Actions.
 *
 * Todas las acciones devuelven `ActionResult` en lugar de lanzar errores,
 * para que los formularios muestren mensajes claros. Los errores esperados
 * del dominio se lanzan como `UserError` (mensaje apto para el usuario).
 */

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}
