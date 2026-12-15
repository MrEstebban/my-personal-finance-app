# 0007. Server Actions con `authedAction` y formularios con `useFormAction`

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Relacionadas:** D-13, D-14, D-15

## Contexto

Casi todas las escrituras vienen de formularios en diálogos (registrar, editar, liquidar, guardar un extracto…). Cada
una necesita lo mismo: validar la sesión, validar los datos con las mismas reglas que el formulario, ejecutar el caso de
uso, devolver errores entendibles (en español, por campo) y refrescar las pantallas. Zod 4 (uniones discriminadas,
`z.coerce`) es incómodo de integrar con react-hook-form.

## Decisión

- Cada escritura es una **Server Action** creada con `authedAction(schema, handler)` (`src/lib/action.ts`): sesión →
  Zod → servicio → `ActionResult` (`ok` / `fail` con errores por campo) → `revalidatePath("/", "layout")`.
- Los errores que el usuario debe corregir se lanzan como **`UserError`** (con campo opcional); cualquier otro error se
  registra y se muestra como "Ocurrió un error inesperado".
- En el cliente, el hook propio **`useFormAction`** maneja estado, validación inmediata con **el mismo esquema Zod**,
  la llamada a la acción y los avisos; el servidor vuelve a validar.
- Separación por archivo: `schemas.ts` (cliente y servidor), `service.ts`/`queries.ts` (`server-only`), `actions.ts`
  (`"use server"`), `domain/` (puro). Los componentes cliente solo importan **tipos** de archivos `server-only`.

## Consecuencias

- **Buenas:** todas las escrituras se comportan igual y es difícil olvidar la validación de sesión; un solo esquema por
  formulario; errores en español junto al campo; revalidar todo da consistencia sin pensar en qué caché tocar.
- **Malas o a vigilar:** revalidar todo el layout es más trabajo del necesario (irrelevante para un usuario); las
  acciones solo deben delegar en servicios (la lógica no va en `actions.ts`) para que el bot y los scripts reutilicen lo
  mismo.

## Alternativas

- **Route Handlers REST + `fetch`:** más código de transporte para el mismo resultado.
- **react-hook-form + resolver de Zod:** fricción con uniones discriminadas y `coerce` de Zod 4.
- **Revalidar solo rutas específicas:** más eficiente, más fácil de olvidar una.

## Referencias

`src/lib/action.ts`, `src/lib/action-result.ts`, `src/hooks/use-form-action.ts`, `src/components/forms/*`,
[ARCHITECTURE.md § 3 y § 6.2](../ARCHITECTURE.md#3-capas-y-regla-de-dependencias).
