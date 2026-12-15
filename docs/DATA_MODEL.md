# Modelo de datos de Mis Finanzas

> Cada tabla de la base de datos, para qué existe, quién la escribe y qué reglas la protegen. Los diagramas ER están en
> [ARCHITECTURE.md, sección 7](ARCHITECTURE.md#7-modelo-de-datos); las decisiones de fondo (D-5 a D-11, D-20 a D-24),
> en el [plan de desarrollo](DEVELOPMENT_PLAN.md#6-decisiones-de-arquitectura-adr-resumidas).
> Fuente de verdad: `prisma/schema.prisma` (comentado) y `prisma/migrations/`. Si este documento y el esquema no
> coinciden, manda el esquema.

## Índice

1. [Idea central: un libro contable unificado](#1-idea-central-un-libro-contable-unificado)
2. [Mapa de tablas](#2-mapa-de-tablas)
3. [Autenticación](#3-autenticación)
4. [Núcleo contable](#4-núcleo-contable)
5. [Cajitas](#5-cajitas)
6. [CDTs](#6-cdts)
7. [Fondos (FIC)](#7-fondos-fic)
8. [Inversiones y TRM](#8-inversiones-y-trm)
9. [Recurrentes](#9-recurrentes)
10. [Telegram](#10-telegram)
11. [Reglas de integridad que se cumplen en código](#11-reglas-de-integridad-que-se-cumplen-en-código)
12. [Migraciones](#12-migraciones)
13. [Datos iniciales de un usuario nuevo](#13-datos-iniciales-de-un-usuario-nuevo)
14. [Borrado de un usuario](#14-borrado-de-un-usuario)

---

## 1. Idea central: un libro contable unificado

### 1.1 Account + Transaction

Dos tablas sostienen todo el modelo (D-5):

- **Todo lo que guarda dinero es una `Account`**: cuentas de ahorros, billeteras, efectivo, cajitas, CDTs, fondos y el
  efectivo de una cuenta de inversión. El `type` dice qué es, y los productos con datos propios tienen una tabla de
  detalle 1:1 cuya llave primaria es el mismo `accountId` (`PocketDetails`, `CdtDetails`, `FundDetails`).
- **Todo movimiento de dinero es una `Transaction`**: ingresos, gastos, transferencias, rendimientos, retenciones,
  ajustes y el efectivo de compras y ventas de acciones.

Por qué: historial, saldos, transferencias (p. ej. liquidar un CDT hacia una cajita) y patrimonio funcionan igual para
todos los productos, sin casos especiales. Un producto nuevo solo necesita su tabla de detalle.

### 1.2 Saldos calculados, nunca guardados

Ninguna tabla guarda saldos (D-6). El saldo de una cuenta a una fecha es:

```
saldo(cuenta, fecha) =
    openingBalance                         si openingDate ≤ fecha (si no, 0)
  + Σ efecto(type, amount)                 de los movimientos con accountId = cuenta y date ≤ fecha
  + Σ (counterpartAmount ?? amount)        de los movimientos con counterpartAccountId = cuenta y date ≤ fecha
```

Dónde está implementado:

| Pieza | Archivo | Qué hace |
|---|---|---|
| `accountDelta`, `counterpartDelta` | `src/modules/transactions/domain/ledger.ts` | Regla de signos en TypeScript (dominio puro) |
| `SQL_ACCOUNT_DELTA` | mismo archivo | La misma regla como `CASE` de SQL. **Debe coincidir** con `accountDelta` |
| `ledgerDeltas(userId, asOf)` | `src/modules/accounts/queries.ts` | Movimiento neto por cuenta hasta una fecha, agregado en SQL |
| `monthlyLedgerDeltas(userId)` | mismo archivo | Movimiento neto por cuenta y mes (saldos históricos, patrimonio) |
| `listAccounts`, `getAccount` | mismo archivo | Suman `openingBalance` (si aplica por fecha) + delta, con `round2` |

El SQL suma la parte de destino a cualquier fila con `counterpartAccountId`; en la práctica solo las `TRANSFER` lo
llenan (ver [sección 11](#11-reglas-de-integridad-que-se-cumplen-en-código)). La liquidación de CDTs, la estimación de
cajitas y el cuadre de fondos recalculan saldos en TypeScript con `accountDelta`/`counterpartDelta`, la misma regla.

Consecuencia: editar o borrar un movimiento corrige todos los saldos y reportes. "Cuadrar saldo" con el banco no
sobrescribe nada: crea un `ADJUSTMENT` por la diferencia (`adjustBalance` en `src/modules/accounts/service.ts`).

### 1.3 Convención de signos

`amount` es **positivo** en todos los tipos excepto `YIELD` y `ADJUSTMENT`, que llevan signo (un fondo puede perder,
un ajuste puede bajar el saldo) (D-8).

| `TransactionType` | Significado | Efecto en `accountId` | Efecto en `counterpartAccountId` |
|---|---|---|---|
| `INCOME` | Ingreso (salario, ventas…) | + `amount` | — |
| `EXPENSE` | Gasto | − `amount` | — |
| `TRANSFER` | Traslado entre dos cuentas propias | − `amount` | + `counterpartAmount ?? amount` |
| `YIELD` | Rendimiento (cajita, CDT, fondo, dividendo) | ± `amount` (con signo) | — |
| `TAX` | Retención o impuesto (p. ej. retención de un CDT) | − `amount` | — |
| `FEE` | Comisión | − `amount` | — |
| `ADJUSTMENT` | Ajuste para cuadrar con el saldo real | ± `amount` (con signo) | — |
| `INVESTMENT_BUY` | Efectivo que sale por una compra (ver `Trade`) | − `amount` | — |
| `INVESTMENT_SELL` | Efectivo que entra por una venta (ver `Trade`) | + `amount` | — |

`counterpartAmount` solo se llena cuando el destino tiene otra moneda (COP → USD): es lo que llega en la moneda del
destino. Rendimientos, impuestos y comisiones son tipos propios para no inflar los ingresos y gastos del mes (D-9): los
reportes de flujo de caja solo cuentan `INCOME` y `EXPENSE` (`CASHFLOW_TYPES`), y la rentabilidad de cajitas, CDTs y
fondos en Tableros es `YIELD − TAX − FEE` (`getProductYields` en `src/modules/dashboard/queries.ts`).

Hoy ningún flujo de la app crea movimientos `FEE`: las comisiones de compra y venta de acciones van dentro del monto
del `INVESTMENT_BUY`/`INVESTMENT_SELL` (ver [sección 8](#8-inversiones-y-trm)). El tipo ya existe: resta del saldo y
se descuenta de la rentabilidad en Tableros.

### 1.4 Origen del movimiento (`source`)

| `TransactionSource` | Significado | Quién lo usa |
|---|---|---|
| `WEB` (por defecto) | Lo registró el usuario | Movimientos, registro rápido, cuadrar saldo, rendimientos de cajita, inversiones |
| `TELEGRAM` | Lo registró el bot | Mensajes al bot y borradores de la IA confirmados |
| `SYSTEM` | Lo creó la app sola | Aperturas de cajitas, CDTs y fondos; liquidación de CDTs; extractos de fondos; recurrentes |

`source` no es decorativo: la reversión de un CDT borra solo los movimientos `SYSTEM` de la fecha de liquidación, y
"Deshacer" en el bot solo puede borrar movimientos `TELEGRAM`. En Movimientos se puede filtrar por origen.

### 1.5 Dinero, tasas, fechas e identificadores

| Concepto | En la BD | Detalle |
|---|---|---|
| Dinero | `Decimal(18,2)` en la moneda de la cuenta | Nunca `float`. Sumas grandes en SQL; en TypeScript `number` + `round2` (D-7) |
| Cantidades y precios de acciones | `Decimal(20,8)` y `Decimal(20,6)` | Fracciones de acción y precios con más decimales |
| Tasas E.A. | `Decimal(9,4)` en **porcentaje** | `9.25` = 9,25 % efectivo anual (D-11). Fórmulas en `src/lib/finance.ts` |
| Otros porcentajes | `withholdingPct` `Decimal(5,2)`, `annualFeePct` `Decimal(6,3)` | También en porcentaje (`4` = 4 %) |
| TRM | `Decimal(18,4)` | Cuántos COP vale 1 USD |
| Fechas contables | `@db.Date` (sin hora) | Textos `YYYY-MM-DD` en la app; "hoy" en `America/Bogota` (D-10, ver nota abajo) |
| Marcas de tiempo | `DateTime` (`createdAt`, `expiresAt`…) | Instantes reales, con hora |
| Monedas | enum `Currency`: `COP`, `USD` | Cada cuenta tiene la suya |
| Identificadores | `String @id @default(cuid())` | Salvo `TelegramLinkCode` (llave = código) y los detalles (llave = `accountId`) |

Las fechas se convierten en el borde con `toDbDate` / `fromDbDate` (`src/lib/dates.ts`, medianoche UTC): Vercel corre en
UTC y un gasto de las 9 p. m. del 31 no debe quedar el día 1.

Todo lo del usuario lleva `userId` (directo o a través de su cuenta o instrumento), para soportar varios usuarios.

---

## 2. Mapa de tablas

21 tablas y 12 enums.

| Grupo | Tabla | Para qué |
|---|---|---|
| Autenticación | `User` | El usuario: credenciales, 2FA, cuenta predeterminada |
| | `Session` | Sesiones abiertas (solo el hash del token) |
| | `RecoveryCode` | Códigos de recuperación del 2FA (hash) |
| | `LoginAttempt` | Intentos de login: límite de intentos y auditoría |
| Núcleo contable | `Institution` | Bancos, billeteras y plataformas |
| | `Account` | Todo lo que guarda dinero |
| | `Category` | Categorías de ingreso y gasto |
| | `Transaction` | El libro: cada movimiento de dinero |
| Cajitas | `PocketDetails`, `PocketRate` | Meta de la cajita e historial de tasas |
| CDTs | `CdtDetails` | Condiciones, estado y renovación del CDT |
| Fondos | `FundDetails`, `FundSnapshot` | Datos del fondo y sus extractos |
| Inversiones y TRM | `Instrument`, `Trade`, `PriceQuote`, `ExchangeRate` | Activos, operaciones, precios y TRM |
| Recurrentes | `RecurringRule` | Plantillas de ingresos y gastos que se repiten |
| Telegram | `TelegramLink`, `TelegramLinkCode`, `TelegramDraft` | Chats vinculados, códigos de vinculación, borradores de la IA |

---

## 3. Autenticación

### 3.1 `User`

**Para qué existe.** Un usuario de la app. No hay registro público: se crea con `npm run user:create`.

| Campo | Tipo | Nota |
|---|---|---|
| `username` | `String`, único | Se guarda y se busca en minúsculas (el script y el login lo normalizan) |
| `displayName` | `String` | Nombre que muestran la app y el bot |
| `passwordHash` | `String` | bcrypt, costo 12 |
| `totpSecretEnc` | `String?` | Secreto TOTP cifrado con AES-256-GCM (`ENCRYPTION_KEY`). Ver nota abajo |
| `totpEnabled` | `Boolean` (`false`) | 2FA activo |
| `totpLastStep` | `Int?` | Último *time-step* TOTP aceptado: impide reutilizar el mismo código (anti-replay) |
| `defaultAccountId` | `String?` | Cuenta del registro rápido y del bot. **Sin llave foránea** (ver sección 11) |
| `createdAt`, `updatedAt` | `DateTime` | |

`totpSecretEnc` se llena al empezar a configurar el 2FA (con `totpEnabled` aún en `false`); el 2FA solo queda activo
cuando el usuario confirma un código. Vuelve a `null` al desactivarlo.

**Restricciones.** `username` único.

**Relaciones.** Es la raíz: `Session`, `RecoveryCode`, `Institution`, `Account`, `Category`, `Transaction`,
`RecurringRule`, `Instrument`, `ExchangeRate`, `TelegramLink`, `TelegramLinkCode` y `TelegramDraft` cuelgan de él con
`onDelete: Cascade` (sección 14).

**Quién la escribe.**

- `scripts/create-user.ts`: crea el usuario con sus datos iniciales (sección 13), `--reset-password` (y cierra todas
  sus sesiones) y `--disable-2fa` (si perdiste el celular).
- `src/modules/auth/actions.ts`: cambio de contraseña, configurar/confirmar/desactivar 2FA, `totpLastStep` en cada
  código aceptado.
- `src/modules/accounts/service.ts`: `defaultAccountId` (`setDefaultAccount`, `repairDefaultAccount`).

### 3.2 `Session`

**Para qué existe.** Sesiones de navegador validadas contra la BD en cada request (D-12). La cookie `fin_session` lleva
un token aleatorio; en la tabla solo queda su SHA-256, así que un volcado de la BD no permite suplantar a nadie.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `tokenHash` | `String`, único | SHA-256 del token de la cookie |
| `userAgent`, `ip` | `String?` | Para identificar la sesión en Configuración → Seguridad |
| `createdAt`, `lastSeenAt` | `DateTime` | `lastSeenAt` se actualiza como máximo una vez por hora |
| `expiresAt` | `DateTime` | 14 días; se extiende al usarla (expiración deslizante) |

**Índices.** `tokenHash` único; índice por `userId`.

**Relaciones.** `user` → `Cascade`.

**Quién la escribe.** `src/modules/auth/session.ts` (crear al iniciar sesión, extender, cerrar),
`src/modules/auth/actions.ts` (cambiar la contraseña cierra las demás sesiones; revocar una sesión),
`scripts/create-user.ts --reset-password` (cierra todas) y `cleanupAuthData` (`src/modules/auth/cleanup.ts`, cron
diario: borra las vencidas).

### 3.3 `RecoveryCode`

**Para qué existe.** Los 10 códigos de recuperación (`XXXX-XXXX`) para entrar sin el celular. Se guardan como SHA-256
del código normalizado; el usuario los ve una sola vez.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `codeHash` | `String` | SHA-256 del código |
| `usedAt` | `DateTime?` | Se marca al usarlo; un código usado no vuelve a servir |

**Índices.** Índice por `userId`.

**Relaciones.** `user` → `Cascade`.

**Quién la escribe.** `src/modules/auth/actions.ts`: al confirmar el 2FA y al regenerarlos se reemplazan todos (en una
transacción de BD); al desactivar el 2FA se borran; en el segundo paso del login se marca `usedAt`.
`scripts/create-user.ts --disable-2fa` también los borra.

### 3.4 `LoginAttempt`

**Para qué existe.** Límite de intentos fallidos persistido en BD (en serverless un contador en memoria no sirve) y
auditoría de accesos (Configuración → Seguridad muestra los últimos 10).

| Campo | Tipo | Nota |
|---|---|---|
| `username` | `String` | El usuario que se intentó (exista o no) |
| `ip` | `String?` | |
| `success` | `Boolean` | |
| `createdAt` | `DateTime` | |

**Índices.** `(username, createdAt)` y `(ip, createdAt)`, las dos consultas del límite.

**Relaciones.** **Ninguna**: no tiene `userId` porque se registran intentos con usuarios que no existen. Por eso no se
borra con el usuario (sección 14).

**Reglas** (`src/modules/auth/rate-limit.ts`). Bloqueo con 5 fallos del mismo usuario (contados desde su último
acceso exitoso, dentro de 15 minutos) o 20 fallos desde la misma IP en 15 minutos. Cuenta tanto la contraseña como el
código 2FA.

**Quién la escribe.** `recordLoginAttempt` desde `loginAction` y `verifyTwoFactorAction`; `cleanupAuthData` (cron)
borra los de más de 90 días; `scripts/e2e-user.ts` borra los del usuario temporal de E2E.

---

## 4. Núcleo contable

### 4.1 `Institution`

**Para qué existe.** Banco, billetera o plataforma (Bancolombia, Nu, Nequi, Tyba, Trii…). Agrupa cuentas para el
patrimonio por entidad y le da color a la UI.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `name` | `String` | |
| `color` | `String?` | Color hexadecimal |
| `createdAt` | `DateTime` | |

**Restricciones.** Único `(userId, name)`. Además el servicio rechaza nombres repetidos sin importar mayúsculas.

**Relaciones.** `user` → `Cascade`. Al borrar una entidad, sus cuentas quedan sin entidad (`Account.institutionId` →
`SetNull`).

**Quién la escribe.** `src/modules/institutions/service.ts` (Configuración) y `seedUserDefaults` (sección 13).

### 4.2 `Account`

**Para qué existe.** Todo lo que guarda dinero (sección 1.1). El saldo no se guarda: se calcula (sección 1.2).

| `AccountType` | Qué es | Dónde se gestiona | Detalle 1:1 |
|---|---|---|---|
| `BANK` | Cuenta de ahorros o corriente | Cuentas | — |
| `WALLET` | Billetera digital (Nequi, Daviplata) | Cuentas | — |
| `CASH` | Efectivo | Cuentas | — |
| `POCKET` | Cajita o bolsillo con rentabilidad | Cajitas | `PocketDetails` |
| `CDT` | Certificado de depósito a término | CDTs | `CdtDetails` |
| `FUND` | Fondo de inversión colectiva (FIC) | Fondos | `FundDetails` |
| `BROKERAGE` | Efectivo en una plataforma de inversión | Inversiones | — (sus operaciones están en `Trade`) |

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `institutionId` | `String?` | Entidad |
| `parentAccountId` | `String?` | Cuenta "madre": solo en cajitas (viven dentro de una cuenta `BANK` o `WALLET`) |
| `type` | `AccountType` | No se cambia después de crear la cuenta |
| `name` | `String` | |
| `currency` | `Currency` (`COP`) | No se cambia después de crear la cuenta |
| `openingBalance` | `Decimal(18,2)` (`0`) | Saldo con el que empieza a llevarse la cuenta en la app |
| `openingDate` | `@db.Date` (hoy) | Desde cuándo cuenta `openingBalance` |
| `color`, `notes` | `String?` | |
| `archived` | `Boolean` (`false`) | Oculta la cuenta de los selectores sin perder su historia |
| `createdAt`, `updatedAt` | `DateTime` | |

**Índices.** `(userId, type)`: casi todas las pantallas listan cuentas de un usuario por tipo.

**Relaciones y borrado.**

- `user` → `Cascade`; `institution` → `SetNull`; `parentAccount` → `SetNull` (si se borra la cuenta madre, la cajita
  sigue existiendo sin madre).
- Al borrar una cuenta se borran en cascada: sus movimientos (**tanto los que salen como los que llegan a ella**),
  `PocketDetails`/`CdtDetails`/`FundDetails`, sus `Trade` y sus `RecurringRule`.
- Por eso el código casi nunca borra cuentas con historia: cuentas y cajitas solo se borran sin movimientos; un fondo
  solo si no tiene más que los rendimientos de sus extractos; un CDT solo si está activo (y se lleva su transferencia de
  apertura). Lo demás se **archiva**.

**Quién la escribe.**

| Tipo | Servicio | Particularidades |
|---|---|---|
| `BANK`, `WALLET`, `CASH` | `src/modules/accounts/service.ts` | COP o USD. Crear, editar, archivar, borrar y cuadrar saldo |
| `POCKET` | `src/modules/pockets/service.ts` | Saldo inicial o transferencia de apertura desde una cuenta en COP |
| `CDT` | `src/modules/cdts/service.ts` | `openingBalance = principal` o transferencia de apertura (`openingBalance = 0`) |
| `FUND` | `src/modules/funds/service.ts` | Siempre COP. Saldo inicial o transferencia de apertura |
| `BROKERAGE` | `src/modules/investments/service.ts` | COP o USD; `openingBalance = 0` y `openingDate = hoy` |

### 4.3 `Category`

**Para qué existe.** Clasifica ingresos y gastos para los reportes y le permite al bot adivinar la categoría.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `kind` | `CategoryKind` | `INCOME` (ingreso) o `EXPENSE` (gasto) |
| `name` | `String` | |
| `icon` | `String?` | Nombre de ícono de lucide (`shopping-cart`, `car`…) |
| `color` | `String?` | Color hexadecimal |
| `keywords` | `String[]` (`[]`) | Palabras clave para el bot (`src/modules/telegram/matching.ts`) |
| `archived` | `Boolean` (`false`) | |
| `createdAt` | `DateTime` | |

**Restricciones.** Único `(userId, kind, name)`: puede existir "Regalos" de gasto y de ingreso. El servicio además
rechaza duplicados sin importar mayúsculas.

**Relaciones.** `user` → `Cascade`. `Transaction.categoryId` y `RecurringRule.categoryId` → `SetNull`. La app no borra
categorías, solo las archiva, así que el `SetNull` solo actuaría si se borrara una categoría por fuera de la app.

**Quién la escribe.** `src/modules/categories/service.ts` (Configuración) y `seedUserDefaults` (sección 13).

### 4.4 `Transaction`

**Para qué existe.** El libro contable único: cada movimiento de dinero de la app es una fila aquí (sección 1).

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `date` | `@db.Date` | Fecha contable |
| `type` | `TransactionType` | Sección 1.3 |
| `amount` | `Decimal(18,2)` | Positivo, salvo `YIELD` y `ADJUSTMENT` |
| `accountId` | `String` | Cuenta principal (en una transferencia, el origen) |
| `counterpartAccountId` | `String?` | Destino; solo en `TRANSFER` |
| `counterpartAmount` | `Decimal(18,2)?` | Lo que llega al destino si tiene otra moneda; `null` si es la misma |
| `categoryId` | `String?` | Solo en `INCOME`/`EXPENSE` (las transferencias no llevan categoría) |
| `note` | `String?` | Hasta 300 caracteres en los formularios |
| `source` | `TransactionSource` (`WEB`) | Sección 1.4 |
| `recurringRuleId` | `String?` | Regla recurrente que lo generó |
| `createdAt`, `updatedAt` | `DateTime` | |

**Índices.** `(userId, date)` para el historial y los reportes; `(accountId, date)` y `(counterpartAccountId, date)`
para los saldos y el detalle de una cuenta; `categoryId` para los reportes por categoría.

**Relaciones y borrado.**

- `account` y `counterpartAccount` → `Cascade` (borrar cualquiera de las dos cuentas borra la transferencia).
- `category` → `SetNull`; `recurringRule` → `SetNull` (borrar una regla conserva los movimientos que ya creó).
- Inversas 1:1: `trade` (`Trade.transactionId`, `Cascade`: borrar el movimiento borra la operación) y `fundSnapshot`
  (`FundSnapshot.yieldTransactionId`, `SetNull`: borrar el rendimiento deja el extracto sin enlace).

**Quién la escribe.**

| Servicio | Tipos | `source` |
|---|---|---|
| `src/modules/transactions/service.ts` (web y registro rápido) | `INCOME`, `EXPENSE`, `TRANSFER` | `WEB` |
| `src/modules/telegram/service.ts` (a través de `createTransaction`) | `INCOME`, `EXPENSE` | `TELEGRAM` |
| `src/modules/accounts/service.ts` (`adjustBalance`) | `ADJUSTMENT` | `WEB` |
| `src/modules/pockets/service.ts` | `TRANSFER` de apertura · `YIELD` ("Registrar rendimientos") | `SYSTEM` · `WEB` |
| `src/modules/cdts/service.ts` | `TRANSFER` de apertura; `YIELD`, `TAX` y `TRANSFER` de liquidación | `SYSTEM` |
| `src/modules/funds/service.ts` | `TRANSFER` de apertura; `YIELD` por extracto | `SYSTEM` |
| `src/modules/investments/service.ts` (`saveTrade`) | `INVESTMENT_BUY`, `INVESTMENT_SELL`, `YIELD` (dividendo) | `WEB` |
| `src/modules/recurring/service.ts` (`runDueRecurring`) | `INCOME`, `EXPENSE` | `SYSTEM` |

Desde Movimientos solo se **editan** `INCOME`, `EXPENSE` y `TRANSFER`; el resto se edita desde su sección. Se puede
**borrar** cualquier movimiento excepto los que tienen `Trade` (se borran desde Inversiones, que valida las ventas).

---

## 5. Cajitas

Ver D-21. Aportes y retiros son `TRANSFER` normales; "Registrar rendimientos" crea un `YIELD` con signo y desde esa
fecha arranca la siguiente estimación (`src/modules/pockets/domain/estimate.ts`).

### 5.1 `PocketDetails`

**Para qué existe.** Datos propios de una cuenta `POCKET`: su meta de ahorro.

| Campo | Tipo | Nota |
|---|---|---|
| `accountId` | `String`, llave primaria | = `Account.id` de la cajita |
| `goalAmount` | `Decimal(18,2)?` | Meta (para la barra de progreso) |
| `goalDate` | `@db.Date?` | Fecha objetivo |

**Relaciones.** `account` → `Cascade`; `rates` (historial de tasas).

**Quién la escribe.** `src/modules/pockets/service.ts` (`createPocket`, `updatePocket` y `addPocketRate` con
`upsert`).

### 5.2 `PocketRate`

**Para qué existe.** Historial de tasas E.A. de una cajita: los bancos cambian la tasa y la estimación del interés
diario debe usar la vigente cada día. La vigente en un día es la de mayor `effectiveFrom ≤ ese día`.

| Campo | Tipo | Nota |
|---|---|---|
| `pocketId` | `String` | → `PocketDetails.accountId` |
| `effectiveFrom` | `@db.Date` | Desde cuándo aplica |
| `rateEa` | `Decimal(9,4)` | Porcentaje E.A. |

**Restricciones.** Único `(pocketId, effectiveFrom)`: registrar una tasa en un día que ya tiene una la reemplaza
(`upsert`). En código: una cajita siempre conserva al menos una tasa.

**Relaciones.** `pocket` → `Cascade`.

**Quién la escribe.** `src/modules/pockets/service.ts` (`createPocket` crea la primera, `addPocketRate`,
`deletePocketRate`).

---

## 6. CDTs

Ver D-20. Fórmulas en `src/modules/cdts/domain/cdt.ts`.

### 6.1 `CdtDetails`

**Para qué existe.** Las condiciones del CDT (para proyectar intereses y el causado a la fecha), su estado y la cadena
de renovaciones.

| Campo | Tipo | Nota |
|---|---|---|
| `accountId` | `String`, llave primaria | = `Account.id` del CDT |
| `principal` | `Decimal(18,2)` | Capital invertido |
| `startDate` | `@db.Date` | Apertura |
| `termDays` | `Int` | Plazo en días |
| `maturityDate` | `@db.Date` | Vencimiento; se calcula de `startDate + termDays` y se guarda para poder consultarlo |
| `rateEa` | `Decimal(9,4)` | Porcentaje E.A. |
| `interestPayment` | `InterestPayment` (`AT_MATURITY`) | Con pago periódico, el interés total es la suma de los pagos (sin capitalizar) |
| `withholdingPct` | `Decimal(5,2)` (`4`) | Retención en la fuente sobre los rendimientos, en porcentaje |
| `certificateNumber` | `String?` | Número del título |
| `autoRenew` | `Boolean` (`false`) | Preferencia: deja marcada la opción "Renovar al liquidar". No renueva nada solo |
| `status` | `CdtStatus` (`ACTIVE`) | |
| `liquidatedAt` | `@db.Date?` | Fecha de liquidación |
| `renewedToId` | `String?` | CDT que nació de renovar este. **Sin llave foránea** (ver sección 11) |

| Enum | Valores |
|---|---|
| `CdtStatus` | `ACTIVE` (vigente), `LIQUIDATED` (liquidado: cuenta archivada) |
| `InterestPayment` | `AT_MATURITY` (al vencimiento), `MONTHLY` (mensual), `QUARTERLY` (trimestral), `SEMIANNUAL` (semestral) |

**Relaciones.** `account` → `Cascade`.

**Quién la escribe.** `src/modules/cdts/service.ts`, siempre dentro de `db.$transaction`:

- **Crear**: `Account` (`CDT`) + `CdtDetails`; si hay cuenta de origen (activa y en COP), `openingBalance = 0` y una
  `TRANSFER` `SYSTEM` de apertura; si no, `openingBalance = principal`.
- **Editar** (solo activos): recalcula `maturityDate` y ajusta el saldo inicial o la transferencia de apertura.
- **Liquidar**: `YIELD` (intereses brutos) y `TAX` (retención) sobre la cuenta del CDT, `TRANSFER` de todo el saldo a
  la cuenta destino (activa, en COP, distinta del CDT), `status = LIQUIDATED`, `liquidatedAt` y cuenta archivada. La
  fecha no puede ser anterior a la apertura ni futura.
- **Revertir**: borra los `YIELD`/`TAX`/`TRANSFER` `SYSTEM` del CDT en `liquidatedAt` y lo reactiva. Se niega si el CDT
  renovado todavía existe.
- **Renovar** (solo liquidados): crea el CDT nuevo fondeado desde la cuenta destino y enlaza `renewedToId`.
- **Eliminar** (solo activos): limpia los `renewedToId` que lo apuntan y borra la cuenta (en cascada, sus movimientos).

También la lee `sendCdtReminders` (`src/modules/telegram/notifications.ts`): CDTs activos que vencen hoy, en 3 días o
que ya vencieron.

---

## 7. Fondos (FIC)

Ver D-22. Fórmulas en `src/modules/funds/domain/fund-math.ts`.

### 7.1 `FundDetails`

**Para qué existe.** Datos propios de un fondo de inversión colectiva.

| Campo | Tipo | Nota |
|---|---|---|
| `accountId` | `String`, llave primaria | = `Account.id` del fondo |
| `fundName` | `String?` | Nombre oficial del fondo en la entidad |
| `riskProfile` | `RiskProfile` (`MODERATE`) | `CONSERVATIVE` (conservador), `MODERATE` (moderado), `AGGRESSIVE` (agresivo) |
| `annualFeePct` | `Decimal(6,3)?` | Comisión de administración anual, en porcentaje; se usa para estimar su costo |

**Relaciones.** `account` → `Cascade`; `snapshots`.

**Quién la escribe.** `src/modules/funds/service.ts` (`createFund`, `updateFund`).

### 7.2 `FundSnapshot`

**Para qué existe.** La foto del extracto del fondo en una fecha (normalmente fin de mes). El fondo no informa
rendimientos diarios, así que el libro se cuadra con cada extracto: el rendimiento del periodo es la diferencia entre
el saldo del extracto y el saldo contable a esa fecha, y se registra como un `YIELD` con signo.

| Campo | Tipo | Nota |
|---|---|---|
| `fundId` | `String` | → `FundDetails.accountId` |
| `date` | `@db.Date` | Fecha del extracto (no anterior a la apertura del fondo ni futura) |
| `balance` | `Decimal(18,2)` | Saldo según el extracto |
| `rateEa` | `Decimal(9,4)?` | Rentabilidad E.A. que reporta el extracto |
| `accumulatedReturns`, `totalContributions`, `totalWithdrawals` | `Decimal(18,2)?` | Datos informativos del extracto |
| `yieldTransactionId` | `String?`, único | El `YIELD` que cuadra el libro con este extracto |
| `createdAt` | `DateTime` | |

**Restricciones.** Único `(fundId, date)`: un extracto por fecha. `yieldTransactionId` único: cada rendimiento
pertenece a un solo extracto.

**Relaciones.** `fund` → `Cascade`; `yieldTransaction` → `SetNull`.

**Quién la escribe.** `src/modules/funds/service.ts`, dentro de `db.$transaction`: `saveFundSnapshot`,
`deleteFundSnapshot` y `resyncFund` llaman a `syncSnapshotYields`, que recalcula en orden de fecha el `YIELD` de
**todos** los extractos del fondo (crea, actualiza o borra si la diferencia es 0). Así un aporte registrado después con
fecha anterior también queda cuadrado. Si un `YIELD` de extracto se borra desde Movimientos, el enlace queda en `null`
y el siguiente cuadre lo vuelve a crear.

---

## 8. Inversiones y TRM

Ver D-23. El saldo contable de una cuenta `BROKERAGE` es su **efectivo**; las posiciones se calculan desde los `Trade`
(costo promedio ponderado, `src/modules/investments/domain/positions.ts`) y se valoran con el último precio.

### 8.1 `Instrument`

**Para qué existe.** Un activo que el usuario sigue y opera (ETF, acción, bono…).

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `ticker` | `String` | Se guarda en mayúsculas |
| `name` | `String` | |
| `kind` | `InstrumentKind` (`ETF`) | `ETF`, `STOCK` (acción), `BOND` (bono), `CRYPTO` (cripto), `OTHER` (otro) |
| `currency` | `Currency` (`USD`) | Moneda en que cotiza; debe coincidir con la de la cuenta donde se opera |
| `exchange` | `String?` | Bolsa |
| `createdAt` | `DateTime` | |

**Restricciones.** Único `(userId, ticker)`. En código: no se cambia la moneda ni se borra un instrumento que tenga
operaciones (aunque la llave de `Trade` tenga `Cascade`).

**Relaciones.** `user` → `Cascade`; `trades` y `prices` se borran en cascada con él.

**Quién la escribe.** `src/modules/investments/service.ts` (`saveInstrument`, `deleteInstrument`).

### 8.2 `Trade`

**Para qué existe.** Una operación sobre un instrumento: cantidad y precio para calcular posiciones. Su efecto en
efectivo es una `Transaction` enlazada 1:1.

| Campo | Tipo | Nota |
|---|---|---|
| `accountId` | `String` | Cuenta `BROKERAGE` |
| `instrumentId` | `String` | |
| `type` | `TradeType` | `BUY` (compra), `SELL` (venta), `DIVIDEND` (dividendo) |
| `date` | `@db.Date` | No puede ser futura |
| `quantity` | `Decimal(20,8)` | Unidades; en un dividendo se guarda 0 |
| `price` | `Decimal(20,6)` | Precio unitario; en un dividendo, el monto bruto recibido |
| `fees` | `Decimal(18,2)` (`0`) | Comisión; en un dividendo, la retención |
| `transactionId` | `String`, único | Movimiento de efectivo de la operación |
| `createdAt` | `DateTime` | |

| `TradeType` | `Transaction` enlazada | `amount` |
|---|---|---|
| `BUY` | `INVESTMENT_BUY` | `quantity × price + fees` |
| `SELL` | `INVESTMENT_SELL` | `quantity × price − fees` |
| `DIVIDEND` | `YIELD` | `price − fees` (bruto − retención) |

**Índices.** `(accountId, date)`; `transactionId` único.

**Relaciones.** `account`, `instrument` y `transaction` → `Cascade`. No tiene `userId`: la pertenencia se valida por
`account.userId`.

**Quién la escribe.** `src/modules/investments/service.ts`: `saveTrade` crea o edita la operación y su movimiento en
una sola transacción de BD y rechaza ventas de más unidades de las que se tienen en cualquier punto de la serie
(`findOversell`); `deleteTrade` borra el movimiento y la operación cae en cascada.

### 8.3 `PriceQuote`

**Para qué existe.** Precio de un instrumento en una fecha, para valorar posiciones. Se usa el último precio
`≤ fecha`; si no hay cotización, el de la última compra o venta.

| Campo | Tipo | Nota |
|---|---|---|
| `instrumentId` | `String` | |
| `date` | `@db.Date` | No puede ser futura |
| `price` | `Decimal(20,6)` | |
| `source` | `PriceSource` (`MANUAL`) | `MANUAL` (a mano) o `API` (reservado para `PriceProvider`; hoy no se usa) |

**Restricciones.** Único `(instrumentId, date)`: registrar otro precio el mismo día lo reemplaza (`upsert`).

**Relaciones.** `instrument` → `Cascade`.

**Quién la escribe.** `src/modules/investments/service.ts` (`upsertPriceQuote`, `deletePriceQuote`).

### 8.4 `ExchangeRate`

**Para qué existe.** La TRM: cuántos COP vale 1 unidad de `currency` en una fecha. Con ella se convierten a COP las
cuentas e inversiones en USD para totales y patrimonio (`src/modules/fx`).

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `currency` | `Currency` | En la práctica `USD` (el formulario solo permite USD; COP vale 1 sin consultar la tabla) |
| `date` | `@db.Date` | |
| `rate` | `Decimal(18,4)` | COP por 1 USD |

**Restricciones.** Único `(userId, currency, date)`: una TRM por día (`upsert`).

**Uso.** `getRateAsOf` toma la última TRM `≤ fecha`; si no hay ninguna devuelve `null` y la UI avisa que falta
(`missingRate`).

**Relaciones.** `user` → `Cascade`.

**Quién la escribe.** `src/modules/fx/service.ts` (`upsertExchangeRate`, `deleteExchangeRate`).

---

## 9. Recurrentes

### 9.1 `RecurringRule`

**Para qué existe.** Plantilla de un ingreso o gasto que se repite (salario, arriendo, suscripciones). El cron diario
crea los movimientos cuando `nextDate ≤ hoy`.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `name` | `String` | Se copia como `note` de cada movimiento |
| `type` | `TransactionType` | El enum admite todos los tipos, pero el formulario solo permite `INCOME` y `EXPENSE` |
| `amount` | `Decimal(18,2)` | Positivo |
| `accountId` | `String` | Cuenta `BANK`, `WALLET`, `CASH` o `POCKET`, no archivada |
| `categoryId` | `String?` | Del mismo tipo que la regla |
| `frequency` | `RecurrenceFrequency` | Ver abajo |
| `nextDate` | `@db.Date` | Próxima fecha en que se crea el movimiento |
| `endDate` | `@db.Date?` | Última fecha posible (incluida) |
| `active` | `Boolean` (`true`) | `false` si se pausó, si terminó o si su cuenta se archivó |
| `createdAt` | `DateTime` | |

| `RecurrenceFrequency` | Siguiente fecha |
|---|---|
| `DAILY` | +1 día |
| `WEEKLY` | +7 días |
| `BIWEEKLY` | +14 días (quincenal) |
| `MONTHLY` | Mismo día del mes siguiente, ajustado al último día si no existe (31/01 → 28/02 → 31/03) |

**Relaciones.** `user` y `account` → `Cascade`; `category` → `SetNull`; `transactions` (los movimientos generados;
`Transaction.recurringRuleId` → `SetNull`, así que borrar la regla conserva lo ya creado).

**Quién la escribe.** `src/modules/recurring/service.ts`. `runDueRecurring` lo llaman el cron diario (todos los
usuarios) y la creación o edición de una regla (pone al día lo pendiente de inmediato). Reglas de la corrida (pura en
`src/modules/recurring/domain/schedule.ts`):

- **Idempotente**: no crea un movimiento si ya existe uno de la regla en esa fecha, y cada regla se "reclama" avanzando
  `nextDate` con un `updateMany` condicional (`id`, `active`, `nextDate` anterior) dentro de la misma transacción que
  crea los movimientos: si otra corrida simultánea ya la avanzó, esta no crea nada.
- Pone al día como máximo 60 ocurrencias por corrida (`MAX_CATCH_UP`).
- Si la cuenta está archivada, pausa la regla; si pasó `endDate`, la marca inactiva.
- Al reanudar una regla pausada, `nextDate` salta a la primera ocurrencia desde hoy (no se crea de golpe lo del tiempo
  en pausa).

---

## 10. Telegram

Ver D-24. Solo los chats vinculados con un código de un solo uso pueden registrar movimientos, y la IA nunca guarda
sin confirmación.

### 10.1 `TelegramLink`

**Para qué existe.** Un chat de Telegram vinculado a un usuario. Un usuario puede tener varios chats; un chat pertenece
a un solo usuario.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `chatId` | `String`, único | Id del chat en Telegram |
| `username` | `String?` | Usuario de Telegram (informativo) |
| `lastCdtReminderOn` | `@db.Date?` | Último día en que el cron envió el recordatorio de CDTs |
| `createdAt` | `DateTime` | |

**Restricciones.** `chatId` único: vincular de nuevo un chat ya vinculado lo pasa al nuevo usuario (`upsert`).

**Relaciones.** `user` → `Cascade`.

**Quién la escribe.** `src/modules/telegram/service.ts` (`consumeLinkCode`, `unlinkChat`, `unlinkByChatId`) y
`sendCdtReminders` (`src/modules/telegram/notifications.ts`), que **reclama el día** con un `updateMany` condicional
antes de enviar: si Vercel repite la llamada del cron, la segunda no encuentra nada que reclamar y no duplica el
mensaje. Si el envío falla, devuelve el valor anterior para que una corrida posterior lo reintente.

### 10.2 `TelegramLinkCode`

**Para qué existe.** Código temporal para vincular un chat (`/vincular CODIGO`). La app lo muestra en Configuración y
el bot lo consume.

| Campo | Tipo | Nota |
|---|---|---|
| `code` | `String`, llave primaria | 8 caracteres sin ambigüedades (sin 0/O, 1/I/L) |
| `userId` | `String` | |
| `expiresAt` | `DateTime` | 10 minutos |

**Relaciones.** `user` → `Cascade`.

**Quién la escribe.** `src/modules/telegram/service.ts`: `createLinkCode` borra los códigos anteriores del usuario y
los vencidos antes de crear uno; `consumeLinkCode` lo borra con un `deleteMany` dentro de una transacción (si llegan
dos mensajes a la vez, solo uno lo consume). `cleanupTelegramData` (cron) borra los vencidos.

### 10.3 `TelegramDraft`

**Para qué existe.** Movimiento interpretado por la IA, pendiente de que el usuario lo confirme con un botón en el chat.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `chatId` | `String` | Chat donde se mostró el borrador |
| `payload` | `Json` | `{ type, amount, date, accountId, categoryId, note }` |
| `createdAt` | `DateTime` | Vence a los 30 minutos |

`payload` se valida al confirmar con `draftPayloadSchema` (`src/modules/telegram/schemas.ts`): `type` es `INCOME` o
`EXPENSE`; si no cumple el esquema, el borrador se trata como vencido.

**Relaciones.** `user` → `Cascade`. Los ids dentro de `payload` no son llaves foráneas: al confirmar,
`createTransaction` vuelve a validar que la cuenta y la categoría sean del usuario.

**Quién la escribe.** `src/modules/telegram/service.ts`: al crear uno se borran los vencidos; `confirmDraft` lo
**borra primero** y solo si lo logró crea el movimiento (`source = TELEGRAM`), así un doble toque no duplica;
`cancelDraft`. `cleanupTelegramData` (cron) borra los vencidos.

---

## 11. Reglas de integridad que se cumplen en código

La BD garantiza llaves foráneas, unicidad y cascadas; estas reglas las garantizan los servicios (`service.ts`):

1. **Pertenencia por `userId`.** La BD no impide que un movimiento de un usuario apunte a la cuenta de otro. Todo
   servicio valida antes de escribir: `assertOwnedAccount(client, userId, accountId, allowedTypes?)` y
   `assertOwnedInstitution` (`src/modules/accounts/service.ts`), `assertOwnedPocket`/`assertOwnedCdt`/
   `assertOwnedFund` en cada módulo, y búsquedas con `{ id, userId }` para categorías, instrumentos, reglas y TRM.
   Las tablas sin `userId` (`Trade`, `PriceQuote`, `PocketRate`, `FundSnapshot`, detalles) se filtran por su relación
   (`account: { userId }`, `instrument: { userId }`, `pocket: { account: { userId } }`). Ediciones y borrados simples
   usan `updateMany`/`deleteMany` con `userId` en el filtro.
2. **Transferencias** (`createTransaction`/`updateTransaction`): origen y destino distintos y ambos del usuario;
   `counterpartAmount` obligatorio si las monedas difieren y `null` si son iguales; sin categoría.
   `counterpartAccountId` queda `null` en cualquier tipo que no sea `TRANSFER`.
3. **Categoría del tipo correcto.** En movimientos y reglas recurrentes, `Category.kind` debe ser igual al tipo
   (`INCOME`/`EXPENSE`).
4. **Signos.** No hay `CHECK` en la BD: los esquemas Zod exigen montos positivos (`positiveMoney`) en movimientos
   manuales, reglas y operaciones; solo `YIELD` (cajitas, extractos) y `ADJUSTMENT` se crean con signo.
5. **Monedas.** La cuenta de origen de la apertura de una cajita, un CDT o un fondo y la cuenta destino de la
   liquidación de un CDT deben estar activas y en COP; el instrumento de una operación debe tener la moneda de la
   cuenta `BROKERAGE`; el tipo y la moneda de una cuenta no se cambian al editarla.
6. **Operaciones atómicas** (`db.$transaction`): crear un movimiento (validación + inserción); crear cajitas, CDTs y
   fondos con su transferencia de apertura; editar, liquidar, revertir, renovar y eliminar CDTs; guardar y borrar
   extractos de fondos con su re-cuadre; crear, editar y borrar operaciones con su movimiento; cada corrida de una regla
   recurrente; consumir un código de vinculación; activar el 2FA con sus códigos de recuperación.
7. **Idempotencia.** Recurrentes (fecha existente + reclamo de `nextDate`), recordatorios de CDT (reclamo de
   `lastCdtReminderOn`), códigos de vinculación y borradores (borrado condicional antes de actuar).
8. **Referencias sin llave foránea.** `User.defaultAccountId` lo mantiene `repairDefaultAccount` al crear, archivar o
   borrar cuentas (debe ser una cuenta propia, activa, `BANK`/`WALLET`/`CASH`; si no, la más antigua o `null`).
   `CdtDetails.renewedToId` lo mantienen `deleteCdt` (limpia las referencias) y `revertCdtLiquidation`/`renewCdt`.
9. **Archivar en vez de borrar.** Cuentas y cajitas con movimientos no se borran; los fondos tampoco si tienen aportes
   o retiros; las categorías solo se archivan; instrumentos con operaciones no se borran. Esto protege el historial de
   las cascadas de la sección 4.2.
10. **Ediciones por sección.** Movimientos solo edita `INCOME`/`EXPENSE`/`TRANSFER` y no borra movimientos con `Trade`;
    los CDTs solo se editan o eliminan activos; las operaciones validan que ninguna venta quede sin unidades.
11. **Fechas.** Liquidación de CDT: no antes de la apertura ni futura. Extracto de fondo: no antes de la apertura ni
    futuro. Operaciones y precios: no futuros. Regla recurrente: `endDate ≥ nextDate`.
12. **Nombres únicos sin importar mayúsculas** en entidades y categorías (la BD solo los hace únicos exactos).
13. **Mínimos.** Una cajita conserva al menos una tasa.

---

## 12. Migraciones

| Migración | Fecha | Qué cambia |
|---|---|---|
| `20261213043549_init` | 2026-12-13 | Crea los 12 enums, las 21 tablas, sus índices y llaves foráneas |
| `20261213044520_user_totp_last_step` | 2026-12-13 | Agrega `User.totpLastStep` (`INTEGER`, anti-replay del TOTP) |
| `20261215163834_telegram_cdt_reminder_day` | 2026-12-15 | Agrega `TelegramLink.lastCdtReminderOn` (`DATE`, sin recordatorios repetidos) |

**Crear una migración nueva** (en local, con `npm run db:dev` corriendo y `SHADOW_DATABASE_URL` en `.env`; ver
[DEPLOYMENT.md](DEPLOYMENT.md), secciones 2.3 y 3):

1. Cambia `prisma/schema.prisma`. Todo lo del usuario debe colgar de `User` (directo o vía su cuenta) con
   `onDelete: Cascade`.
2. `npm run db:migrate -- --name <cambio>` (= `prisma migrate dev`): genera `prisma/migrations/<fecha>_<cambio>/` y
   la aplica a la base local.
3. `npx prisma generate` para actualizar el cliente en `src/generated/prisma` (no se versiona).
4. Revisa el SQL generado y versiona la carpeta junto con el cambio del esquema. No edites migraciones ya aplicadas.
5. Actualiza este documento.

En otras máquinas se aplican con `npm run db:deploy` (`prisma migrate deploy`); en Vercel, el script `vercel-build`
las aplica en cada despliegue, y la CI las aplica sobre un Postgres vacío antes de las pruebas de integración y E2E.

---

## 13. Datos iniciales de un usuario nuevo

`seedUserDefaults(tx, userId)` (`src/modules/onboarding/defaults.ts`) corre en la misma transacción que crea el
usuario (`scripts/create-user.ts`; también `scripts/e2e-user.ts`). Usa `createMany` con `skipDuplicates`. Todo se puede
editar después desde Configuración.

**10 entidades** (con su color de marca): Bancolombia, Nu, Nequi, Daviplata, Davivienda, Banco de Bogotá, BBVA,
Lulo Bank, Tyba, Trii.

**24 categorías** con ícono, color y palabras clave para el bot:

- **Gasto (16):** Mercado, Restaurantes, Transporte, Vivienda, Servicios, Salud, Educación, Entretenimiento, Compras,
  Cuidado personal, Viajes, Mascotas, Deudas y tarjetas, Impuestos, Regalos, Otros gastos.
- **Ingreso (8):** Salario, Honorarios, Primas y bonos, Ventas, Arriendos, Reembolsos, Regalos recibidos, Otros
  ingresos.

"Otros gastos" y "Otros ingresos" no tienen palabras clave. **No se crean cuentas**: `defaultAccountId` queda en
`null` hasta que el usuario crea su primera cuenta `BANK`/`WALLET`/`CASH`, que queda como predeterminada. El usuario
de E2E además recibe la cuenta "Ahorros E2E" como predeterminada; el de las pruebas de integración no usa estos datos
(crea solo una entidad de prueba, `src/test/integration/fixtures.ts`).

---

## 14. Borrado de un usuario

La app no tiene una opción para borrar usuarios, pero el modelo está hecho para que `db.user.delete(...)` deje la base
limpia: todo lo del usuario cae en cascada.

```
User
├── Session, RecoveryCode, TelegramLink, TelegramLinkCode, TelegramDraft, ExchangeRate
├── Institution
├── Category
├── RecurringRule
├── Transaction ──────────────── (y sus Trade, por Trade.transactionId)
├── Instrument
│   ├── Trade
│   └── PriceQuote
└── Account
    ├── Transaction (como origen y como destino)
    ├── PocketDetails ── PocketRate
    ├── CdtDetails
    ├── FundDetails ──── FundSnapshot
    ├── Trade
    └── RecurringRule
```

Las pruebas se apoyan en esto: las de integración crean un usuario temporal y en `afterAll` hacen
`db.user.delete({ where: { id } })` (`src/test/integration/fixtures.ts`); las E2E lo borran con
`scripts/e2e-user.ts delete <usuario>`.

La excepción es **`LoginAttempt`**: no tiene relación con `User` (guarda el `username` como texto), así que no se
borra en cascada. `scripts/e2e-user.ts` borra aparte los intentos del usuario temporal; en uso normal, el cron los
elimina a los 90 días.
