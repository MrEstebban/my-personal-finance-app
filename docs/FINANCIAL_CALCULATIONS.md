# Cálculos financieros de Mis Finanzas

> Qué fórmula usa la app para cada número que muestra, dónde está en el código y qué supone. Cada ejemplo se calculó
> **ejecutando las funciones reales** del dominio (no a mano). Para la estructura general ver
> [ARCHITECTURE.md](ARCHITECTURE.md); para las tablas y columnas, [DATA_MODEL.md](DATA_MODEL.md); para las decisiones
> (D-6, D-8, D-20 a D-23) y la tabla resumen de reglas, la sección 9 del [plan de desarrollo](DEVELOPMENT_PLAN.md).
>
> Si este documento y el código no coinciden, **manda el código**; corrige el documento.

## Índice

0. [Convenciones comunes](#0-convenciones-comunes)
1. [Tasas: E.A., diaria, interés compuesto y E.A. implícita](#1-tasas-ea-diaria-interés-compuesto-y-ea-implícita)
2. [Saldos de cuentas](#2-saldos-de-cuentas)
3. [Cajitas](#3-cajitas)
4. [CDTs](#4-cdts)
5. [Fondos de inversión colectiva (FIC)](#5-fondos-de-inversión-colectiva-fic)
6. [Inversiones (ETFs y acciones)](#6-inversiones-etfs-y-acciones)
7. [TRM y dólares](#7-trm-y-dólares)
8. [Resumen y tableros](#8-resumen-y-tableros)
9. [Recurrentes: próximas fechas](#9-recurrentes-próximas-fechas)
10. [Mapa rápido: fórmula → archivo](#10-mapa-rápido-fórmula--archivo)

---

## 0. Convenciones comunes

| Tema | Regla | Dónde |
|---|---|---|
| Tasas | En **porcentaje E.A.**: `9.25` = 9,25 % E.A. (`Decimal(9,4)` en la BD) | `src/lib/finance.ts` |
| Año | **Base 365 días** siempre (`DAYS_PER_YEAR = 365`), también en años bisiestos | `src/lib/finance.ts` |
| Plazos | Días **calendario** entre fechas ISO (`diffDays`), sin hora ni zona horaria | `src/lib/dates.ts` |
| Dinero | `Decimal(18,2)` en la BD; `number` en TS, **redondeado a 2 decimales** en cada cálculo | `src/lib/money.ts` |
| Redondeo | `round2(x) = Math.round((x + Number.EPSILON) × 100) / 100` (mitad hacia arriba) | `src/lib/money.ts` |
| Porcentajes | Los % de reparto (ahorro, categorías, avance) se redondean a **1 decimal** | cada `domain/` |
| Hoy | Fecha de hoy en `America/Bogota` (`todayIso`) | `src/lib/dates.ts` |
| Monedas | Cada cuenta tiene la suya (COP o USD); los totales van en COP con la TRM (sección 7) | `modules/fx` |

En pantalla, `formatMoney` muestra los pesos **sin decimales** ($ 283.382) y los dólares con dos (US$ 1.787,62); los
cálculos internos sí conservan centavos. En este documento los montos van con dos decimales para poder verificarlos.

**Fecha de "hoy" en los ejemplos: 15/12/2026.**

---

## 1. Tasas: E.A., diaria, interés compuesto y E.A. implícita

### Reglas

| Concepto | Fórmula | Función |
|---|---|---|
| Tasa diaria equivalente | `d = (1 + EA)^(1/365) − 1` | `dailyRateFromEa(eaPct)` |
| E.A. desde una diaria | `EA = (1 + d)^365 − 1` | `eaFromDailyRate(daily)` |
| Factor de crecimiento | `F = (1 + EA)^(días/365)` | `growthFactor(eaPct, days)` |
| Interés compuesto | `I = P × (F − 1)` | `compoundInterest(principal, eaPct, days)` |
| E.A. implícita entre dos saldos | `EA = (fin / inicio)^(365/días) − 1` | `impliedEa(start, end, days)` |

Todo en `src/lib/finance.ts`. Supuestos:

- La tasa E.A. es **efectiva anual compuesta**: 365 días a tasa constante dan exactamente la E.A.
- Las funciones devuelven valores sin redondear; quien las usa (CDT, cajitas) redondea el resultado con `round2`.
- `impliedEa` devuelve `null` si algún saldo es ≤ 0 o si `días ≤ 0`. Hoy solo la usan las pruebas; los fondos usan una
  variante que descuenta aportes (`impliedEaBetween`, sección 5).

### Ejemplo: $ 10.000.000 al 9,25 % E.A. durante 30 días

1. Tasa diaria: `(1,0925)^(1/365) − 1 = 0,000242409` → **0,0242409 % diario**.
2. De vuelta a E.A.: `(1 + 0,000242409)^365 − 1 = 9,25 %` (la conversión es exacta).
3. Factor a 30 días: `(1,0925)^(30/365) = 1,0072978965`.
4. Interés: `10.000.000 × 0,0072978965 = $ 72.978,97`.
5. A 365 días: `10.000.000 × 0,0925 = $ 925.000,00` (exactamente la E.A.).

Comparación: con interés **simple** diario (`10.000.000 × 30 × 0,000242409`) saldrían $ 72.722,77; la diferencia
($ 256,20) es la capitalización diaria.

### Ejemplo: E.A. implícita

Un producto pasa de $ 10.000.000 a $ 10.250.000 en 90 días, sin aportes:

`(10.250.000 / 10.000.000)^(365/90) − 1 = 1,025^4,0556 − 1 = 10,53 % E.A.`

---

## 2. Saldos de cuentas

### Regla (D-6 y D-8)

```text
saldo(cuenta, fecha) = saldoInicial          (solo si fechaApertura ≤ fecha)
                     + Σ efecto(movimiento)  (movimientos con fecha ≤ fecha)
```

Efecto de cada movimiento según el tipo (`amount` siempre positivo, salvo `YIELD` y `ADJUSTMENT`, que llevan signo):

| Tipo | En la cuenta `accountId` | En la cuenta destino `counterpartAccountId` |
|---|---|---|
| `INCOME`, `INVESTMENT_SELL` | `+ amount` | — |
| `EXPENSE`, `TAX`, `FEE`, `INVESTMENT_BUY` | `− amount` | — |
| `YIELD`, `ADJUSTMENT` | `+ amount` (con su signo: puede restar) | — |
| `TRANSFER` | `− amount` | `+ (counterpartAmount ?? amount)` |

Dónde:

- Dominio: `accountDelta(type, amount)` y `counterpartDelta(amount, counterpartAmount)` en
  `src/modules/transactions/domain/ledger.ts`.
- SQL (lo que realmente calcula los saldos): `SQL_ACCOUNT_DELTA` en el mismo archivo, usado por `ledgerDeltas` y
  `monthlyLedgerDeltas` en `src/modules/accounts/queries.ts`. Las dos versiones deben coincidir.
- `ledgerBalanceAt` (`src/modules/funds/domain/fund-math.ts`) aplica la misma regla en TypeScript; se usó para los
  ejemplos de este documento.

Supuestos:

- **Saldos calculados, nunca guardados**: editar o borrar un movimiento corrige todos los saldos.
- **Transferencia entre monedas**: si origen y destino tienen la misma moneda, `counterpartAmount` se guarda en `null` y
  el destino recibe `amount`. Si son distintas, el servicio **exige** `counterpartAmount` (cuánto llega en la moneda
  destino); sin él, 400.000 COP llegarían como US$ 400.000 (`validate` en `src/modules/transactions/service.ts`).
  La transferencia **no** registra una TRM: la tasa implícita (`amount / counterpartAmount`) solo queda en el
  movimiento.
- **Cuadrar saldo** (`adjustBalance` en `src/modules/accounts/service.ts`): crea un `ADJUSTMENT` por
  `saldo real − saldo contable a esa fecha`; si la diferencia es 0, no crea nada.

### Ejemplo: cuenta de ahorros en pesos

Saldo inicial $ 3.200.000 con apertura el 31/10/2026:

| Fecha | Movimiento | Efecto | Saldo |
|---|---|---|---|
| 31/10/2026 | Saldo inicial | + 3.200.000,00 | 3.200.000,00 |
| 01/11/2026 | `INCOME` salario 6.500.000 | + 6.500.000,00 | 9.700.000,00 |
| 03/11/2026 | `EXPENSE` 1.850.000 | − 1.850.000,00 | 7.850.000,00 |
| 05/11/2026 | `TRANSFER` 2.000.000 a otra cuenta propia | − 2.000.000,00 | 5.850.000,00 |
| 10/11/2026 | `FEE` cuota de manejo 14.900 | − 14.900,00 | 5.835.100,00 |
| 15/11/2026 | `TRANSFER` 4.100.000 a la cuenta en USD (`counterpartAmount` = 1.000) | − 4.100.000,00 | 1.735.100,00 |
| 30/11/2026 | `ADJUSTMENT` −3.500 (cuadre con el banco) | − 3.500,00 | 1.731.600,00 |
| 02/12/2026 | `EXPENSE` 120.000 | − 120.000,00 | 1.611.600,00 |

Resultados de `ledgerBalanceAt`: al 30/10/2026 → **$ 0,00** (la cuenta aún no existía), al 30/11/2026 →
**$ 1.731.600,00**, al 15/12/2026 → **$ 1.611.600,00**.

La cuenta en USD (saldo inicial US$ 250 desde el 01/10/2026) recibe `counterpartDelta(4.100.000, 1.000) = +1.000`:
saldo al 30/11/2026 = **US$ 1.250,00**. La TRM implícita de esa transferencia fue 4.100.000 / 1.000 = $ 4.100 por dólar.

---

## 3. Cajitas

### Reglas (D-21)

**Tasa vigente** (`rateOn` en `src/modules/pockets/domain/estimate.ts`): la del historial (`PocketRate`) con mayor
`effectiveFrom ≤ día`. Antes de la primera tasa no hay tasa (`null`) y no se causa interés.

**Interés causado día a día** (`estimateAccruedYield`):

```text
para cada día d en [desde, hasta):          (días "noche")
    saldo ← saldo + movimientos con fecha d     (excepto el día "desde")
    si hay tasa vigente en d y saldo > 0:
        interés_d = saldo × dailyRateFromEa(tasa vigente en d)
        saldo     ← saldo + interés_d                (capitaliza a diario)
causado = round2(Σ interés_d)
```

Supuestos de la convención "noche":

- El saldo inicial es el saldo **al cierre** de `desde` (ya incluye los movimientos de ese día); por eso los movimientos
  con fecha ≤ `desde` se ignoran.
- Un depósito con fecha `d` empieza a rendir **esa misma noche**. Los movimientos con fecha ≥ `hasta` no rinden en el
  período.
- Saldos ≤ 0 no generan interés. Cada día usa **su** tasa vigente (si la tasa cambia a mitad de mes, el cálculo se
  parte en tramos).
- También devuelve el causado por mes (`byMonth`) para las gráficas.

**Saldo estimado de hoy** (`estimatePocket`):

- **Saldo registrado** = saldo inicial + movimientos con fecha ≤ hoy.
- **Línea base** = fecha del último `YIELD` registrado (≤ hoy) o, si no hay, la fecha de apertura.
- **Causado** = `estimateAccruedYield` desde la línea base hasta hoy, partiendo del saldo a la línea base.
- **Saldo estimado** = saldo registrado + causado. Es el valor que entra al patrimonio (sección 8).

**Registrar rendimientos** (`registerPocketYield` en `src/modules/pockets/service.ts`): crea un `YIELD` con el valor
real que pagó la entidad (origen `WEB`). El diálogo se pre-llena con el causado redondeado a pesos enteros
(`Math.round(accruedYield)`) y la fecha de hoy; el usuario lo corrige. Ese `YIELD` se vuelve la nueva línea base.

**Meta** (`goalProgress` en `src/modules/pockets/domain/goal.ts`): avance = saldo registrado / meta (1 decimal, tope
100 %); ahorro mensual necesario = faltante / `ceil(días que faltan / (365/12))`.

### Ejemplo A: cambio de tasa a mitad del período

Saldo $ 5.036.000 al cierre del 01/11/2026. Tasas: 9,00 % E.A. desde el 01/10/2026 y 8,25 % E.A. desde el 16/11/2026.
Período: noches del 01/11 al 30/11 (`hasta` = 01/12/2026, 30 días).

1. Tasas diarias: `diaria(9,00) = 0,000236131` y `diaria(8,25) = 0,000217210`.
2. Primera noche: `5.036.000 × 0,000236131 = $ 1.189,16`.
3. Noches 01/11 a 15/11 (15 días al 9,00 %): `5.036.000 × 1,09^(15/365) = 5.053.866,86` → interés **$ 17.866,86**.
4. Noches 16/11 a 30/11 (15 días al 8,25 %): `5.053.866,86 × 1,0825^(15/365) = 5.070.358,21` → interés **$ 16.491,35**.
5. Causado total: **$ 34.358,21**; saldo al final $ 5.070.358,21.

Con el 9,00 % todo el mes habrían sido $ 35.797,11: el cambio de tasa sí se refleja.

### Ejemplo B: el mismo mes con un depósito de $ 1.000.000 el 20/11

1. Noches 01/11 a 15/11 al 9,00 %: saldo 5.053.866,86.
2. Noches 16/11 a 19/11 (4 días) al 8,25 %: `5.053.866,86 × 1,0825^(4/365) = 5.058.259,30`.
3. El 20/11 entra el depósito y rinde desde esa noche: `(5.058.259,30 + 1.000.000) × 1,0825^(11/365) = 6.072.750,12`.
4. Causado: `6.072.750,12 − 5.036.000 − 1.000.000 = ` **$ 36.750,12** (`estimateAccruedYield` da lo mismo).

### Ejemplo C: de punta a punta con `estimatePocket` y "Registrar rendimientos"

Cajita abierta el 01/10/2026 con $ 5.000.000; el 01/11/2026 se registró un `YIELD` de $ 36.000; el 20/11/2026 llegó una
transferencia de $ 1.000.000. Mismas tasas que arriba.

| Momento | Saldo registrado | Línea base | Días | Causado | Saldo estimado |
|---|---|---|---|---|---|
| Hoy = 01/12/2026 | 6.036.000,00 | 01/11/2026 | 30 | 36.750,12 | 6.072.750,12 |
| Se registra el `YIELD` real de $ 37.100 el 01/12 | 6.073.100,00 | 01/12/2026 | 0 | 0,00 | 6.073.100,00 |
| Hoy = 15/12/2026 (mismo libro) | 6.073.100,00 | 01/12/2026 | 14 | 18.494,06 | 6.091.594,06 |

- El saldo inicial del cálculo del 01/12 es `5.000.000 + 36.000 = 5.036.000` (lo registrado hasta la línea base), que
  es el ejemplo B.
- El diálogo propone **$ 36.750** (`Math.round(36.750,12)`); el banco pagó $ 37.100 y eso es lo que se registra.
- El 15/12: `6.073.100 × (1,0825^(14/365) − 1) = $ 18.494,06` (sin cambios de tasa ni depósitos, coincide con el
  interés compuesto simple).

Meta de $ 10.000.000 para el 30/06/2027, vista el 15/12/2026 con saldo registrado $ 6.073.100: avance **60,7 %**,
faltan $ 3.926.900 y 197 días → `ceil(197 / 30,4167) = 7` meses → **$ 560.985,71 al mes**.

---

## 4. CDTs

### Reglas (D-20)

Todo en `src/modules/cdts/domain/cdt.ts` (tasas en % E.A., plazo en días calendario, base 365):

| Concepto | Fórmula | Función |
|---|---|---|
| Vencimiento | `inicio + plazo en días` | `maturityDate(start, termDays)` |
| Interés bruto | `round2(P × ((1 + EA)^(días/365) − 1))` | `grossInterest` |
| Retención en la fuente | `round2(max(0, bruto) × % / 100)`; **4 %** por defecto (editable) | `withholding` |
| Interés neto | `round2(bruto − retención)` | `netInterest` |
| Total a recibir | `round2(P + neto)` | `cdtProjection` |
| Días transcurridos | `diffDays(inicio, fecha)` acotado a `[0, plazo]` | `elapsedDays` |
| Avance del plazo | `días transcurridos / plazo` (1 decimal) | `elapsedPct` |
| Interés causado a la fecha | como el bruto, con los días transcurridos (tope: el plazo) | `accruedInterestToDate` |
| Estado | `ACTIVE`; `MATURED` si hoy ≥ vencimiento y no se ha liquidado; `LIQUIDATED` | `cdtStatus` |

**Pago periódico de intereses** (`periodicInterest`): períodos de **30 días por mes** (mensual 30,
trimestral 90, semestral 180), `períodos = max(1, round(plazo / días del período))` y cada período paga
`P × ((1 + EA)^(días del período/365) − 1)` **sin capitalizar**. En la proyección, el bruto total es
`pago por período × períodos`, algo menor que al vencimiento.

**Pagos periódicos registrados** (`payCdtInterest` en `src/modules/cdts/service.ts`, una sola transacción): con pago
mensual, trimestral o semestral, cada pago que hace el banco **antes del vencimiento** se registra como `YIELD` (bruto) y
`TAX` (retención) sobre el CDT y una `TRANSFER` del neto a la cuenta destino; el CDT conserva su capital. El calendario
(`interestPaymentSchedule`) sugiere una fecha cada `días del período` desde la apertura y el bruto del período en pesos
enteros; el interés del **último período** se recibe con la liquidación, por eso no está en el calendario. Un pago se
puede deshacer (`revertCdtInterestPayment`) mientras el CDT esté activo. El interés causado que se muestra descuenta lo
ya pagado (`pendingAccruedInterest`).

**Liquidación sugerida** (`suggestedLiquidation`, usada por el diálogo de liquidar): en **pesos enteros** (el banco no
paga centavos). Si la fecha es ≥ vencimiento, el bruto de la proyección; si es antes, el causado a esa fecha; en los dos
casos **menos los intereses brutos ya recibidos en pagos periódicos** (nunca negativo), para no contarlos dos veces.
Retención = `round(bruto redondeado × % / 100)`. El usuario puede corregir ambos valores antes de confirmar. La
liquidación debe ser posterior al último pago periódico.

**Liquidación** (`liquidateCdt` en `src/modules/cdts/service.ts`, una sola transacción de BD):

1. `YIELD` por el bruto sobre la cuenta del CDT (si > 0) y `TAX` por la retención (si > 0), con origen `SYSTEM`.
2. Se calcula el saldo del CDT a esa fecha con la regla de la sección 2 (incluye los dos movimientos anteriores).
3. `TRANSFER` de **todo ese saldo** a la cuenta destino (propia, activa y en COP).
4. El CDT queda `LIQUIDATED` y la cuenta archivada.

Validaciones: fecha ≥ apertura y ≤ hoy, retención ≤ bruto, saldo > 0. **Revertir** borra los `YIELD`, `TAX` y
`TRANSFER` de origen `SYSTEM` de esa fecha y reactiva el CDT. **Renovar** crea un CDT nuevo fondeado con una `TRANSFER`
desde la cuenta que se elija.

### Ejemplo: $ 10.000.000 a 90 días al 12 % E.A., abierto el 15/09/2026

Es el mismo caso verificado en las pruebas (`cdt.test.ts`) y citado en la sección 9 del plan.

1. Vencimiento: 15/09/2026 + 90 días = **14/12/2026**.
2. Factor: `1,12^(90/365) = 1,0283381569`.
3. Interés bruto: `10.000.000 × 0,0283381569 = ` **$ 283.381,57**.
4. Retención 4 %: `283.381,57 × 0,04 = ` **$ 11.335,26**.
5. Neto: `283.381,57 − 11.335,26 = ` **$ 272.046,31**; total a recibir **$ 10.272.046,31**.

Interés causado al 01/11/2026: 47 días de 90 (avance **52,2 %**) → `10.000.000 × (1,12^(47/365) − 1) = $ 147.000,07`. El
15/12/2026 (ya vencido) el causado se queda en el tope: $ 283.381,57.

Liquidación sugerida:

| Fecha de liquidación | Bruto sugerido | Retención sugerida |
|---|---|---|
| 14/12/2026 (al vencimiento) | $ 283.382 | `round(283.382 × 4 %) = round(11.335,28)` = $ 11.335 |
| 01/11/2026 (anticipada) | $ 147.000 | `round(147.000 × 4 %)` = $ 5.880 |

Movimientos que crea la liquidación del 14/12/2026 con los valores sugeridos (el CDT se abrió con una `TRANSFER` de
$ 10.000.000 desde una cuenta de ahorros):

| Fecha | Movimiento sobre el CDT | Efecto | Saldo del CDT |
|---|---|---|---|
| 15/09/2026 | `TRANSFER` de apertura (entra) | + 10.000.000,00 | 10.000.000,00 |
| 14/12/2026 | `YIELD` "Intereses de …" | + 283.382,00 | 10.283.382,00 |
| 14/12/2026 | `TAX` "Retención en la fuente de …" | − 11.335,00 | 10.272.047,00 |
| 14/12/2026 | `TRANSFER` "Liquidación de …" a la cuenta destino | − 10.272.047,00 | 0,00 |

La cuenta destino recibe **$ 10.272.047,00**. En los tableros, el rendimiento registrado de ese CDT queda en
`283.382 − 11.335 = $ 272.047` (sección 8).

### Ejemplo: pago mensual, $ 10.000.000 a 180 días al 12 % E.A.

- 6 períodos de 30 días; cada uno paga `10.000.000 × (1,12^(30/365) − 1) = $ 93.582,03` brutos, retención $ 3.743,28,
  neto $ 89.838,75.
- Proyección: bruto `93.582,03 × 6 = $ 561.492,18`, retención $ 22.459,69, neto $ 539.032,49.
- Al vencimiento (capitalizando) serían $ 574.793,65 brutos: la diferencia es el interés sobre el interés.
- Calendario (abierto el 01/01/2026): pagos el 31/01, 02/03, 01/04, 01/05 y 31/05 de **$ 93.582** brutos y $ 3.743 de
  retención cada uno (en pesos enteros); el sexto período (vence el 30/06) se recibe al liquidar.
- Con los 5 pagos registrados (5 × 93.582 = $ 467.910 brutos), la liquidación del 30/06 sugiere
  `561.492 − 467.910 = ` **$ 93.582** brutos y $ 3.743 de retención: la cuenta recibe $ 10.089.839 y, sumando los pagos,
  el capital más los 6 períodos netos **una sola vez** (verificado en `cdt-interest-payments.int.test.ts`).

---

## 5. Fondos de inversión colectiva (FIC)

### Reglas (D-22)

El **extracto** del fondo es la fuente de verdad del saldo. Todo en `src/modules/funds/domain/fund-math.ts`:

| Concepto | Fórmula | Función |
|---|---|---|
| Efecto de un movimiento | regla de la sección 2 (aporte = `TRANSFER` entrante, retiro = saliente) | `movementDelta` |
| Saldo contable a una fecha | saldo inicial + movimientos ≤ fecha (puede excluir ids) | `ledgerBalanceAt` |
| Rendimiento de un extracto | `saldo del extracto − saldo contable antes de su propio YIELD` | `snapshotYield` |
| Recalcular todos | `yield_i = (saldo_i − base_i) − Σ yields anteriores` | `computeSnapshotYields` |
| Aportes netos del período | Σ `TRANSFER` entrantes − salientes con fecha en `(desde, hasta]` | `netContributions` |
| Ganancia del período | `ganancia = fin − inicio − aportes netos` | `periodReturn` |
| Rentabilidad del período | `% = ganancia / (inicio + aportes netos / 2)` | `periodReturn` |
| E.A. implícita entre extractos | `(1 + %)^(365/días) − 1` con el `%` anterior | `impliedEaBetween` |
| Comisión de administración | `anual = saldo × % / 100`; `mensual = anual / 12` | `feeCostEstimate` |
| Descuadres | extractos donde `abs(saldo contable − saldo extracto) ≥ $ 1` | `outOfSyncSnapshots` |

`base_i` es el saldo contable a la fecha del extracto **sin** ningún `YIELD` de extractos (solo apertura, aportes,
retiros, ajustes…). Al guardar, editar o borrar un extracto, `syncSnapshotYields` (`src/modules/funds/service.ts`)
recalcula el `YIELD` de **todos** los extractos en orden de fecha: crea, actualiza o borra (si da 0) el movimiento
`YIELD` de origen `SYSTEM` enlazado a cada uno. Así el libro siempre cuadra con cada extracto.

Supuestos:

- El rendimiento puede ser **negativo** (un `YIELD` con signo menos).
- La rentabilidad del período es un **Dietz modificado simple**: supone que los aportes entran a mitad del período.
  Sirve para comparar fondos mes a mes; no es una TIR exacta. Si el capital `inicio + aportes / 2` es ≤ 0 devuelve
  `null`; la E.A. implícita es `null` si los días son ≤ 0 o la pérdida es ≥ 100 %.
- Solo las `TRANSFER` cuentan como aportes o retiros; cualquier otro movimiento del período queda dentro de la ganancia.
- La E.A. que se muestra del fondo es la que trae el último extracto; si no la trae, la implícita entre los dos últimos
  extractos (`latestRate` en `src/modules/funds/queries.ts`).

### Ejemplo: tres extractos con aporte, retiro y un mes negativo

Fondo abierto con una `TRANSFER` de $ 20.000.000 el 31/08/2026; aporte de $ 5.000.000 el 15/10/2026; retiro de
$ 2.000.000 el 10/11/2026.

| Extracto | Saldo extracto | Base (sin YIELD) | Yields anteriores | `YIELD` creado |
|---|---|---|---|---|
| 30/09/2026 | 20.150.000,00 | 20.000.000,00 | 0,00 | **+ 150.000,00** |
| 31/10/2026 | 25.330.000,00 | 25.000.000,00 | 150.000,00 | **+ 180.000,00** |
| 30/11/2026 | 23.280.000,00 | 23.000.000,00 | 330.000,00 | **− 50.000,00** |

Ejemplo del cálculo directo para el segundo: el saldo contable al 31/10 sin su propio `YIELD` es
`20.000.000 + 150.000 + 5.000.000 = 25.150.000`; `snapshotYield(25.330.000, 25.150.000) = $ 180.000,00`. Después, el
saldo contable en cada fecha es exactamente el del extracto y `outOfSyncSnapshots` no devuelve nada.

Rentabilidad entre extractos:

| Período | Días | Aportes netos | Ganancia | Capital | Rentabilidad | E.A. implícita |
|---|---|---|---|---|---|---|
| 30/09 → 31/10 | 31 | + 5.000.000 | 180.000 | 22.650.000 | 0,7947 % | **9,77 % E.A.** |
| 31/10 → 30/11 | 30 | − 2.000.000 | − 50.000 | 24.330.000 | − 0,2055 % | **− 2,47 % E.A.** |

Paso a paso del primero: `ganancia = 25.330.000 − 20.150.000 − 5.000.000 = 180.000`;
`capital = 20.150.000 + 5.000.000 / 2 = 22.650.000`; `180.000 / 22.650.000 = 0,7947 %`;
`(1,007947)^(365/31) − 1 = 9,77 %`. Sin descontar el aporte, la "rentabilidad" sería un absurdo 25,71 %.

**Descuadre:** si después se registra un aporte de $ 100.000 con fecha 20/10/2026, los extractos del 31/10 y del 30/11
quedan descuadrados (`outOfSyncSnapshots` los devuelve). Al recalcular, el `YIELD` del 31/10 baja a **$ 80.000** (el
aporte no era rendimiento) y el del 30/11 sigue en − $ 50.000.

**Comisión:** con 1,5 % anual sobre $ 23.280.000 → $ 349.200 al año, **$ 29.100 al mes** (estimado sobre el saldo
actual).

---

## 6. Inversiones (ETFs y acciones)

### Reglas (D-23)

Todo en `src/modules/investments/domain/positions.ts` y `portfolio.ts`. La cuenta `BROKERAGE` lleva el **efectivo** en
el libro contable; las posiciones se calculan desde las operaciones (`Trade`).

| Concepto | Fórmula | Función |
|---|---|---|
| Efectivo de una compra | `−(cantidad × precio + comisión)` → `INVESTMENT_BUY` | `tradeCashAmount` |
| Efectivo de una venta | `cantidad × precio − comisión` → `INVESTMENT_SELL` | `tradeCashAmount` |
| Efectivo de un dividendo | `price − fees` (bruto − retención) → `YIELD` | `tradeCashAmount` |
| Compra | `costo += cantidad × precio + comisión`; `costo promedio = costo / cantidad` | `computePositions` |
| Venta | sale al **costo promedio** (no lo cambia): `costo −= vendidas × costo promedio` | `computePositions` |
| Ganancia realizada | `vendidas × precio − comisión − vendidas × costo promedio` | `computePositions` |
| Valor de mercado | `cantidad × último precio ≤ fecha` (sin precio: al costo) | `valuePosition`, `latestPrice` |
| Ganancia no realizada | `valor de mercado − costo`; `% = no realizada / costo` | `valuePosition` |

Supuestos:

- Orden cronológico; el mismo día van compras, luego dividendos y al final ventas (`sortTrades`).
- Cantidades con 8 decimales (`roundQty`); si una venta deja la cantidad en 0, costo y costo promedio vuelven a 0.
- No se puede vender más de lo que se tiene (`findOversell`): se valida al crear, editar y borrar operaciones.
- El instrumento y la cuenta deben tener la **misma moneda** (`saveTrade` en `src/modules/investments/service.ts`).
- **Precio para valorar** (`buildPriceHistory` + `latestPrice`): el último ≤ fecha entre las cotizaciones guardadas
  (manuales) y el precio de cada compra o venta. Si coinciden en fecha, gana la cotización. Sin ningún precio, se
  valora al costo.
- Las comisiones de compra son parte del costo; la retención del dividendo **no** crea un `TAX`: el `YIELD` ya es neto.

### Ejemplo: VOO en una cuenta en USD

La cuenta recibió US$ 6.000 en efectivo antes de operar. Operaciones:

| Fecha | Operación | Efectivo | Cantidad | Costo total | Costo promedio | G/P realizada |
|---|---|---|---|---|---|---|
| 10/03/2026 | Compra 10 a 500, comisión 1 | − 5.001,00 | 10 | 5.001,00 | 500,10 | 0,00 |
| 10/06/2026 | Compra 5 a 540, comisión 1 | − 2.701,00 | 15 | 7.702,00 | 513,4667 | 0,00 |
| 10/09/2026 | Venta 6 a 580, comisión 1 | + 3.479,00 | 9 | 4.621,20 | 513,4667 | 398,20 |
| 01/10/2026 | Dividendo bruto 12,50, retención 1,88 | + 10,62 | 9 | 4.621,20 | 513,4667 | 398,20 |

Paso a paso de la venta: el costo que sale es `6 × 513,4667 = 3.080,80`; ganancia realizada
`6 × 580 − 1 − 3.080,80 = US$ 398,20`; costo restante `7.702 − 3.080,80 = 4.621,20`.

Valoración:

- Al 30/11/2026 no hay cotizaciones: se usa el precio de la última operación (580, del 10/09) → valor US$ 5.220,00.
- El 12/12/2026 se registra una cotización manual de 600. Al 15/12/2026: valor `9 × 600 = US$ 5.400,00`; ganancia no
  realizada `5.400 − 4.621,20 = US$ 778,80` (**16,85 %**); dividendos netos US$ 10,62.
- Efectivo: `6.000 − 5.001 − 2.701 + 3.479 + 10,62 = US$ 1.787,62`. Valor total de la cuenta:
  `1.787,62 + 5.400 = US$ 7.187,62`.

Conversión a pesos (`getPortfolio` en `src/modules/investments/queries.ts`): TRM vigente hoy $ 3.985,50 →
`7.187,62 × 3.985,50 = $ 28.646.259,51`. La no realizada equivale a $ 3.103.907,40 y la realizada a $ 1.587.026,10.
Ojo: **todos** los totales en COP (también la ganancia realizada y los dividendos) usan la TRM de hoy, no la del día de
la operación. Una cuenta en USD sin TRM registrada no entra en los totales en COP y la página lo avisa.

---

## 7. TRM y dólares

### Reglas

Todo en `src/modules/fx/domain/convert.ts`. La TRM la registra el usuario a mano (una por fecha; `upsertExchangeRate`) y
significa cuántos pesos vale 1 USD.

| Concepto | Regla | Función |
|---|---|---|
| Conversión | COP: el mismo monto. USD: `round2(monto × TRM)`; sin TRM (o TRM ≤ 0) → `null` | `toCop` |
| TRM vigente en una fecha | la de **mayor fecha ≤ esa fecha**; si no hay ninguna anterior, `null` | `rateAsOf` |
| Fecha de conversión de un mes | último día del mes, **sin pasar de hoy** | `conversionDate` |

Qué TRM usa cada pantalla:

| Pantalla / cálculo | Fecha cuya TRM se usa |
|---|---|
| Resumen: flujo de caja mensual, KPIs del mes, dona de gastos por categoría | `conversionDate(mes, hoy)` |
| Movimientos: totales de ingresos, gastos y rendimientos | `conversionDate(mes de cada movimiento, hoy)` |
| Tableros: flujo de caja del rango, gastos más grandes, comparativo por categoría | `conversionDate(mes, hoy)` |
| Patrimonio de hoy | TRM vigente **hoy** |
| Patrimonio histórico | `conversionDate(mes, hoy)` (el mes en curso es el patrimonio de hoy) |
| Inversiones: totales en COP | TRM vigente **hoy** |

**Si falta la TRM:** el monto en USD **se omite** (no se convierte a 0 ni con otra tasa) y el cálculo devuelve
`missingRate = true`; la UI muestra un aviso para registrar la TRM. Los montos en COP sí se suman.

### Ejemplo

TRM registradas: 3.900 (01/10/2026), 3.950 (31/10/2026), 4.120 (28/11/2026) y 3.985,50 (12/12/2026). Hoy 15/12/2026.

| Pregunta | Resultado |
|---|---|
| `rateAsOf(30/09/2026)` | `null` (no hay TRM anterior) |
| `rateAsOf(15/10/2026)` | 3.900 |
| `conversionDate(noviembre)` → `rateAsOf(30/11/2026)` | 30/11/2026 → 4.120 (la del 28/11) |
| `conversionDate(diciembre)` | 15/12/2026 (hoy, porque el mes no ha terminado) → 3.985,50 |

Totales de Movimientos (`totalsInCop` en `src/modules/transactions/domain/totals.ts`) con: ingreso $ 6.500.000 (01/11),
gasto $ 1.850.000 (03/11), gasto US$ 20 (05/11), gasto US$ 15 (20/09), rendimiento − $ 50.000 (30/11) y una
transferencia de $ 2.000.000:

- Gasto en USD de noviembre: `20 × 4.120 = $ 82.400` → gastos `1.850.000 + 82.400 = ` **$ 1.932.400**.
- El gasto de US$ 15 de septiembre **no** se suma: no hay TRM ≤ 30/09/2026 → `missingRate = true`.
- Ingresos **$ 6.500.000**; rendimientos **− $ 50.000**; la transferencia no cuenta en ninguno.

---

## 8. Resumen y tableros

Funciones puras en `src/modules/dashboard/domain/`; las consultas que las alimentan están en
`src/modules/dashboard/queries.ts`.

### 8.1 Flujo de caja y tasa de ahorro

- **Solo `INCOME` y `EXPENSE`** cuentan como ingreso y gasto (`CASHFLOW_TYPES`, D-9). Transferencias, rendimientos,
  impuestos, comisiones, ajustes y operaciones de inversión **no** entran. La moneda es la de la cuenta del movimiento.
- `neto = ingresos − gastos`.
- **Tasa de ahorro** (`savingsRate` en `cashflow.ts`): `(ingresos − gastos) / ingresos`, con 1 decimal; puede ser
  negativa; `null` si no hubo ingresos.
- Rango (`summarizeCashflow` en `cashflow-range.ts`): acumulado mes a mes, totales, promedio mensual
  (`total / número de meses`, también los meses en cero) y meses con déficit (neto < 0). La tasa de ahorro del rango se
  calcula sobre los totales, no como promedio de las mensuales.

Ejemplo (`buildCashflow` + `summarizeCashflow`, TRM de la sección 7):

| Mes | Ingresos | Gastos | Neto | Tasa de ahorro | Acumulado |
|---|---|---|---|---|---|
| Oct 2026 | 6.500.000,00 | 4.200.000,00 | 2.300.000,00 | 35,4 % | 2.300.000,00 |
| Nov 2026 | 6.500.000,00 | 6.982.400,00 | − 482.400,00 | − 7,4 % | 1.817.600,00 |
| Dic 2026 (al 15) | 7.695.650,00 | 2.100.000,00 | 5.595.650,00 | 72,7 % | 7.413.250,00 |
| **Total** | 20.695.650,00 | 13.282.400,00 | 7.413.250,00 | **35,8 %** | |

- Noviembre incluye un gasto de US$ 20 a 4.120 = $ 82.400. Diciembre, un ingreso de US$ 300 a 3.985,50 (TRM de hoy, el
  mes está en curso) = $ 1.195.650.
- Octubre: `(6.500.000 − 4.200.000) / 6.500.000 = 35,38 % → 35,4 %`.
- Promedio mensual: ingresos $ 6.898.550,00, gastos $ 4.427.466,67, neto $ 2.471.083,33; 1 mes con déficit.

### 8.2 Gastos por categoría (dona del Resumen)

`rankCategoryExpenses` (`cashflow.ts`): suma los `EXPENSE` del mes por categoría en COP (una sola TRM: la de
`conversionDate` del mes), de mayor a menor, con `% = categoría / total` a 1 decimal. Los gastos sin categoría, o de una
categoría borrada, van a **"Sin categoría"**.

Noviembre 2026: Arriendo $ 2.300.000 (57,8 %), Mercado $ 1.250.000 (31,4 %), Sin categoría $ 350.000 (8,8 %; incluye
$ 50.000 de una categoría borrada) y Suscripciones US$ 20 = $ 82.400 (2,1 %). Total $ 3.982.400.

### 8.3 Comparativo de categorías (Tableros)

- Períodos (`comparisonPeriods` en `compare.ts`): mes contra el mes anterior o año contra el año anterior. Si el período
  elegido **está en curso**, los dos se cortan en el mismo día: del 1 hasta hoy y lo mismo en el anterior, acotado a su
  último día (31/03 contra 28/02).
- Cada mes se convierte con su propia TRM (`categoryTotalsInCop`).
- `diferencia = actual − anterior`; `cambio % = diferencia / anterior` (1 decimal), `null` si antes era 0. Orden: de
  mayor a menor por el máximo entre actual y anterior.

Ejemplo, hoy 15/12/2026, modo mes: **01/12–15/12/2026 contra 01/11–15/11/2026**.

| Categoría | Actual | Anterior | Diferencia | Cambio |
|---|---|---|---|---|
| Arriendo | 0,00 | 2.300.000,00 | − 2.300.000,00 | − 100 % |
| Mercado | 610.000,00 | 500.000,00 | + 110.000,00 | + 22 % |
| Suscripciones (US$ 20 cada mes) | 79.710,00 | 82.400,00 | − 2.690,00 | − 3,3 % |
| **Total** | 689.710,00 | 2.882.400,00 | − 2.192.690,00 | − 76,1 % |

Las suscripciones cuestan lo mismo en dólares; la diferencia en pesos sale solo de la TRM (3.985,50 contra 4.120).

### 8.4 Patrimonio

`getNetWorth` (`queries.ts`) + `buildNetWorth` (`net-worth.ts`). Suma **todas** las cuentas (también las archivadas) con
este valor, en su moneda, y lo convierte con la TRM vigente hoy:

| Tipo de cuenta | Valor que aporta |
|---|---|
| Bancos, billeteras, efectivo, fondos | Saldo contable (sección 2; en fondos, cuadrado con el último extracto) |
| Cajitas | **Saldo estimado de hoy** (registrado + causado, sección 3) |
| CDTs | Saldo contable (el capital). El **interés causado no se suma**: va aparte, "Sin contar $ X causados en CDTs" |
| Inversiones | Efectivo + valor de mercado de las posiciones (sección 6) |

- Cuentas en 0 se omiten; las de USD sin TRM se omiten y marcan `missingRate`.
- Los saldos negativos **sí restan** del total, pero los porcentajes por tipo se calculan sobre `activos` = suma de los
  tipos con valor positivo (por entidad, igual con las entidades positivas).

Ejemplo, hoy 15/12/2026 (TRM 3.985,50), con las cuentas de los ejemplos anteriores y el CDT vencido pero aún sin
liquidar:

| Cuenta | Valor | En COP |
|---|---|---|
| Ahorros Bancolombia (sección 2) | $ 1.611.600,00 | 1.611.600,00 |
| Cuenta en USD (sección 2) | US$ 1.250,00 | 4.981.875,00 |
| Cajita Nu, estimado (sección 3) | $ 6.091.594,06 | 6.091.594,06 |
| CDT 90 días (sección 4) | $ 10.000.000,00 | 10.000.000,00 |
| FIC (sección 5) | $ 23.280.000,00 | 23.280.000,00 |
| Broker en USD (sección 6) | US$ 7.187,62 | 28.646.259,51 |
| Efectivo (en rojo) | − $ 80.000,00 | − 80.000,00 |
| **Patrimonio** | | **74.531.328,57** |

`activos` = $ 74.611.328,57 (sin el efectivo negativo). Por tipo: Inversiones 38,4 %, Fondo 31,2 %, CDT 13,4 %, Cuentas
bancarias 8,8 % ($ 6.593.475), Cajita 8,2 %, Efectivo − 0,1 %. Aparte: "Sin contar $ 283.381,57 causados en CDTs".

**Patrimonio histórico** (`buildNetWorthHistory` en `net-worth-history.ts`): al cierre de cada mes, saldo inicial (si la
cuenta ya existía) + movimientos acumulados hasta ese mes, más las posiciones de inversión valoradas a esa fecha; TRM
de `conversionDate`. Las cajitas van con su saldo **registrado** (el estimado diario solo existe para hoy); el punto del
mes en curso se reemplaza por el patrimonio de hoy. Con las dos cuentas de la sección 2:

- Octubre (31/10, TRM 3.950): `3.200.000 + 250 × 3.950 = $ 4.187.500,00`.
- Noviembre (30/11, TRM 4.120): `1.731.600 + 1.250 × 4.120 = $ 6.881.600,00`.

### 8.5 Rendimiento por producto (cajitas, CDTs y fondos)

`getProductYields` (`queries.ts`) + `summarizeProductYields` y `weightedRate` (`product-yields.ts`):

| Campo | Cajita | CDT | Fondo |
|---|---|---|---|
| Saldo | Saldo registrado | Capital si está activo; 0 si se liquidó | Saldo contable |
| E.A. | Tasa vigente hoy | Tasa pactada | Último extracto o implícita (sección 5) |
| Rendimiento registrado | `Σ YIELD − Σ TAX − Σ FEE` de la cuenta | ídem (bruto − retención) | ídem (puede ser < 0) |
| Pendiente | Causado estimado | Interés bruto causado a hoy | 0 |

- **E.A. promedio ponderada por saldo**: `Σ(saldo × E.A.) / Σ saldo`, solo productos activos con tasa y saldo > 0,
  2 decimales.
- Los rendimientos registrados por tipo incluyen los productos ya cerrados; saldo, tasa y pendiente, solo los activos.

Ejemplo con la cajita (sección 3), el CDT (sección 4, activo), el FIC (sección 5, sin E.A. en el extracto: implícita
− 2,47 %) y un CDT anterior ya liquidado con $ 250.000 de rendimientos netos:

| Producto | Saldo | E.A. | Registrado | Pendiente |
|---|---|---|---|---|
| Cajita Nu | 6.073.100,00 | 8,25 % | 73.100,00 | 18.494,06 |
| CDT 90 días | 10.000.000,00 | 12,00 % | 0,00 | 283.381,57 |
| FIC | 23.280.000,00 | − 2,47 % | 280.000,00 | 0,00 |
| CDT anterior (cerrado) | — | — | 250.000,00 | — |
| **Totales** | 39.353.100,00 | **2,86 %** | 603.100,00 | 301.875,63 |

E.A. ponderada: `(6.073.100 × 8,25 + 10.000.000 × 12 + 23.280.000 × (−2,4719)) / 39.353.100 = 2,86 %`. El FIC registra
`150.000 + 180.000 − 50.000 = $ 280.000`; la cajita, los dos `YIELD` de $ 36.000 y $ 37.100.

---

## 9. Recurrentes: próximas fechas

### Reglas

Todo en `src/modules/recurring/domain/schedule.ts`:

| Frecuencia | Siguiente fecha (`nextOccurrence`) |
|---|---|
| `DAILY` | + 1 día |
| `WEEKLY` | + 7 días |
| `BIWEEKLY` ("quincenal") | + **14 días** (no el 15 y el último de cada mes) |
| `MONTHLY` | mismo **día ancla** del mes siguiente, recortado al último día del mes si no existe |

- **Día ancla**: por defecto, el día de la próxima fecha de la regla. Como un 31 recortado a 28 de febrero perdería el
  31, `resolveAnchorDay` lo recupera: si la próxima fecha cae en el último día de su mes y el día del **primer
  movimiento** que generó la regla es mayor, el ancla es ese día.
- **Ponerse al día** (`dueOccurrences`): genera todas las fechas pendientes ≤ hoy y ≤ fecha final, máximo 60 por corrida
  (`MAX_CATCH_UP`). `finished` indica que la siguiente fecha ya pasó la fecha final.
- **Idempotencia** (`planRun`, usado por el cron diario): de las fechas pendientes, solo crea las que todavía no tienen
  un movimiento de esa regla.
- `upcomingDates` muestra en la UI las próximas N fechas sin pasar la fecha final.

### Ejemplos: días 29, 30 y 31 en meses cortos

| Regla mensual que empieza | Próximas fechas (`upcomingDates`) |
|---|---|
| 31/01/2027 | 31/01, 28/02, **31/03**, 30/04, 31/05, 30/06/2027 |
| 30/01/2027 | 30/01, 28/02, **30/03**, 30/04/2027 |
| 29/01/2027 | 29/01, 28/02, **29/03**/2027 |
| 29/01/2028 (bisiesto) | 29/01, **29/02**, 29/03, 29/04/2028 |

- Sin ancla, `nextOccurrence(28/02/2027)` daría 28/03/2027 (el error que se evita); con ancla 31 da 31/03/2027.
- `resolveAnchorDay(28/02/2027, 31) = 31` (28 es el último día de febrero y la referencia es mayor);
  `resolveAnchorDay(28/02/2027, sin referencia) = 28`; `resolveAnchorDay(15/03/2027, 31) = 15` (no es fin de mes).
- Otras frecuencias: quincenal desde 15/12/2026 → 29/12/2026; semanal desde 31/12/2026 → 07/01/2027.

### Ejemplo: el cron después de unos días sin correr

Regla mensual con próxima fecha 31/10/2026; hoy 15/12/2026:

- `dueOccurrences` → crea **31/10/2026 y 30/11/2026**; la nueva próxima fecha es **31/12/2026** (el ancla 31 se
  conserva).
- Con fecha final 30/11/2026: crea las mismas dos fechas y la regla queda terminada (`finished = true`).

Regla que ya generó movimientos el 31/01/2027 y el 28/02/2027, con próxima fecha 28/02/2027 y hoy 31/03/2027
(`planRun` con referencia = día 31 del primer movimiento): **omite** 28/02 (ya existe), **crea** 31/03/2027 y deja la
próxima fecha en 30/04/2027.

---

## 10. Mapa rápido: fórmula → archivo

Rutas relativas a `src/`:

| Tema | Archivo | Funciones principales |
|---|---|---|
| Tasas e interés compuesto | `lib/finance.ts` | `dailyRateFromEa`, `growthFactor`, `compoundInterest` |
| Redondeo y formato | `lib/money.ts` | `round2`, `formatMoney`, `formatPct` |
| Efecto de cada movimiento | `modules/transactions/domain/ledger.ts` | `accountDelta`, `counterpartDelta` |
| Saldos en SQL | `modules/accounts/queries.ts` | `ledgerDeltas`, `monthlyLedgerDeltas` |
| Cajitas | `modules/pockets/domain/estimate.ts`, `goal.ts` | `estimateAccruedYield`, `estimatePocket` |
| CDTs | `modules/cdts/domain/cdt.ts`, `modules/cdts/service.ts` | `cdtProjection`, `liquidateCdt` |
| Fondos | `modules/funds/domain/fund-math.ts`, `modules/funds/service.ts` | `computeSnapshotYields`, `periodReturn` |
| Inversiones | `modules/investments/domain/positions.ts`, `portfolio.ts` | `computePositions`, `valuePosition` |
| TRM | `modules/fx/domain/convert.ts` | `toCop`, `rateAsOf`, `conversionDate` |
| Totales de Movimientos | `modules/transactions/domain/totals.ts` | `totalsInCop` |
| Resumen y tableros | `modules/dashboard/domain/*.ts` | `buildCashflow`, `buildNetWorth`, `compareCategories` |
| Recurrentes | `modules/recurring/domain/schedule.ts` | `nextOccurrence`, `resolveAnchorDay`, `planRun` |

Cada archivo de `domain/` tiene su `*.test.ts` al lado con más casos. Si cambias una fórmula, actualiza la prueba, este
documento y, si aplica, la sección 9 del plan.
