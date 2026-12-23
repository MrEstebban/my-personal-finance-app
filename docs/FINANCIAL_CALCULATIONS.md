# Cálculos financieros de Mis Finanzas

> Qué fórmula usa la app para cada número que muestra, dónde está en el código y qué supone. Cada ejemplo se calculó
> **ejecutando las funciones reales** del dominio (no a mano). Para la estructura general ver
> [ARCHITECTURE.md](ARCHITECTURE.md); para las tablas y columnas, [DATA_MODEL.md](DATA_MODEL.md); para las decisiones
> (D-6, D-8, D-20 a D-23, D-27 a D-34), la sección 6 del [plan de desarrollo](DEVELOPMENT_PLAN.md), y para la tabla
> resumen de reglas, su sección 9.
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
8. [Tarjetas de crédito](#8-tarjetas-de-crédito)
9. [Préstamos entre personas](#9-préstamos-entre-personas)
10. [Resumen y tableros](#10-resumen-y-tableros)
11. [Recurrentes: próximas fechas](#11-recurrentes-próximas-fechas)
12. [Mapa rápido: fórmula → archivo](#12-mapa-rápido-fórmula--archivo)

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

**Fecha de "hoy" en los ejemplos: 15/12/2026** (en la sección 9, préstamos, **23/12/2026**).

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
- **Saldo estimado** = saldo registrado + causado. Es el valor que entra al patrimonio (sección 10).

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
`283.382 − 11.335 = $ 272.047` (sección 10).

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

## 8. Tarjetas de crédito

La tarjeta de crédito vive **dentro del libro contable** (D-27, [ADR 0016](adr/0016-tarjetas-en-el-libro-contable.md)):
es una cuenta `CREDIT_CARD` en pesos cuyo saldo (sección 2) es **negativo cuando se debe**. La deuda previa entra como
saldo inicial negativo. Cada operación es un movimiento normal:

| Operación | Movimiento | Efecto en la cuenta de la tarjeta |
|---|---|---|
| Compra | `EXPENSE` sobre la tarjeta, **en la fecha de la compra** | − monto (más deuda) |
| Pago | `TRANSFER` desde banco, billetera, efectivo o cajita hacia la tarjeta (con su `CardPayment`) | + monto (menos deuda) |
| Intereses, cuota de manejo, otros cargos | `FEE` sin categoría (D-30) | − monto |
| Devolución o reverso | `INCOME` en "Reembolsos" | + monto |
| Avance | `TRANSFER` desde la tarjeta | − monto |
| "El banco dice que debo X" | `ADJUSTMENT` por la diferencia (`adjustCardDebt`, reutiliza `adjustBalance`) | ± diferencia |

Una compra en dólares se registra por el **valor en pesos** que cobra el banco. La tarjeta de **débito** no es un
pasivo: es solo una ficha `Card` enlazada a una cuenta de banco o billetera (los gastos salen de esa cuenta con su
`cardId`) y no tiene ciclo, extractos ni deuda.

### Reglas: ciclo de facturación (D-28)

Todo en `src/modules/cards/domain/cycle.ts`. El ciclo es un historial de reglas (`CardCycle`, como las tasas de las
cajitas) con "aplica desde" (`effectiveFrom`):

| Concepto | Regla | Función |
|---|---|---|
| Regla válida | Corte entre 1 y 31; fecha límite como **día fijo** 1–31 **o** como **N días después del corte** (1–60, `MAX_DUE_DAYS_AFTER_CLOSING`), exactamente una de las dos | `validateCycleRule` |
| Día de corte en meses cortos | Si el mes no tiene ese día, el **último día** del mes (corte 31 → 30/04, 28/02; 29/02 en bisiesto) | `dayInMonth` |
| Regla vigente en una fecha | La de mayor `effectiveFrom ≤ fecha` | `cycleOn` |
| Cortes de un rango | Cada regla genera los cortes que caen **desde su `effectiveFrom` hasta antes del `effectiveFrom` de la siguiente**. En el mes del cambio puede haber dos cortes; un cambio a un día que ya pasó ese mes empieza el mes siguiente | `closingDatesBetween` |
| Fecha límite | N días: `corte + N`. Día fijo: ese día del mes del corte si cae **después** del corte; si no, el del mes siguiente (recortado al último día, puede cruzar de año). La calcula la regla que generó el corte | `dueDateFor` |
| Periodo de un extracto | Del **día siguiente al corte anterior** hasta el corte, **inclusive** (una compra del día de corte entra en ese extracto). El primer periodo empieza en el `effectiveFrom` de la primera regla | `periodEndingOn` |
| Periodo de un movimiento | El que cierra en el primer corte ≥ la fecha; un movimiento anterior al inicio de la tarjeta entra en el primer extracto | `statementPeriodFor` |
| Periodos ya cerrados | Cortes **anteriores a hoy**: el día de corte el periodo sigue abierto y se cierra desde el día siguiente | `closedPeriodsBetween` |

`nextClosingOnOrAfter` y `previousClosingBefore` buscan el corte siguiente o el anterior en una ventana de 93 días. Al
cambiar las fechas (`setCardCycle` en `src/modules/cards/service.ts`) la nueva regla no puede aplicar antes del inicio
de la tarjeta ni **en o antes del último extracto cerrado**: los extractos cerrados nunca se recalculan con otra regla;
solo cambian el periodo abierto y los siguientes.

### Reglas: deuda, cupo y extracto (D-27 y D-29)

Deuda y cupo en `src/modules/cards/domain/statement.ts` (`saldo` = saldo contable de la cuenta `CREDIT_CARD`):

| Concepto | Fórmula | Función |
|---|---|---|
| Deuda | `round2(max(0, −saldo))` | `debtFromBalance` |
| Saldo a favor | `round2(max(0, saldo))` (se pagó de más o hubo una devolución) | `creditInFavor` |
| Cupo disponible | `cupo − deuda + saldo a favor`; **negativo** si se está sobre el cupo; `null` sin cupo registrado | `availableCredit` |
| % del cupo usado | `deuda / cupo` a 1 decimal (puede pasar de 100 %); `null` sin cupo o con cupo ≤ 0 | `creditUsedPct` |

**Extracto** (`CardStatement`, en `src/modules/cards/statements.ts`):

- **Saldo facturado** = deuda de la cuenta de la tarjeta **al cierre del día de corte** (`debtFromBalance` de
  `accountBalanceAsOf(…, corte)`). Es **toda** la deuda a esa fecha, también la que quedó sin pagar del extracto
  anterior; los intereses que cobre el banco entran como `FEE` y suben la deuda. Si hay compras diferidas a cuotas,
  se resta el capital que aún no se factura (ver *Compras diferidas a cuotas* más abajo).
- `closeStatementTx` crea o recalcula el extracto de un corte: solo en una fecha de corte del historial y **desde el día
  siguiente** al corte (antes: "El extracto se cierra a partir del día siguiente al corte"). Guarda el periodo, la
  fecha límite y el saldo facturado.
- **Automático** (`SYSTEM`) vs. **datos del banco** (`WEB`): uno automático se recalcula cada vez que se vuelve a
  cerrar (por si se registraron compras tarde); `recordStatement` copia del extracto del banco el saldo (opcional: sin
  él queda el calculado) y el **pago mínimo**, y el extracto pasa a `WEB`, que ya no se recalcula. El mínimo no puede
  ser mayor que el saldo del extracto.
- **El pago mínimo no lo calcula la app**: solo existe si se copió del banco. Sin él, solo el pago total deja el
  extracto al día.
- **Cierre automático** (`closeDueStatements`, cron diario, después de los recurrentes): cierra los cortes ya pasados de
  las tarjetas de crédito activas mirando `AUTO_CLOSE_LOOKBACK_DAYS` = **93 días** atrás (recupera los días en que el
  cron no corrió). Idempotente: no duplica, recalcula los `SYSTEM` y salta los `WEB`; una tarjeta con error no frena a
  las demás. Un pago también cierra el corte que paga si aún no estaba cerrado.
- **Extracto estimado** (`paymentPreview` en `src/modules/cards/preview.ts`): si el último corte ya pasó pero todavía
  no tiene extracto, la pantalla, sus diálogos, el Resumen y el bot muestran uno **estimado** con la deuda a esa fecha
  (menos lo diferido a cuotas sin facturar),
  **sin mínimo** y sin pagos (`estimated = true`).

### Reglas: los cuatro tipos de pago (D-29)

Un pago es una `TRANSFER` hacia la tarjeta con su `CardPayment` (`payCard` en `src/modules/cards/statements.ts`, una
sola transacción de BD; sin fecha futura, desde una cuenta activa en la moneda de la tarjeta):

1. **Qué extracto paga** (`statementToPay`): el del **último corte antes de la fecha del pago** (un pago hecho el
   mismo día de corte paga el extracto anterior). El pago se enlaza a ese extracto **mientras le falte algo**; si ya
   está pagado, el pago queda sin extracto (abona al periodo abierto). Las transferencias hacia la tarjeta hechas desde
   Movimientos, el bot o los recurrentes se enlazan igual, como *Abono* (`syncCardPayment`).
2. **Qué deuda se valida**: la de la **fecha del pago** (un pago con fecha pasada no paga compras posteriores).
3. **Montos sugeridos** (`paymentOptions`, `suggestedPaymentAmount`), todos con tope en esa deuda:

| Tipo (`CardPaymentKind`) | Etiqueta | Monto sin escribir uno | Cuándo no se puede |
|---|---|---|---|
| `MINIMUM` | Pago mínimo | Lo que **falta del mínimo** | Sin extracto, sin mínimo registrado o con el mínimo ya cubierto |
| `STATEMENT_TOTAL` | Pago total del extracto | Lo que **falta del saldo facturado** | Sin extracto o con el extracto ya pagado |
| `FULL_BALANCE` | Pago total de la deuda | **Toda la deuda** a la fecha (incluye las compras después del corte) | — |
| `PARTIAL` | Abono | Lo escribe la persona | Siempre lleva monto |

4. **Validación** (`checkPayment`): el monto debe ser > 0, la tarjeta debe tener deuda y el pago **no puede superar la
   deuda**. Si un *Abono* queda por debajo del mínimo pendiente, se registra igual pero con un **aviso** ("el banco
   puede cobrar intereses de mora").

`payCard` exige que la cuenta de origen esté en la moneda de la tarjeta; en una transferencia entre monedas hecha desde
Movimientos, el extracto cuenta lo que **llega** a la tarjeta (`counterpartAmount`). `undoCardPayment` borra la
transferencia y su enlace.

### Reglas: estado del extracto (D-29)

`statementState` (`src/modules/cards/domain/statement.ts`) **deriva** el estado a una fecha de los pagos enlazados; no se
guarda. Con `pagado = Σ pagos`, `saldo = max(0, saldo facturado)`, `falta = max(0, saldo − pagado)`,
`mínimo = min(mínimo del banco, saldo)` (el mínimo **nunca supera el saldo**) y `falta del mínimo = max(0, mínimo −
pagado)`, se evalúa en este orden:

| # | Condición | Estado | Etiqueta (`labels.ts`) |
|---|---|---|---|
| 1 | `saldo = 0` (también con saldo a favor) | `NOTHING_DUE` | Sin saldo por pagar |
| 2 | `falta = 0` | `PAID` | Pagado |
| 3 | `falta del mínimo = 0` (antes **o después** de la fecha límite) | `MINIMUM_COVERED` | Mínimo cubierto |
| 4 | Hoy **>** fecha límite (el mismo día límite todavía no está vencido) | `OVERDUE` | Vencido |
| 5 | Hay pagos | `PARTIAL` | Pago parcial |
| 6 | Sin pagos | `PENDING` | Pendiente |

Sin mínimo conocido, la regla 3 nunca aplica: **solo el pago total** deja el extracto al día. Las etiquetas de los tipos
de pago y de los estados están en `src/modules/cards/domain/labels.ts`.

### Reglas: recordatorios de pago

`cardReminderKind` (`src/modules/cards/domain/reminders.ts`) decide el aviso del **último extracto cerrado** de cada
tarjeta; lo usa `sendCardReminders` (`src/modules/telegram/notifications.ts`) en el cron diario:

- Solo si todavía hay que pagar para quedar al día: estado `PENDING`, `PARTIAL` u `OVERDUE` (con el mínimo cubierto o
  el extracto pagado no se avisa).
- **SOON**: desde `fecha límite − N días` (N = 1, 2, 3 —por defecto—, 5 o 7 en Preferencias, `User.cardReminderDays`)
  si no se ha avisado desde ese día. **TODAY**: el día límite. **OVERDUE**: **una sola vez** después de vencer.
- `lastReminderOn` (el último día en que se avisó) evita repetir y **recupera** el aviso si el cron no corrió: cada
  aviso sale si `lastReminderOn` es anterior al inicio de su ventana. Como mucho tres avisos por extracto.
- Con la preferencia en "no enviar" (`cardReminderDays = null`) el usuario no recibe ningún recordatorio de tarjetas.

### Reglas: compras diferidas a cuotas (paso 18.13)

Fórmulas puras en `src/modules/cards/domain/installments.ts`; en la BD, `installment-ledger.ts` e `installments.ts`.

- **La compra sigue completa en la deuda**: es un `EXPENSE` por el valor total en su fecha (el gasto del mes es la
  compra entera) y el cupo disponible baja por todo. Diferirla solo cambia **cuánto factura cada extracto**.
- **Tasa**: se escribe la E.A. del extracto; la mensual vencida es `i = (1 + EA)^(1/12) − 1` (`monthlyRateFromEa` en
  `src/lib/finance.ts`). 26,82 % E.A. ≈ 2 % M.V. Con 0 % no hay intereses.
- **Tabla de amortización** (`amortizationSchedule`), con `P` = valor de la compra y `n` = cuotas (2 a 48); los
  intereses de la cuota k son `round2(saldo de capital antes de la cuota × i)`:
  - **Abono fijo a capital** (por defecto, lo usual en Colombia): capital = `round2(P / n)`; la cuota baja cada mes.
  - **Cuota fija** (sistema francés): cuota = `P × i / (1 − (1 + i)^−n)` (o `P / n` sin intereses); el capital de
    cada cuota es la cuota menos sus intereses.
  - La **última cuota** salda el capital que quede (absorbe el redondeo a centavos).
- **Corte de cada cuota** (`installmentSchedule`): la cuota k se factura en el **k-ésimo corte desde la compra**; un
  corte el mismo día de la compra cuenta (el periodo incluye el día de corte).
- **Capital por facturar** a una fecha (`installmentStatusAt`) = `P − capital de las cuotas con corte ≤ fecha`.
- **Saldo facturado** del extracto = `max(0, deuda al corte − capital por facturar de las compras diferidas)`
  (`billedBalance`). El extracto estimado usa la misma resta.
- **Intereses causados** (`dueInterestCharges`, `syncInstallmentCharges`): los de cada cuota cuyo corte ya pasó
  (corte < hoy, el extracto ya cerró), una sola vez, como `FEE` del sistema **el día del corte** ("Intereses cuota
  k/n · compra"). Así suben la deuda y entran en el saldo facturado de ese corte. Un interés borrado a mano no se vuelve
  a crear.
- **Pagada por anticipado** (`settledOn`): desde esa fecha las cuotas siguientes quedan canceladas (no se facturan ni
  causan intereses) y el capital por facturar es 0. El pago se registra aparte (abono o pago total de la deuda).
- **Cambiar las condiciones o la compra** (cuotas, tasa, forma, monto o fecha): se borran los intereses causados, se
  vuelven a causar con la tabla nueva y se recalculan los extractos automáticos desde la compra.
- **Limitación**: la app causa la cuota 1 por un mes completo; el banco puede cobrarla por los días entre la compra y
  el corte. Si no cuadra, se borra el interés de la app en Movimientos y se registra el del banco con "Cargo del
  banco".

**Ejemplo** (corte el 15). Televisor de $ 1.200.000 el 10/10 a 6 cuotas, 26,8242 % E.A. (≈ 2 % M.V.), abono fijo a
capital, y un mercado de $ 150.000 el 12/10 sin diferir:

| # | Corte | Capital | Intereses | Cuota | Capital pendiente |
|---|---|---|---|---|---|
| 1 | 15/10 | $ 200.000 | $ 24.000 | $ 224.000 | $ 1.000.000 |
| 2 | 15/11 | $ 200.000 | $ 20.000 | $ 220.000 | $ 800.000 |
| 3 | 15/12 | $ 200.000 | $ 16.000 | $ 216.000 | $ 600.000 |
| 4 | 15/01 | $ 200.000 | $ 12.000 | $ 212.000 | $ 400.000 |
| 5 | 15/02 | $ 200.000 | $ 8.000 | $ 208.000 | $ 200.000 |
| 6 | 15/03 | $ 200.000 | $ 4.000 | $ 204.000 | $ 0 |

- Extracto del 15/10: deuda al corte $ 1.374.000 (las dos compras + $ 24.000 de intereses) − $ 1.000.000 por
  facturar = **$ 374.000** = mercado + cuota 1.
- Si no se paga nada, el del 15/11 es $ 1.394.000 − $ 800.000 = **$ 594.000** (lo pendiente del anterior + cuota 2).
- Debes: toda la compra más los intereses causados; "Pago total del extracto" paga solo lo facturado y "Pago total de
  la deuda" incluye lo diferido.
- Con cuota fija, $ 1.000.000 a 3 cuotas al 2 % M.V. da tres cuotas de $ 346.754,67 (la última $ 346.754,68), con
  intereses de $ 20.000, $ 13.464,91 y $ 6.799,11.

### Ejemplo: Visa Oro de punta a punta

Cupo $ 5.000.000, registrada desde el 16/10/2026 sin deuda, **corte el 15** y pago **15 días después del corte**. Los
montos van en pesos enteros, como los muestra la app.

Ciclo (`closingDatesBetween`, `periodEndingOn`): cortes 15/11/2026, 15/12/2026, 15/01/2027; el extracto del 15/11 cubre
**16/10/2026–15/11/2026** con fecha límite **30/11/2026** (el primero empieza en el "aplica desde"); el del 15/12 cubre
16/11/2026–15/12/2026 con límite 30/12/2026.

Libro de la tarjeta (saldo de la sección 2; `debtFromBalance`, `availableCredit`, `creditUsedPct`):

| Fecha | Movimiento | Periodo (`statementPeriodFor`) | Deuda | Cupo disponible | % usado |
|---|---|---|---|---|---|
| 20/10/2026 | `EXPENSE` compra $ 850.000 | 15/11 | $ 850.000 | $ 4.150.000 | 17 % |
| 02/11/2026 | `EXPENSE` compra $ 1.200.000 | 15/11 | $ 2.050.000 | $ 2.950.000 | 41 % |
| 15/11/2026 | `EXPENSE` compra $ 350.000 (**día de corte**) | 15/11 | $ 2.400.000 | $ 2.600.000 | 48 % |
| 16/11/2026 | `EXPENSE` compra $ 400.000 | 15/12 | $ 2.800.000 | $ 2.200.000 | 56 % |
| 20/11/2026 | `TRANSFER` *Abono* $ 50.000 | 15/12 | $ 2.750.000 | $ 2.250.000 | 55 % |
| 25/11/2026 | `TRANSFER` *Pago mínimo* $ 70.000 | 15/12 | $ 2.680.000 | $ 2.320.000 | 53,6 % |
| 28/11/2026 | `TRANSFER` *Pago total del extracto* $ 2.280.000 | 15/12 | $ 400.000 | $ 4.600.000 | 8 % |
| 01/12/2026 | `FEE` cuota de manejo $ 24.900 | 15/12 | $ 424.900 | $ 4.575.100 | 8,5 % |
| 05/12/2026 | `EXPENSE` compra $ 180.000 | 15/12 | $ 604.900 | $ 4.395.100 | 12,1 % |
| 10/12/2026 | `TRANSFER` *Pago total de la deuda* $ 604.900 | 15/12 | $ 0 | $ 5.000.000 | 0 % |
| 12/12/2026 | `EXPENSE` compra $ 90.000 | 15/12 | $ 90.000 | $ 4.910.000 | 1,8 % |

La columna "Periodo" es el extracto en el que **cae** cada movimiento; los pagos, en cambio, **pagan** el extracto del
último corte antes de su fecha (el del 15/11).

**Extracto del 15/11/2026**: saldo facturado = deuda al 15/11 = `850.000 + 1.200.000 + 350.000 =` **$ 2.400.000** (la
compra del día de corte entra; la del 16/11 no). Se cierra desde el 16/11 y se registran los datos del banco con
**mínimo $ 120.000** (`WEB`). Pagos (`paymentOptions` con la deuda de la fecha del pago, `checkPayment`,
`statementState`):

| Fecha | Pago | Opciones antes del pago (mínimo / total extracto / deuda) | Monto | Estado después | Pagado | Falta | Falta del mínimo |
|---|---|---|---|---|---|---|---|
| 16/11/2026 | — | $ 120.000 / $ 2.400.000 / $ 2.800.000 | — | Pendiente | $ 0 | $ 2.400.000 | $ 120.000 |
| 20/11/2026 | *Abono* | $ 120.000 / $ 2.400.000 / $ 2.800.000 | $ 50.000 (con aviso) | Pago parcial | $ 50.000 | $ 2.350.000 | $ 70.000 |
| 25/11/2026 | *Pago mínimo* | $ 70.000 / $ 2.350.000 / $ 2.750.000 | $ 70.000 | Mínimo cubierto | $ 120.000 | $ 2.280.000 | $ 0 |
| 28/11/2026 | *Pago total del extracto* | $ 0 / $ 2.280.000 / $ 2.680.000 | $ 2.280.000 | Pagado | $ 2.400.000 | $ 0 | $ 0 |

- El abono de $ 50.000 se registra con el aviso de `checkPayment`: "Es menos que el pago mínimo pendiente ($ 120.000):
  el banco puede cobrar intereses de mora". *Abono* sin monto: "Escribe cuánto vas a abonar".
- El *Pago mínimo* del 25/11 sugiere lo que **falta** del mínimo ($ 70.000), no los $ 120.000 del banco; el *Pago total
  del extracto* del 28/11, lo que falta del saldo facturado (`2.400.000 − 120.000`).
- **10/12/2026, *Pago total de la deuda***: el extracto que paga sigue siendo el del 15/11 (último corte antes del
  10/12), ya pagado, así que el pago **no se enlaza** a ningún extracto. Opciones: mínimo $ 0 ("El pago mínimo de este
  extracto ya está cubierto"), total del extracto $ 0 ("El extracto ya está pagado") y deuda **$ 604.900**: incluye la
  compra del 16/11, la cuota de manejo y la compra del 05/12, posteriores al corte. Un pago de $ 700.000 da "El pago
  supera la deuda de la tarjeta ($ 604.900)"; con la deuda en 0, "La tarjeta no tiene deuda por pagar".
- Si ese *Pago total de la deuda* se hubiera registrado con fecha 30/11/2026, el monto sería la deuda a esa fecha,
  **$ 400.000** (sin la cuota de manejo ni la compra del 05/12).

**Extracto del 15/12/2026** (hoy, 15/12/2026, es el día de corte): `closedPeriodsBetween` aún devuelve solo el 15/11; el
periodo sigue abierto y un pago con fecha de hoy pagaría el extracto del 15/11. Desde el 16/12 el cron lo cierra con
saldo facturado **$ 90.000** (la compra del 12/12) y límite 30/12/2026. Antes de que se cierre, `paymentPreview` del
16/12 lo muestra **estimado**: $ 90.000, sin mínimo, estado Pendiente; opciones: mínimo `null` ("Registra el pago
mínimo del extracto del 15/12/2026 o usa otro tipo de pago"), total del extracto $ 90.000 y deuda $ 90.000. Una tarjeta
sin ningún corte pasado no tiene extracto: solo *Pago total de la deuda* o *Abono* ("La tarjeta aún no tiene un
extracto cerrado: usa Pago total de la deuda o Abono").

Otros estados del extracto del 15/11 ($ 2.400.000, límite 30/11/2026) según los pagos:

| Caso | Fecha | Estado | Falta | Falta del mínimo |
|---|---|---|---|---|
| Sin pagos | 30/11/2026 (día límite) | Pendiente | $ 2.400.000 | $ 120.000 |
| Sin pagos | 01/12/2026 | Vencido | $ 2.400.000 | $ 120.000 |
| Solo el abono de $ 50.000 | 01/12/2026 | Vencido | $ 2.350.000 | $ 70.000 |
| Abono + mínimo pagado tarde (02/12) | 02/12/2026 | Mínimo cubierto | $ 2.280.000 | $ 0 |
| Sin mínimo registrado, pagó $ 2.000.000 | 20/11/2026 | Pago parcial | $ 400.000 | `null` |
| Sin mínimo registrado, pagó $ 2.000.000 | 01/12/2026 | Vencido | $ 400.000 | `null` |
| Sin mínimo registrado, pagó $ 2.400.000 | 01/12/2026 | Pagado | $ 0 | `null` |

Un extracto de $ 90.000 con un mínimo de $ 120.000 tendría mínimo efectivo **$ 90.000** (nunca más que el saldo); uno
de $ 0 o con saldo a favor queda en "Sin saldo por pagar".

Cupo en otros casos (`availableCredit`, `creditUsedPct`, cupo $ 5.000.000): saldo − $ 5.200.000 → disponible
**− $ 200.000** y **104 %** usado (sobre el cupo); saldo a favor $ 30.000 → deuda $ 0 y disponible **$ 5.030.000**; sin
cupo registrado → disponible y % `null`.

### Ejemplo: cambios de fecha de corte, corte 31 y día fijo

Sobre la misma Visa (corte 15, 15 días después), con el extracto del 15/11 ya cerrado:

| Cambio | Cortes (`closingDatesBetween`) | Periodos nuevos (`periodEndingOn`) |
|---|---|---|
| Corte **28**, fecha límite **día fijo 5**, aplica desde 20/11/2026 | 15/11/2026, **28/11/2026**, 28/12/2026, 28/01/2027 | 16/11–28/11/2026, límite **05/12/2026**; 29/11–28/12/2026, límite **05/01/2027** |
| Corte **10**, 15 días después, aplica desde 20/11/2026 | 15/11/2026, **10/12/2026**, 10/01/2027 | 16/11–10/12/2026, límite 25/12/2026; 11/12/2026–10/01/2027, límite 25/01/2027 |

- En el primero, noviembre tiene **dos cortes**: el 15 con la regla vieja y el 28 con la nueva. La regla vieja deja de
  generar cortes desde el 20/11 (su 15/12 ya no existe).
- En el segundo, el día 10 ya pasó en noviembre cuando aplica la regla: el primer corte nuevo es el **10/12** y ese
  periodo es más largo (25 días).

Corte **31** desde el 01/01/2027, 15 días después: cortes 31/01/2027 (límite 15/02), **28/02/2027** (límite 15/03),
31/03/2027 (límite 15/04) y **30/04/2027** (límite 15/05); el periodo del 28/02 es 01/02/2027–28/02/2027.
`dayInMonth(febrero 2028, 31)` = **29/02/2028**.

Fecha límite con **día fijo** (`dueDateFor`):

| Corte | Día fijo | Fecha límite |
|---|---|---|
| 15/11/2026 | 20 | 20/11/2026 (mismo mes, después del corte) |
| 15/11/2026 | **5** | **05/12/2026** (el 5 de noviembre es antes del corte: mes siguiente) |
| 15/11/2026 | 15 | 15/12/2026 (el mismo día del corte no cuenta) |
| 28/12/2026 | 5 | 05/01/2027 (cruza de año) |
| 15/02/2027 | 31 | 28/02/2027 (recortado al último día) |
| 31/01/2027 | 30 | 28/02/2027 |

Validación (`validateCycleRule`): corte 32 → "El día de corte debe estar entre 1 y 31"; día fijo y N días a la vez (o
ninguno) → "Indica la fecha límite como día del mes o como días después del corte (solo una)"; 61 días → "Los días
después del corte deben estar entre 1 y 60".

Cierre automático: hoy 16/12/2026, el cron mira desde el `16/12/2026 − 93 días =` **14/09/2026**.

### Ejemplo: recordatorios del extracto del 15/11

Fecha límite 30/11/2026, 3 días antes (ventana desde el 27/11). Si **solo** se hubiera hecho el abono de $ 50.000 (el
mínimo sigue sin cubrir), `cardReminderKind` da:

| Hoy | Estado | Último aviso (`lastReminderOn`) | Aviso |
|---|---|---|---|
| 26/11/2026 | Pago parcial | — | ninguno (antes de la ventana) |
| 27/11/2026 | Pago parcial | — | **SOON** |
| 28/11/2026 | Pago parcial | 27/11/2026 | ninguno (ya se avisó) |
| 29/11/2026 (el cron no corrió el 27 ni el 28) | Pago parcial | — | **SOON** (se recupera) |
| 30/11/2026 | Pago parcial | 27/11/2026 | **TODAY** |
| 01/12/2026 | Vencido | 30/11/2026 | **OVERDUE** |
| 02/12/2026 | Vencido | 01/12/2026 | ninguno (una sola vez) |
| 03/12/2026 (el cron no corrió el 01 ni el 02) | Vencido | 30/11/2026 | **OVERDUE** (se recupera) |

En el ejemplo real el mínimo quedó cubierto el 25/11, así que el 27/11 no hay aviso (estado "Mínimo cubierto"); con el
extracto pagado, tampoco.

### Tarjetas en Resumen y Tableros

Detalle de cada cálculo en la sección 10; lo propio de las tarjetas:

- **Patrimonio** (`buildNetWorth` en `src/modules/dashboard/domain/net-worth.ts`): las cuentas de tipo
  `LIABILITY_TYPES` (`CREDIT_CARD`) **restan** del total (el saldo es negativo) y se reportan aparte en `liabilities`
  (lo que se debe, en positivo; un saldo a favor lo reduce). **No entran en la distribución por entidad** (la deuda de
  una tarjeta no "achica" el saldo del banco de la misma entidad); en la distribución por tipo quedan con valor
  negativo, para que el historial por tipo cuadre con el total. Resumen muestra "Activos − deudas".
- **Flujo de caja sin doble conteo** (D-9, D-27, D-30): la compra es el gasto (`EXPENSE`, en la fecha de la compra); el
  pago es una `TRANSFER` y **no** es gasto; los intereses y la cuota de manejo son `FEE`, gasto financiero **aparte** de
  "Gastos del mes"; la devolución es ingreso (`INCOME`).
- **Reporte de tarjetas en Tableros** (`src/modules/dashboard/domain/card-report.ts`, mismo rango de meses que el flujo
  de caja): `monthlyByCard` suma por mes y tarjeta, en COP, los `EXPENSE` hechos con cada tarjeta (gasto) y aparte los
  `FEE` con tarjeta (cargos); `monthlyDebt` da la deuda de cada tarjeta de crédito al cierre de cada mes (el mes en
  curso, a hoy; un saldo a favor cuenta como 0). `cardSeries` le da a cada tarjeta un lugar fijo por orden de creación:
  las primeras 5 (`MAX_CARD_SERIES`) van solas y el resto en "Otras".

Ejemplo con la Visa Oro (hoy 15/12/2026):

| Mes | Gasto con la tarjeta | Cargos (`FEE`) | Pagos (`TRANSFER`, no cuentan) | Deuda al cierre |
|---|---|---|---|---|
| Oct 2026 | $ 850.000 | $ 0 | $ 0 | $ 850.000 |
| Nov 2026 | $ 1.950.000 | $ 0 | $ 2.400.000 | $ 400.000 |
| Dic 2026 (al 15) | $ 270.000 | $ 24.900 | $ 604.900 | $ 90.000 |

En el flujo de caja las compras cuentan **una vez** ($ 3.070.000 en el rango) aunque la tarjeta se pagó con
$ 3.004.900 desde el banco; la cuota de manejo de $ 24.900 va en los cargos.

Patrimonio de hoy con la cuenta de ahorros de la sección 2 (Bancolombia, $ 1.611.600), la cajita de la sección 3 (Nu,
$ 6.091.594,06) y la Visa Oro de Bancolombia (saldo − $ 90.000):

- Total **$ 7.613.194,06**; activos $ 7.703.194,06; `liabilities` **$ 90.000**.
- Por tipo: Cajita 79,1 %, Cuenta bancaria 20,9 %, Tarjeta de crédito − $ 90.000 (− 1,2 %).
- Por entidad: Nu $ 6.091.594,06 (79,1 %) y Bancolombia **$ 1.611.600** (20,9 %), no $ 1.521.600: la deuda de la
  tarjeta no se descuenta de la entidad.

---

## 9. Préstamos entre personas

Los préstamos también viven **dentro del libro contable** (D-31,
[ADR 0017](adr/0017-prestamos-en-el-libro-contable.md)): cada préstamo es una cuenta en pesos de tipo
`LOAN_RECEIVABLE` (*me deben*: activo, saldo **positivo**) o `LOAN_PAYABLE` (*debo*: pasivo, saldo **negativo**), con
una ficha `LoanDetails` (persona y condiciones). **Lo que se debe** sale del saldo contable de esa cuenta (sección 2)
con el signo de cada lado (`owedFromBalance` en `src/modules/loans/domain/ledger-events.ts`): me deben = saldo; debo =
− saldo. Cada operación es un movimiento normal (`src/modules/loans/service.ts`):

| Operación | Movimiento | Efecto en lo que se debe |
|---|---|---|
| Presto (o *Prestar más*) | `TRANSFER` desde banco, billetera, efectivo o cajita (activa y en pesos) hacia el préstamo | + monto |
| Me prestan (o *Recibir más*) | `TRANSFER` desde el préstamo hacia mi cuenta | + monto |
| Préstamo que ya existía ("Ya existía (no mover dinero)") | **Saldo inicial** de la cuenta en la fecha del préstamo (+ me deben, − debo), sin transferencia | + monto |
| Me abonan / abono | `TRANSFER` en sentido contrario | − monto |
| Intereses del mes | `YIELD` (me deben) o `FEE` (debo) sin categoría, `source = SYSTEM`, "Intereses al dd/mm/aaaa · persona", el día de causación | + intereses |
| *Dar por perdido* (me deben) | `EXPENSE` en la categoría "Préstamos incobrables" por todo lo que se debía ese día | queda en 0 |
| *Me la perdonaron* (debo) | `INCOME` en la categoría "Deudas perdonadas" por todo lo que se debía ese día | queda en 0 |

**Por qué prestar no es un gasto** (ni recibir prestado un ingreso): el dinero solo cambia de lugar. Al prestar
$ 1.000.000, el banco baja $ 1.000.000 y "me deben" sube lo mismo: el patrimonio no cambia y el flujo de caja tampoco
(solo `INCOME` y `EXPENSE` cuentan, D-9). El abono es el movimiento inverso; aunque una parte pague intereses, esos
intereses ya se reconocieron como `YIELD` o `FEE` el día en que se causaron, así que no se cuentan dos veces. Solo
cambian el resultado los **intereses** (rendimiento o gasto financiero, aparte de "Ingresos/Gastos del mes", D-32) y el
**cierre sin pago** (una pérdida o una ganancia real). Movimientos no deja registrar ingresos ni gastos sobre un
préstamo ("Un préstamo no lleva ingresos ni gastos: usa una transferencia para prestar o abonar, o hazlo desde
Préstamos").

**Línea de tiempo** (`loanEventsFromLedger`): los cálculos no leen el libro directamente, sino una lista de eventos en
positivo. Todo movimiento que **sube** lo que se debe es un desembolso (`DISBURSEMENT`: el saldo inicial, prestar más)
y todo el que lo **baja** es un abono (`PAYMENT`), sea cual sea su tipo (transferencias de Préstamos, de Movimientos o
del bot, ajustes), salvo los intereses que causó la app (se calculan aparte, ver abajo) y el movimiento del cierre
(`WRITE_OFF`). El mismo día van primero los desembolsos, luego los intereses, luego los abonos y al final el cierre
(`sortLoanEvents`). Por ejemplo, una deuda que ya existía de $ 500.000 (saldo inicial − 500.000), una transferencia de
$ 200.000 desde el banco, un `FEE` de intereses de la app y el `INCOME` de "Me la perdonaron" por $ 310.000 dan
`DISBURSEMENT 500.000`, `PAYMENT 200.000` y `WRITE_OFF 310.000`.

### Reglas: condiciones del préstamo

`validateLoanTerms` (`src/modules/loans/domain/loan.ts`); los textos de error son los del formulario:

| Condición | Regla | Error |
|---|---|---|
| Tasa | **Mensual** en %, de 0 (sin interés) a 50 (`MAX_MONTHLY_RATE_PCT`: protege de escribir una E.A. por error) | "La tasa no puede ser negativa"; "Revisa la tasa: es mensual en porcentaje (máximo 50 %)" |
| Base del interés | "Sobre el saldo" (`OUTSTANDING`, por defecto) o "Sobre el monto prestado" (`ORIGINAL`) | — |
| Día de pago | 1–31; si no se escribe, el día del préstamo o, con cuotas fijas, el de la primera cuota (`defaultInterestDay`) | "El día de pago debe estar entre 1 y 31" |
| Forma de pago | "Cuando se pueda" (`FLEXIBLE`, por defecto, con fecha esperada opcional) o "Cuotas fijas" (`INSTALLMENTS`) | — |
| Cuotas | 1 a 120 (`MAX_LOAN_INSTALLMENTS`) | "El número de cuotas debe estar entre 1 y 120" |
| Primera cuota | Obligatoria con cuotas fijas, **después** de la fecha del préstamo y en el día de pago de su mes | "Escribe la fecha de la primera cuota"; "La primera cuota debe ser después de la fecha del préstamo"; "La primera cuota debe caer el día de pago del mes" |
| Fecha esperada | Opcional (solo "Cuando se pueda"), después de la fecha del préstamo | "La fecha esperada de pago debe ser después de la fecha del préstamo" |

Los abonos, *Prestar más* y el cierre no pueden tener fecha futura ni anterior al préstamo ("El préstamo empezó el
dd/mm/aaaa: usa esa fecha o una posterior").

### Reglas: intereses mensuales (D-32)

Fórmulas puras en `src/modules/loans/domain/interest.ts`; en la BD, `src/modules/loans/ledger.ts`:

| Concepto | Regla | Función |
|---|---|---|
| Días de causación | Cada mes el **día de pago**; en meses cortos, el **último día** (día 31 → 28/02, 30/04) y vuelve al 31 cuando el mes lo tiene | `interestDates`, `dayInMonth` |
| Primer día de causación | Cuotas fijas: la fecha de la primera cuota. Si no, el primer día de pago **después** del préstamo que esté **al menos 15 días** después (`MIN_FIRST_PERIOD_DAYS`): prestar el 5 con día de pago 6 no cobra un mes entero al día siguiente | `firstInterestDate` |
| Periodo | Del día de causación anterior (o de la fecha del préstamo) al día de causación. Se cobra como **un mes completo**, aunque el primero dure entre 15 y 45 días | `accrueInterest` |
| Interés del periodo | `round2(base × tasa mensual / 100)`; 0 sin tasa o sin capital pendiente | `monthlyInterest` |
| Base "Sobre el saldo" | El **capital pendiente** al cierre del día en que **empieza** el periodo | `accrueInterest` |
| Base "Sobre el monto prestado" | **Todo lo prestado** (incluye *Prestar más*) mientras quede capital; con el capital pagado, 0 | `monthlyInterest` |
| Sin intereses sobre intereses | La base nunca incluye los intereses pendientes | `monthlyInterest` |

- **La base se toma al inicio del periodo** (al cierre de ese día, así que un movimiento del mismo día de causación ya
  cuenta): un abono o un *Prestar más* a mitad de periodo cambia el interés **del periodo siguiente**, no el del
  periodo en curso.
- **Saldado o cerrado a mitad de periodo**: si el capital queda en **0 antes del día de causación** (se pagó todo, o
  se dio por perdido o perdonada), ese periodo **no** causa intereses y el préstamo no se reabre (`accrueInterest`
  mira el capital al cierre del día anterior a la causación). Un abono parcial sí deja causar el periodo en curso; y
  saldar **el mismo día** de la causación paga el interés de ese día, que ya estaba incluido en lo que se debía.
- **Causar** (`syncLoanInterest`): por cada periodo cerrado hasta hoy que aún no esté registrado y tenga monto, crea el
  `YIELD` o `FEE` del día de causación. La marca única `LoanInterestCharge` (préstamo, periodo) va antes del
  movimiento, así dos causaciones a la vez no duplican. Se causa al final de cada operación (crear, abonar, prestar
  más, cerrar) y en el **cron diario** (`accrueDueLoanInterest`, préstamos no archivados; recupera los días en que no
  corrió; cada préstamo en su propia transacción, uno con error no frena a los demás). Un préstamo con fecha pasada
  causa de una vez los periodos ya cerrados.
- **Proyección a hoy** (`projectLoan`): la pantalla, el Resumen y el bot muestran lo que se debe con **todos** los
  periodos cerrados hasta hoy, aunque el cron aún no los haya registrado; la diferencia es `unrecordedInterest` ("Por
  registrar" en el detalle).
- **Intereses ya registrados** (`recorded`): se respeta su monto; uno borrado a mano cuenta como 0 y no se vuelve a
  crear, salvo que un recálculo cubra su periodo.
- **Recalcular** (`recalculateLoanInterest`): un abono, *Prestar más*, el cierre o deshacerlo, o un movimiento creado,
  editado o borrado en Movimientos que toque el préstamo (`syncLoansAfterMovement`, desde la fecha más antigua de las
  dos en una edición), con fecha D, borra las marcas y los movimientos de los periodos que terminan **después** de D y
  los vuelve a causar con la línea de tiempo nueva. **Editar las condiciones** recalcula desde la fecha del préstamo
  (la tasa no tiene historial). El reparto de los abonos se deriva siempre de la línea de tiempo, así que también
  puede cambiar.

### Reglas: abonos y lo que se debe (D-33)

`loanState` (`src/modules/loans/domain/loan.ts`) recorre la línea de tiempo y lleva el **capital pendiente**, los
**intereses pendientes** (causados y sin pagar) y **lo que se debe = capital + intereses pendientes**, más lo
prestado, lo abonado y su reparto:

- **Reparto** (`splitPayment`, art. 1653 del Código Civil): `a intereses = min(abono, intereses pendientes)`;
  `a capital = min(abono − a intereses, capital)`; lo que sobre es pagado de más (`overpaid`). Un abono menor que los
  intereses pendientes no baja el capital ($ 5.000 sobre $ 10.000 de intereses: $ 5.000 a intereses, $ 0 a capital).
- **Tope** (`checkLoanPayment`, `recordLoanPayment`): el abono debe ser > 0 y **no mayor que lo que se debía en la
  fecha del abono**, con los intereses causados hasta ese día, registrados o no (`owedOn`). No se pueden pagar por
  adelantado intereses que aún no se causan. Errores: "El abono debe ser mayor a 0", "El abono supera lo que se debe
  ($ X)" y, sin saldo, "El préstamo no tiene saldo pendiente".
- El reparto **no se guarda**: la vista previa del diálogo y del bot usa lo que se debe hoy; el aviso después de
  guardar muestra el reparto real (con una fecha pasada puede variar).
- Si por algún movimiento se pagó de más, un desembolso posterior primero se cruza con ese saldo a favor: prestar
  $ 100.000, recibir $ 150.000 y prestar $ 200.000 deja $ 150.000 por cobrar y $ 250.000 prestados.

### Reglas: cuotas fijas

Fórmulas puras en `src/modules/loans/domain/installments.ts`, con la tabla compartida de `src/lib/amortization.ts`
(`amortize`, la misma de las compras diferidas de la sección 8), `P` = todo lo prestado (incluye *Prestar más*), `n` =
cuotas e `i` = tasa mensual:

- **"Sobre el saldo"** → **cuota fija** (sistema francés, `FIXED_PAYMENT`): cuota = `P × i / (1 − (1 + i)^−n)` (o
  `P / n` sin intereses); los intereses de la cuota k son `round2(saldo de capital antes de la cuota × i)` y el capital,
  la cuota menos sus intereses.
- **"Sobre el monto prestado"** → **interés plano** (`FLAT`): capital = `round2(P / n)` e intereses = `round2(P × i)` en
  todas las cuotas.
- La **última cuota** salda el capital que quede (absorbe el redondeo a centavos).
- **Fechas** (`loanInstallmentSchedule`): la cuota k vence `k − 1` meses después de la primera, el día de pago; en
  meses cortos, el último día.
- Con los abonos a tiempo, los intereses que causa `accrueInterest` cada mes **coinciden con los de la tabla**.

**Estado de cada cuota** (`installmentStates`): lo abonado en total (`paid` de `loanState`, intereses incluidos, sin
importar la fecha) va cubriendo las cuotas **en orden**:

| Estado | Etiqueta (`labels.ts`) | Condición |
|---|---|---|
| `PAID` | Pagada | Cubierta completa |
| `OVERDUE` | Vencida | Hoy **>** fecha de la cuota sin cubrirla completa (vence desde el día siguiente) |
| `PARTIAL` | Parcial | Tiene algo abonado y todavía no vence |
| `PENDING` | Pendiente | Sin abonos y todavía no vence |

**Estado del préstamo** (`loanStatus`, derivado; no se guarda), en este orden:

| # | Condición | Estado | Etiqueta |
|---|---|---|---|
| 1 | No se debe nada y hubo un cierre sin pago | `WRITTEN_OFF` | "Dado por perdido" (me deben) / "Perdonada" (debo) |
| 2 | No se debe nada | `SETTLED` | Saldado |
| 3 | Cuotas fijas con alguna cuota vencida, o "Cuando se pueda" con hoy **>** fecha esperada | `OVERDUE` | Atrasado |
| 4 | En otro caso | `CURRENT` | Al día |

**Próximo cobro o pago** (`nextDue` en `src/modules/loans/queries.ts`): con cuotas fijas, la cuota sin cubrir más
antigua (`nextInstallment`, puede estar vencida) por lo que le falta; "Cuando se pueda", la fecha esperada por todo lo
que se debe; sin saldo, ninguno.

### Reglas: *Dar por perdido* y *Me la perdonaron*

`writeOffLoan` (`src/modules/loans/service.ts`):

- **Monto** = lo que se debía **en la fecha del cierre**, con los intereses causados hasta ese día (registrados o no).
  Se registra como `EXPENSE` en "Préstamos incobrables" (me deben) o `INCOME` en "Deudas perdonadas" (debo); la
  categoría se crea si no existe. En la línea de tiempo es un `WRITE_OFF`: cierra intereses y capital en el mismo
  orden que un abono, pero **no cuenta como pagado** (`writtenOff`).
- Errores: "El préstamo no tiene saldo pendiente en esa fecha"; "El préstamo ya está cerrado". Con el préstamo cerrado
  no se puede *Prestar más*.
- *Deshacer cierre* (o borrar su movimiento en Movimientos) lo reabre y recalcula los intereses desde esa fecha.
- Desde la fecha del cierre **no se causan más intereses**, tampoco los del periodo en curso (regla "Saldado o cerrado
  a mitad de periodo"): el préstamo sigue cerrado (ver el ejemplo E).

### Reglas: recordatorios de cobro y de pago (D-34)

`loanDueDates` y `loanReminderKind` (`src/modules/loans/domain/reminders.ts`) deciden el aviso de cada préstamo; los
usa `sendLoanReminders` (`src/modules/telegram/notifications.ts`) en el cron diario, después de los de tarjetas:

- **Fechas** (`loanDueDates`), solo con saldo: con cuotas fijas, la **próxima** es la primera cuota con algo por cubrir
  y fecha ≥ hoy (la cuota de hoy todavía es próxima), por lo que le falta; lo **vencido** son las cuotas vencidas (la
  fecha más reciente, cuánto suman y cuántas son). "Cuando se pueda", la fecha esperada por todo lo que se debe:
  próxima hasta ese día, vencida desde el siguiente; sin fecha esperada no hay avisos.
- **SOON**: desde `fecha − N días` (N = 1, 2, 3 —por defecto—, 5 o 7 en Preferencias, `User.loanReminderDays`) si no
  se ha avisado desde ese día. **TODAY**: el mismo día. **OVERDUE**: una vez por **cada fecha vencida nueva**, si no se
  ha avisado desde el día siguiente a esa fecha. La próxima fecha manda; si además hay atraso, el mensaje lo menciona.
- `lastReminderOn` (uno por préstamo: el último día en que se avisó) evita repetir y **recupera** el aviso si el cron
  no corrió: cada aviso sale si `lastReminderOn` es anterior al inicio de su ventana. Se marca **antes** de enviar con
  una actualización condicional y se libera si ningún chat recibió el mensaje.
- Los préstamos saldados, cerrados o archivados no avisan; con "no enviar" (`loanReminderDays = null`) no sale ninguno.

### Ejemplo A: Juan, "Cuando se pueda", 2 % sobre el saldo

Presté **$ 1.000.000** a Juan el **01/10/2026** desde Nómina, al 2 % mensual sobre el saldo, sin fecha esperada. Día
de pago **1** (el del préstamo, `defaultInterestDay`). Hoy **23/12/2026**.

Días de causación (`interestDates`): el 01/10 es el mismo día del préstamo, así que el primero es el **01/11/2026**
(31 días); luego el 01/12/2026. Intereses (`accrueInterest`, `projectLoan`):

| Periodo | Base (capital al inicio) | Interés | Se debe al causar |
|---|---|---|---|
| 01/10/2026–01/11/2026 | $ 1.000.000 | $ 20.000 | $ 1.020.000 |
| 01/11/2026–01/12/2026 | $ 1.000.000 | $ 20.000 | $ 1.040.000 |

- Hoy se deben **$ 1.040.000**: capital $ 1.000.000 + $ 40.000 de intereses pendientes ("Al día"). Si el cron aún no
  los registró, `unrecordedInterest` = $ 40.000.
- **Abono de $ 100.000 hoy** (`splitPayment`): **$ 40.000 a intereses y $ 60.000 a capital**; queda **$ 940.000** (todo
  capital). Un abono de $ 1.100.000 da "El abono supera lo que se debe ($ 1.040.000)".
- El abono del 23/12 cae a mitad del periodo 01/12/2026–01/01/2027: ese periodo sigue con base $ 1.000.000
  (**$ 20.000** el 01/01/2027) y el siguiente baja a $ 940.000 (**$ 18.800** el 01/02/2027). Al 01/02/2027 se deben
  `940.000 + 20.000 + 18.800 =` **$ 978.800**.
- Lo que se debía al cierre de cada mes (`owedByMonth`, la gráfica del detalle): oct $ 1.000.000, nov $ 1.020.000, dic
  (a hoy) $ 940.000.
- En el libro: `TRANSFER` de $ 1.000.000 el 01/10 (el patrimonio no cambia), `YIELD` de $ 20.000 el 01/11 y el 01/12
  (rendimientos: el patrimonio sube $ 40.000) y `TRANSFER` de $ 100.000 hoy (el patrimonio no cambia).

### Ejemplo B: Ana, las dos bases con un abono pasado

$ 1.000.000 al 2 % desde el **01/09/2026** (día 1) y un abono de **$ 520.000 el 10/10/2026**. Ese día había $ 20.000
de intereses pendientes (el del 01/10): el abono va **$ 20.000 a intereses y $ 500.000 a capital** con las dos bases.

| Periodo | Sobre el saldo: base | Interés | Sobre el monto prestado: base | Interés |
|---|---|---|---|---|
| 01/09/2026–01/10/2026 | $ 1.000.000 | $ 20.000 | $ 1.000.000 | $ 20.000 |
| 01/10/2026–01/11/2026 | $ 1.000.000 (el abono es a mitad de periodo) | $ 20.000 | $ 1.000.000 | $ 20.000 |
| 01/11/2026–01/12/2026 | $ 500.000 | $ 10.000 | $ 1.000.000 | $ 20.000 |
| **Hoy (23/12/2026)** | capital $ 500.000 | **se deben $ 530.000** | capital $ 500.000 | **se deben $ 540.000** |

- Intereses causados: $ 50.000 sobre el saldo y $ 60.000 sobre el monto prestado; abonado $ 520.000 en los dos.
- Al cierre de cada mes: sep $ 1.000.000, oct $ 500.000, nov $ 520.000, dic $ 530.000 (sobre el saldo) o $ 540.000
  (sobre el monto prestado).
- Si el abono hubiera sido el **01/10** (el día en que empieza el periodo), ya contaría para ese periodo: sobre el
  saldo, el del 01/11 sería $ 10.000.
- *Prestar más*: con $ 500.000 más el 20/10/2026 sobre un préstamo de $ 1.000.000 del 01/10, el 01/11 se causan
  $ 20.000 (base $ 1.000.000) y el 01/12, $ 30.000 (base $ 1.500.000), con cualquiera de las dos bases.

### Ejemplo C: primer día de causación y meses cortos

Préstamo del 05/10/2026, "Cuando se pueda" (`firstInterestDate`):

| Día de pago | Primera causación | Por qué |
|---|---|---|
| 5 | 05/11/2026 | El 05/10 es el día del préstamo |
| 6 | 06/11/2026 | El 06/10 es 1 día después: menos de 15 |
| 19 | 19/11/2026 | El 19/10 es 14 días después: el primer periodo dura 45 días y se cobra como un mes |
| 20 | 20/10/2026 | 15 días exactos: alcanza (periodo corto, cobrado como un mes) |
| 31 | 31/10/2026 | 26 días |

Día de pago 31 desde el 15/01/2027: 31/01, **28/02**, 31/03, **30/04** y 31/05/2027 (`interestDates`). Desde el
20/01/2027, la primera es el 28/02/2027 (el 31/01 queda a 11 días).

### Ejemplo D: 4 cuotas fijas de $ 1.000.000 al 2 %

Préstamo del 01/10/2026, primera cuota el 01/11/2026, día 1 (`loanInstallmentSchedule`).

**Sobre el saldo** (cuota fija, sistema francés):

| # | Fecha | Capital | Intereses | Cuota | Capital pendiente |
|---|---|---|---|---|---|
| 1 | 01/11/2026 | $ 242.623,75 | $ 20.000,00 | $ 262.623,75 | $ 757.376,25 |
| 2 | 01/12/2026 | $ 247.476,22 | $ 15.147,53 | $ 262.623,75 | $ 509.900,03 |
| 3 | 01/01/2027 | $ 252.425,75 | $ 10.198,00 | $ 262.623,75 | $ 257.474,28 |
| 4 | 01/02/2027 | $ 257.474,28 | $ 5.149,49 | **$ 262.623,77** | $ 0,00 |

Intereses en total **$ 50.495,02**; se pagan $ 1.050.495,02. La última cuota absorbe los centavos (en pantalla, 4
cuotas de $ 262.624).

**Sobre el monto prestado** (plano): 4 cuotas de **$ 270.000** ($ 250.000 de capital + $ 20.000 de intereses);
intereses en total **$ 80.000**; se pagan $ 1.080.000.

Con cada cuota pagada en su fecha, `accrueInterest` causa exactamente los intereses de la tabla (francés: bases
$ 1.000.000, $ 757.376,25, $ 509.900,03 y $ 257.474,28; plano: $ 20.000 cada mes) y el 01/02/2027 el préstamo queda
"Saldado".

Estado de las cuotas (francés) si se abonan $ 262.623,75 el 01/11 y $ 100.000 el 20/11 (total $ 362.623,75):

| Hoy | Cuota 1 | Cuota 2 | Cuotas 3 y 4 | Préstamo |
|---|---|---|---|---|
| 20/11/2026 | Pagada | Parcial (falta $ 162.623,75) | Pendiente | Al día |
| 01/12/2026 (día de la cuota 2) | Pagada | Parcial (falta $ 162.623,75) | Pendiente | Al día |
| 02/12/2026 | Pagada | **Vencida** (falta $ 162.623,75) | Pendiente | **Atrasado** |

Con un abono tardío: $ 262.623,75 el 01/11 y $ 137.376,25 el 10/12/2026. El segundo paga los $ 15.147,53 de intereses
del 01/12 y $ 122.228,72 de capital; hoy (23/12/2026) se deben **$ 635.147,53**. La cuota 2 está **Vencida** (falta
$ 125.247,50) y el préstamo, **Atrasado**; el próximo cobro (`nextDue`) es la cuota 2 por $ 125.247,50, y para los
recordatorios la próxima fecha es la cuota 3 (01/01/2027, $ 262.623,75) con 1 cuota vencida (01/12/2026,
$ 125.247,50).

Meses cortos: 4 cuotas sin interés de $ 1.000.000, día 31, primera el 31/01/2027 → 31/01, **28/02**, 31/03 y
**30/04/2027**, de $ 250.000 cada una. Con la primera el 30/01/2027 y día 31: "La primera cuota debe caer el día de pago
del mes".

### Ejemplo E: dar por perdido a Juan

Con el préstamo del ejemplo A **sin** el abono, *Dar por perdido* el **10/12/2026**:

- Monto = lo que se debía ese día = **$ 1.040.000** (capital + los intereses del 01/11 y del 01/12): `EXPENSE` de
  $ 1.040.000 en "Préstamos incobrables" (cuenta en los gastos del mes). El cierre se reparte $ 40.000 a intereses y
  $ 1.000.000 a capital, sin contar como abono; se deben $ 0 y el estado es **"Dado por perdido"**. El patrimonio baja
  $ 1.040.000 (el activo desaparece).
- **Después del cierre** no se causa nada: el periodo 01/12/2026–01/01/2027 empezó con $ 1.000.000 de capital, pero
  el préstamo quedó en 0 el 10/12, así que el 01/01/2027 el interés es **$ 0**; el 05/01/2027 se deben $ 0 y sigue
  "Dado por perdido". Pagar los $ 1.040.000 el 10/12 en vez de cerrarlo da lo mismo: "Saldado" y sin más intereses.
- En un préstamo que debo, el cierre es *Me la perdonaron*: `INCOME` en "Deudas perdonadas", estado **"Perdonada"**.

### Ejemplo F: recordatorios de la deuda con Mamá

Debo a Mamá **$ 300.000 sin interés** en 3 cuotas de $ 100.000 el día 10, desde el 10/11/2026; ya pagué las dos
primeras ($ 200.000). Avisar 3 días antes; el último aviso fue el 10/12/2026. `loanDueDates` + `loanReminderKind`:

| Hoy | Próxima | Vencido | Último aviso (`lastReminderOn`) | Aviso |
|---|---|---|---|---|
| 06/01/2027 | Cuota 3, 10/01/2027, $ 100.000 | — | 10/12/2026 | ninguno (antes de la ventana) |
| 07/01/2027 | Cuota 3 | — | 10/12/2026 | **SOON** |
| 08/01/2027 | Cuota 3 | — | 07/01/2027 | ninguno (ya se avisó) |
| 09/01/2027 (el cron no corrió el 07 ni el 08) | Cuota 3 | — | 10/12/2026 | **SOON** (se recupera) |
| 10/01/2027 | Cuota 3 | — | 07/01/2027 | **TODAY** |
| 11/01/2027 (sin pagar) | — | 10/01/2027, $ 100.000, 1 cuota | 10/01/2027 | **OVERDUE** |
| 12/01/2027 | — | 10/01/2027 | 11/01/2027 | ninguno (una vez por fecha) |
| 13/01/2027 (el cron no corrió el 11 ni el 12) | — | 10/01/2027 | 10/01/2027 | **OVERDUE** (se recupera) |

- Con atraso y próxima a la vez (solo $ 100.000 pagados), hoy 23/12/2026: próxima la cuota 3 (10/01/2027) y vencida la
  cuota 2 (10/12/2026, $ 100.000). Si ya se avisó el 11/12, ninguno; sin aviso previo, **OVERDUE**; el 07/01/2027,
  **SOON** (la próxima manda y el mensaje menciona el atraso).
- "Cuando se pueda" con fecha esperada 15/01/2027: el 15/01 sigue "Al día" (aviso **TODAY**) y desde el 16/01 está
  "Atrasado"; el 20/01 lo vencido es todo lo que se debe, con fecha 15/01/2027.

### Préstamos en Resumen y Tableros

Detalle de cada cálculo en la sección 10; lo propio de los préstamos:

- **Patrimonio** (`buildNetWorth` en `src/modules/dashboard/domain/net-worth.ts`): cada préstamo aporta su **saldo
  contable** (los intereses ya registrados; los que faltan entran cuando el cron los registra). `LOAN_RECEIVABLE` es un
  activo con su propio grupo **"Préstamos que me deben"** en la distribución por entidad; `LOAN_PAYABLE` está en
  `LIABILITY_TYPES`, como las tarjetas: **resta** del total, se reporta en `liabilities`, no entra en la distribución
  por entidad y en la distribución por tipo queda negativo. Prestar, recibir prestado y abonar no cambian el total; los
  intereses lo suben (me deben) o lo bajan (debo) y el cierre sin pago lo baja o lo sube.
- **Flujo de caja** (D-9): prestar, recibir prestado y abonar son `TRANSFER` y **no** cuentan; los intereses
  (`YIELD`/`FEE`) van aparte; "Préstamos incobrables" sí es un gasto y "Deudas perdonadas" un ingreso.
- **Resumen** (`getLoansOverview` → `summarizeLoans` en `src/modules/loans/queries.ts`): "te deben" y "debes" suman lo
  que se debe **hoy** (proyectado, intereses por registrar incluidos) de los préstamos no archivados con saldo; el
  próximo cobro y el próximo pago son el `nextDue` más cercano de cada lado; y cuántos están atrasados.
- **Tableros → Préstamos** (`src/modules/dashboard/domain/loan-report.ts`, mismo rango de meses que el flujo de caja):
  `monthlyLoanInterest` suma por mes los `YIELD` de los préstamos que me deben (a tu favor) y los `FEE` de los que debo
  (a tu cargo); `monthlyLoanOwed` da lo que me deben y lo que debo al cierre de cada mes según el libro (el mes en
  curso, a hoy; un pago de más cuenta como 0).
- **Rentabilidad de tus productos** (`getProductYields`): los préstamos que me deben **con interés** son el tipo
  "Préstamos", con la tasa mensual llevada a **E.A.** (`eaFromMonthlyPct` en `src/lib/finance.ts`,
  `E.A. = (1 + m)^12 − 1`, a 2 decimales); saldo = lo que se debe hoy si está activo (no archivado, sin cierre y con
  saldo), si no 0; registrado = `Σ YIELD − Σ TAX − Σ FEE` de la cuenta; pendiente = `unrecordedInterest`. Los que debo
  y los que no tienen interés no aparecen.

Equivalencias (`eaFromMonthlyPct`): 0,5 % mensual = 6,17 % E.A.; 1 % = 12,68 %; 1,5 % = 19,56 %; **2 % = 26,82 %**
(no 24 %: la E.A. supone que el interés de cada mes se reinvierte, como en una cajita o un CDT, para poder comparar);
3 % = 42,58 %.

Tableros con Juan (ejemplo A, intereses registrados y el abono de hoy) y Mamá (ejemplo F: `TRANSFER` de $ 300.000 el
10/10/2026 y abonos de $ 100.000 el 10/11 y el 10/12):

| Mes | Intereses a tu favor | Intereses a tu cargo | Te deben al cierre | Debes al cierre |
|---|---|---|---|---|
| Oct 2026 | $ 0 | $ 0 | $ 1.000.000 | $ 300.000 |
| Nov 2026 | $ 20.000 | $ 0 | $ 1.020.000 | $ 200.000 |
| Dic 2026 (al 23) | $ 20.000 | $ 0 | $ 940.000 | $ 100.000 |

Patrimonio de hoy con Ahorros Bancolombia en $ 3.000.000, Juan ($ 940.000) y Mamá (saldo − $ 100.000):

- Total **$ 3.840.000**; activos $ 3.940.000; `liabilities` **$ 100.000**.
- Por tipo: Cuenta bancaria 76,1 %, Préstamo que me deben 23,9 %, Préstamo que debo − $ 100.000 (− 2,5 %).
- Por entidad: Bancolombia 76,1 % y "Préstamos que me deben" 23,9 %; la deuda con Mamá no se descuenta de ninguna
  entidad.

---

## 10. Resumen y tableros

Funciones puras en `src/modules/dashboard/domain/`; las consultas que las alimentan están en
`src/modules/dashboard/queries.ts`.

### 10.1 Flujo de caja y tasa de ahorro

- **Solo `INCOME` y `EXPENSE`** cuentan como ingreso y gasto (`CASHFLOW_TYPES`, D-9). Transferencias, rendimientos,
  impuestos, comisiones, ajustes y operaciones de inversión **no** entran. La moneda es la de la cuenta del movimiento.
- Con tarjeta de crédito, la compra es el gasto y el pago de la tarjeta es una transferencia: no hay doble conteo; los
  intereses y la cuota de manejo (`FEE`) van aparte (sección 8).
- Prestar, recibir prestado y abonar a un préstamo son transferencias y no cuentan; sus intereses (`YIELD`/`FEE`) van
  aparte; "Préstamos incobrables" sí es gasto y "Deudas perdonadas", ingreso (sección 9).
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

### 10.2 Gastos por categoría (dona del Resumen)

`rankCategoryExpenses` (`cashflow.ts`): suma los `EXPENSE` del mes por categoría en COP (una sola TRM: la de
`conversionDate` del mes), de mayor a menor, con `% = categoría / total` a 1 decimal. Los gastos sin categoría, o de una
categoría borrada, van a **"Sin categoría"**.

Noviembre 2026: Arriendo $ 2.300.000 (57,8 %), Mercado $ 1.250.000 (31,4 %), Sin categoría $ 350.000 (8,8 %; incluye
$ 50.000 de una categoría borrada) y Suscripciones US$ 20 = $ 82.400 (2,1 %). Total $ 3.982.400.

### 10.3 Comparativo de categorías (Tableros)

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

### 10.4 Patrimonio

`getNetWorth` (`queries.ts`) + `buildNetWorth` (`net-worth.ts`). Suma **todas** las cuentas (también las archivadas) con
este valor, en su moneda, y lo convierte con la TRM vigente hoy:

| Tipo de cuenta | Valor que aporta |
|---|---|
| Bancos, billeteras, efectivo, fondos | Saldo contable (sección 2; en fondos, cuadrado con el último extracto) |
| Cajitas | **Saldo estimado de hoy** (registrado + causado, sección 3) |
| CDTs | Saldo contable (el capital). El **interés causado no se suma**: va aparte, "Sin contar $ X causados en CDTs" |
| Inversiones | Efectivo + valor de mercado de las posiciones (sección 6) |
| Tarjetas de crédito | Saldo contable (negativo = deuda): **resta** y se reporta aparte como pasivo (`liabilities`); no entra en la distribución por entidad (sección 8) |
| Préstamos | Saldo contable (con los intereses ya registrados). Me deben: activo, en el grupo "Préstamos que me deben" de la distribución por entidad. Debo: pasivo, como las tarjetas (sección 9) |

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

### 10.5 Rendimiento por producto (cajitas, CDTs, fondos y préstamos)

`getProductYields` (`queries.ts`) + `summarizeProductYields` y `weightedRate` (`product-yields.ts`):

| Campo | Cajita | CDT | Fondo | Préstamo que me deben (solo con interés) |
|---|---|---|---|---|
| Saldo | Saldo registrado | Capital si está activo; 0 si se liquidó | Saldo contable | Lo que se debe hoy si está activo (no archivado, sin cierre y con saldo); si no, 0 |
| E.A. | Tasa vigente hoy | Tasa pactada | Último extracto o implícita (sección 5) | Tasa mensual en E.A. (`eaFromMonthlyPct`, sección 9) |
| Rendimiento registrado | `Σ YIELD − Σ TAX − Σ FEE` de la cuenta | ídem (bruto − retención) | ídem (puede ser < 0) | ídem (los intereses causados) |
| Pendiente | Causado estimado | Interés bruto causado a hoy | 0 | Intereses por registrar (`unrecordedInterest`) |

El tipo "Préstamos" solo aparece si hay alguno con interés.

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

## 11. Recurrentes: próximas fechas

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

## 12. Mapa rápido: fórmula → archivo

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
| Tarjetas: ciclo de facturación | `modules/cards/domain/cycle.ts` | `closingDatesBetween`, `dueDateFor`, `periodEndingOn`, `closedPeriodsBetween` |
| Tarjetas: deuda, cupo, estado y pagos | `modules/cards/domain/statement.ts`, `labels.ts` | `debtFromBalance`, `availableCredit`, `statementState`, `paymentOptions`, `checkPayment` |
| Tarjetas: extractos y pagos (BD) | `modules/cards/statements.ts`, `modules/cards/preview.ts` | `closeDueStatements`, `recordStatement`, `payCard`, `paymentPreview` |
| Tarjetas: recordatorios | `modules/cards/domain/reminders.ts` | `cardReminderKind` |
| Tarjetas: compras diferidas a cuotas | `modules/cards/domain/installments.ts`, `installment-ledger.ts`, `lib/finance.ts` | `amortizationSchedule`, `installmentSchedule`, `installmentStatusAt`, `billedBalance`, `syncInstallmentCharges`, `monthlyRateFromEa` |
| Tablas de amortización (compartidas) | `lib/amortization.ts` | `amortize` (`FIXED_PRINCIPAL`, `FIXED_PAYMENT`, `FLAT`) |
| Préstamos: condiciones, saldo, abonos y estado | `modules/loans/domain/loan.ts`, `labels.ts` | `validateLoanTerms`, `defaultInterestDay`, `loanState`, `splitPayment`, `checkLoanPayment`, `loanStatus`, `loanStatusLabel` |
| Préstamos: intereses | `modules/loans/domain/interest.ts`, `modules/loans/ledger.ts` | `firstInterestDate`, `interestDates`, `monthlyInterest`, `accrueInterest`, `projectLoan`, `owedByMonth`, `syncLoanInterest`, `recalculateLoanInterest` |
| Préstamos: cuotas fijas | `modules/loans/domain/installments.ts` | `loanInstallmentSchedule`, `installmentStates`, `nextInstallment` |
| Préstamos: libro y casos de uso (BD) | `modules/loans/domain/ledger-events.ts`, `modules/loans/service.ts`, `modules/loans/queries.ts` | `loanEventsFromLedger`, `owedFromBalance`, `recordLoanPayment`, `writeOffLoan`, `accrueDueLoanInterest`, `getLoansOverview` |
| Préstamos: recordatorios | `modules/loans/domain/reminders.ts` | `loanDueDates`, `loanReminderKind` |
| Préstamos: E.A. equivalente | `lib/finance.ts` | `eaFromMonthlyPct` |
| Resumen y tableros | `modules/dashboard/domain/*.ts` | `buildCashflow`, `buildNetWorth`, `compareCategories`, `monthlyDebt`, `monthlyLoanInterest`, `monthlyLoanOwed` |
| Recurrentes | `modules/recurring/domain/schedule.ts` | `nextOccurrence`, `resolveAnchorDay`, `planRun` |

Cada archivo de `domain/` tiene su `*.test.ts` al lado con más casos. Si cambias una fórmula, actualiza la prueba, este
documento y, si aplica, la sección 9 del plan.
