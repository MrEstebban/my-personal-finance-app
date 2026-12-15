# 0005. Dinero `Decimal` + `number`, tasas en porcentaje y fechas ISO en hora de Bogotá

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Relacionadas:** D-7, D-10, D-11

## Contexto

La app guarda montos en pesos y dólares, tasas efectivas anuales y fechas contables. Vercel corre en UTC, pero el
usuario vive en Colombia (UTC−5): un gasto registrado a las 9 p. m. del 31 no puede quedar el día 1 del mes siguiente.
Los montos de una persona son pequeños comparados con los límites de un `double`, pero la BD sí debe guardarlos exactos.

## Decisión

- **Dinero:** `Decimal(18,2)` en la BD; `number` en TypeScript con redondeo explícito a 2 decimales (`round2`); las sumas
  grandes se hacen en SQL. Nunca `float` en la BD.
- **Tasas:** guardadas **en porcentaje** (`9.25` = 9,25 % E.A.) como `Decimal(9,4)`; las fórmulas convierten a fracción.
- **Fechas contables:** texto ISO `YYYY-MM-DD` en el código y columnas `@db.Date` en la BD; "hoy" se calcula en
  `America/Bogota` (`src/lib/dates.ts`) y la conversión ocurre en el borde (`toDbDate` / `fromDbDate`, medianoche UTC).
- **Formatos** para el usuario en `es-CO`: `formatMoney`, `<Amount>`, `formatDate`, `formatPct`.

## Consecuencias

- **Buenas:** sin errores de un día por zona horaria; comparar y ordenar fechas es comparar textos; los montos en la BD
  son exactos; el código de dominio usa aritmética normal sin `decimal.js` en toda la UI.
- **Malas o a vigilar:** hay que redondear de forma explícita en los cálculos de dominio; nunca usar `new Date()` para
  "hoy" contable (usar `todayIso()`); las tasas se deben dividir entre 100 antes de las fórmulas.

## Alternativas

- **`decimal.js` en todo el código:** precisión innecesaria para montos personales y fricción en formularios y gráficas.
- **Montos en centavos (enteros):** exacto, pero obliga a convertir en todas las vistas y no evita el problema de las
  tasas.
- **`DateTime` con zona horaria:** más propenso a errores de borde que fechas sin hora.

## Referencias

`src/lib/money.ts`, `src/lib/dates.ts`, `src/lib/finance.ts`, [FINANCIAL_CALCULATIONS.md](../FINANCIAL_CALCULATIONS.md).
