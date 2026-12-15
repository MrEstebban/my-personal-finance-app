# 0008. CDTs con liquidación manual en una sola transacción

- **Estado:** Aceptada
- **Fecha:** 2026-12-13
- **Relacionadas:** D-20; [0003](0003-libro-contable-unificado.md)

## Contexto

Un CDT paga, al vencimiento, el capital más intereses menos la retención en la fuente. Los bancos redondean distinto,
a veces pagan días de más o de menos y el usuario decide a dónde llega el dinero (la cuenta o una cajita) y si lo
renueva. Calcular y registrar todo automáticamente al vencimiento produciría cifras que no coinciden con el banco.

## Decisión

- La app **calcula** la proyección (interés bruto `principal × ((1+EA)^(días/365) − 1)`, retención 4 % por defecto y
  editable, neto, vencimiento e interés causado a la fecha) y **sugiere** los valores al liquidar.
- La **liquidación es manual**: el usuario confirma intereses, retención, fecha y destino, y en **una sola transacción de
  BD** se registran `YIELD` (intereses) y `TAX` (retención) **sobre la cuenta del CDT**, luego una `TRANSFER` del saldo
  resultante a la cuenta destino; el CDT queda `LIQUIDATED` y archivado.
- Con **pago periódico** de intereses (mensual, trimestral o semestral), cada pago del banco se registra aparte
  ("Registrar intereses": `YIELD` + `TAX` sobre el CDT y `TRANSFER` del neto), y la liquidación sugiere solo lo que
  falta, para no contar dos veces los intereses (corrección del 2026-12-15).
- Se puede **revertir** (borra esos movimientos y reactiva el CDT) y **renovar** (crea un CDT nuevo fondeado desde la
  cuenta destino y enlazado con `renewedToId`). El cron solo **recuerda** los vencimientos por Telegram.

## Consecuencias

- **Buenas:** los montos coinciden con lo que pagó el banco; el rendimiento queda atribuido al CDT (sirve para los
  tableros de rendimiento por producto); todo o nada (sin liquidaciones a medias); errores fáciles de deshacer.
- **Malas o a vigilar:** si el usuario no liquida, el CDT sigue "activo" después del vencimiento (la app lo marca y el
  cron lo recuerda); la reversión depende de identificar los movimientos `SYSTEM` de esa fecha.

## Alternativas

- **Liquidación automática al vencimiento (cron):** cifras teóricas distintas a las del banco y sin saber el destino.
- **Registrar solo la transferencia neta:** se perdería el detalle de intereses y retención (útil para la declaración de
  renta y los tableros).

## Referencias

`src/modules/cdts/domain/cdt.ts`, `src/modules/cdts/service.ts`, `src/modules/cdts/cdt-liquidation.int.test.ts`,
[FINANCIAL_CALCULATIONS.md](../FINANCIAL_CALCULATIONS.md).
