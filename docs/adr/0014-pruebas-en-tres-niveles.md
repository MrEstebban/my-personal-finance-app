# 0014. Pruebas en tres niveles: unitarias, integración con Postgres y humo E2E

- **Estado:** Aceptada
- **Fecha:** 2026-12-15
- **Relacionadas:** pasos 15.1 a 15.5

## Contexto

Los errores que más importan en esta app son de dinero: un saldo mal calculado, una liquidación que deja movimientos a
medias, una venta que deja posiciones negativas. La lógica pura se prueba fácil, pero muchas reglas viven en servicios
que escriben varias tablas dentro de una transacción. Las pruebas no deben tocar nunca datos reales y la CI no debe
depender de secretos del usuario.

## Decisión

- **Unitarias** (Vitest, `npm test`, sin BD): todo el dominio puro, el parser del bot, formatos, esquemas, configuración
  (p. ej. `vercel.json`).
- **Integración** (Vitest, `npm run test:integration`, archivos `*.int.test.ts`): servicios reales contra Postgres
  (CDTs, fondos, inversiones), cada archivo con un **usuario temporal** que se borra en cascada al final.
- **Humo E2E** (Playwright, `npm run test:e2e`): compila y levanta la app como en producción y recorre login → registrar
  gasto → Movimientos, Resumen y Cuentas, con un usuario temporal.
- Integración y E2E **se niegan a correr si la base no es local** (`src/test/local-db.ts`).
- **CI** (GitHub Actions): un trabajo con tipos, lint sin advertencias, formato, unitarias y build (`npm run check`), y
  otro con Postgres 17 vacío que aplica las migraciones y corre integración y E2E con secretos generados en la corrida.

## Consecuencias

- **Buenas:** las reglas de dinero se prueban con la BD real (transacciones, cascadas, consultas SQL); la CI valida
  también que las migraciones apliquen desde cero; imposible ensuciar la base de producción desde las pruebas.
- **Malas o a vigilar:** las de integración y E2E necesitan una base levantada y son más lentas; la E2E cubre un solo
  flujo (es de humo, no exhaustiva: el resto está en el plan de pruebas manual).

## Alternativas

- **Mocks de Prisma:** rápidos, pero no prueban transacciones, cascadas ni el SQL de los saldos.
- **Muchas pruebas E2E:** lentas y frágiles para lo que aportan sobre las de integración.
- **Base compartida para pruebas:** riesgo de mezclar datos; se prefirió un usuario temporal por archivo.

## Referencias

`vitest.config.mts`, `vitest.integration.config.mts`, `playwright.config.ts`, `src/test/*`, `e2e/*`,
`.github/workflows/ci.yml`, [ARCHITECTURE.md § 10](../ARCHITECTURE.md#10-pruebas-y-ci).
