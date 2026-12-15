# 0004. Saldos calculados en SQL, nunca guardados

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Relacionadas:** D-6; [0003](0003-libro-contable-unificado.md)

## Contexto

Los movimientos se crean, editan y borran desde varios lugares (web, bot, recurrentes, liquidaciones, extractos,
operaciones de bolsa) y también con fecha pasada. Un saldo guardado en una columna habría que actualizarlo en cada uno de
esos caminos y en cada edición, con el riesgo de que se desincronice.

## Decisión

- El saldo de una cuenta a una fecha es **`openingBalance` (si `openingDate ≤ fecha`) + la suma de los efectos de sus
  movimientos hasta esa fecha**. No hay columna de saldo.
- La suma se hace **en SQL** (`ledgerDeltas` y `monthlyLedgerDeltas` en `modules/accounts/queries.ts`) con la misma regla
  que el dominio (`SQL_ACCOUNT_DELTA`).
- Para cuadrar con el banco, "Cuadrar saldo" crea un movimiento `ADJUSTMENT` por la diferencia (no se sobrescribe nada).

## Consecuencias

- **Buenas:** imposible que un saldo quede desincronizado; editar o borrar un movimiento (o uno con fecha antigua)
  corrige todo al instante, incluidas las gráficas históricas; los saldos a cualquier fecha salen de la misma consulta.
- **Malas o a vigilar:** cada vista que muestra saldos agrega movimientos (con índices por `(userId, date)` y
  `(accountId, date)` es rápido para el volumen de una persona); si el volumen creciera mucho habría que considerar
  saldos de cierre por mes como caché.

## Alternativas

- **Columna `balance` actualizada en cada escritura:** rápida de leer, frágil de mantener (muchos caminos de escritura,
  ediciones retroactivas).
- **Calcular en TypeScript cargando todos los movimientos:** simple, pero no escala y duplica la regla fuera de SQL.

## Referencias

`src/modules/accounts/queries.ts`, `src/modules/accounts/service.ts` (`adjustBalance`), [FINANCIAL_CALCULATIONS.md](../FINANCIAL_CALCULATIONS.md).
