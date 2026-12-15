# 0009. Fondos cuadrados contra el extracto mensual

- **Estado:** Aceptada
- **Fecha:** 2026-12-13
- **Relacionadas:** D-22

## Contexto

En un fondo de inversión colectiva (FIC) la rentabilidad cambia a diario y puede ser negativa; el usuario no conoce el
rendimiento de cada día, pero sí recibe un extracto mensual con el saldo, la rentabilidad E.A. y los aportes y retiros.
Se quiere que el saldo de la app coincida con el del extracto y que los rendimientos aparezcan en el historial.

## Decisión

- Cada extracto es un **`FundSnapshot`** (fecha, saldo y, opcionalmente, E.A., rendimientos acumulados, aportes y
  retiros).
- Al guardar, editar o borrar un extracto se **recalcula el `YIELD` de todos los extractos** del fondo, en orden de
  fecha, para que el saldo contable a cada fecha sea igual al del extracto (`computeSnapshotYields`). El `YIELD` lleva
  signo (puede ser negativo) y queda enlazado al extracto.
- Aportes y retiros son transferencias normales. Si se registra uno con fecha anterior a un extracto, la app detecta el
  descuadre y ofrece **volver a cuadrar** (`resyncFund`).

## Consecuencias

- **Buenas:** el libro siempre puede coincidir con el extracto; el rendimiento de cada mes queda visible y alimenta los
  tableros; corregir un extracto antiguo reajusta los siguientes sin trabajo manual.
- **Malas o a vigilar:** entre dos extractos la app no estima el rendimiento diario (el saldo queda en el último
  extracto más aportes y retiros); editar un extracto cambia montos de `YIELD` ya registrados (es lo correcto, pero el
  historial "se mueve").

## Alternativas

- **Estimar el rendimiento diario con la E.A.** (como las cajitas): la E.A. de un FIC no es estable ni conocida a diario.
- **Registrar el rendimiento a mano:** el usuario tendría que restar aportes y retiros; propenso a errores.

## Referencias

`src/modules/funds/domain/fund-math.ts`, `src/modules/funds/service.ts`, `src/modules/funds/fund-snapshots.int.test.ts`,
[FINANCIAL_CALCULATIONS.md](../FINANCIAL_CALCULATIONS.md).
