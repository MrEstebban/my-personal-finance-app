# 0010. Inversiones con precios y TRM manuales detrás de `PriceProvider`

- **Estado:** Aceptada
- **Fecha:** 2026-12-13
- **Relacionadas:** D-23

## Contexto

El usuario invierte en ETFs y acciones (en COP y en USD) desde plataformas como Trii o brokers del exterior. Quiere ver
posiciones, costo promedio, ganancia realizada y no realizada, dividendos y el total en pesos. Las APIs de precios
gratuitas tienen límites, cambian o requieren llaves, y la frecuencia de consulta de una persona es baja.

## Decisión

- La cuenta `BROKERAGE` guarda el **efectivo** en el broker (libro contable normal). Cada **`Trade`** (compra, venta o
  dividendo) crea su `Transaction` enlazada en la misma transacción de BD: `INVESTMENT_BUY` = cantidad × precio +
  comisión; `INVESTMENT_SELL` = cantidad × precio − comisión; dividendo = `YIELD` neto de retención.
- Posiciones, **costo promedio ponderado**, ganancia realizada y dividendos se calculan desde las operaciones (dominio
  puro); nunca se permite vender más de lo que se tiene, tampoco al editar o borrar.
- **Precios y TRM se registran a mano** (`PriceQuote`, `ExchangeRate`); la valoración usa el último precio ≤ fecha y la
  conversión a COP la TRM vigente. La interfaz **`PriceProvider`** (con `ManualPriceProvider`) deja lista la conexión a
  una API.

## Consecuencias

- **Buenas:** sin dependencias externas ni llaves; el efectivo del broker cuadra con el libro; cifras reproducibles.
- **Malas o a vigilar:** precios y TRM pueden quedar desactualizados si no se registran (la UI avisa cuando falta la TRM
  y usa como respaldo el precio de la última operación); los cálculos de impuestos (ganancia ocasional) no están
  incluidos.

## Alternativas

- **API de precios desde el inicio** (Alpha Vantage, Yahoo…): límites, llaves y fallas externas para un beneficio menor.
- **Guardar las posiciones** en vez de calcularlas: se desincronizan al editar operaciones antiguas.

## Referencias

`src/modules/investments/domain/positions.ts`, `src/modules/investments/service.ts`,
`src/modules/investments/prices/provider.ts`, `src/modules/fx/*`, `src/modules/investments/trades.int.test.ts`.
