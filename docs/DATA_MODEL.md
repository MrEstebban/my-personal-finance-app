# Modelo de datos de Mis Finanzas

> Cada tabla de la base de datos, para qué existe, quién la escribe y qué reglas la protegen. Los diagramas ER están en
> [ARCHITECTURE.md, sección 7](ARCHITECTURE.md#7-modelo-de-datos); las decisiones de fondo (D-5 a D-11, D-20 a D-24,
> D-27 a D-34), en el [plan de desarrollo](DEVELOPMENT_PLAN.md#6-decisiones-de-arquitectura-adr-resumidas).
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
11. [Tarjetas](#11-tarjetas)
12. [Préstamos](#12-préstamos)
13. [Reglas de integridad que se cumplen en código](#13-reglas-de-integridad-que-se-cumplen-en-código)
14. [Migraciones](#14-migraciones)
15. [Datos iniciales de un usuario nuevo](#15-datos-iniciales-de-un-usuario-nuevo)
16. [Borrado de un usuario](#16-borrado-de-un-usuario)

---

## 1. Idea central: un libro contable unificado

### 1.1 Account + Transaction

Dos tablas sostienen todo el modelo (D-5):

- **Todo lo que guarda dinero es una `Account`**: cuentas de ahorros, billeteras, efectivo, cajitas, CDTs, fondos y el
  efectivo de una cuenta de inversión. También la **deuda de una tarjeta de crédito** (`CREDIT_CARD`, saldo negativo;
  D-27) y **cada préstamo entre personas** (`LOAN_RECEIVABLE`, me deben: saldo positivo; `LOAN_PAYABLE`, debo: saldo
  negativo; D-31). El `type` dice qué es, y los productos con datos propios tienen una tabla de detalle 1:1 cuya llave
  primaria es el mismo `accountId` (`PocketDetails`, `CdtDetails`, `FundDetails` y `LoanDetails`, sección 12); la
  tarjeta tiene su ficha `Card` (sección 11).
- **Todo movimiento de dinero es una `Transaction`**: ingresos, gastos, transferencias, rendimientos, retenciones,
  comisiones, ajustes, el efectivo de compras y ventas de acciones, las compras y pagos de tarjetas y los desembolsos,
  abonos e intereses de los préstamos.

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
llenan (ver [sección 13](#13-reglas-de-integridad-que-se-cumplen-en-código)). La liquidación de CDTs, la estimación de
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
| `YIELD` | Rendimiento (cajita, CDT, fondo, dividendo; intereses de un préstamo que me deben, D-32) | ± `amount` (con signo) | — |
| `TAX` | Retención o impuesto (p. ej. retención de un CDT) | − `amount` | — |
| `FEE` | Comisión; intereses y cuota de manejo de una tarjeta (D-30); intereses de un préstamo que debo (D-32) | − `amount` | — |
| `ADJUSTMENT` | Ajuste para cuadrar con el saldo real | ± `amount` (con signo) | — |
| `INVESTMENT_BUY` | Efectivo que sale por una compra (ver `Trade`) | − `amount` | — |
| `INVESTMENT_SELL` | Efectivo que entra por una venta (ver `Trade`) | + `amount` | — |

`counterpartAmount` solo se llena cuando el destino tiene otra moneda (COP → USD): es lo que llega en la moneda del
destino. Rendimientos, impuestos y comisiones son tipos propios para no inflar los ingresos y gastos del mes (D-9): los
reportes de flujo de caja solo cuentan `INCOME` y `EXPENSE` (`CASHFLOW_TYPES`), y la rentabilidad de cajitas, CDTs,
fondos y préstamos que me deben con interés en Tableros es `YIELD − TAX − FEE` (`getProductYields` en
`src/modules/dashboard/queries.ts`).

Hoy crean movimientos `FEE`: "Cargo del banco" de una tarjeta de crédito (intereses, cuota de manejo y otros cargos;
`recordCardCharge`, sección 11), los intereses de una compra diferida a cuotas (sección 11.7) y los intereses de un
préstamo que debo (sección 12). Son gasto financiero aparte de "Gastos del mes" (D-9, D-30, D-32), que Tableros
muestra en sus secciones de tarjetas y de préstamos. Las comisiones de compra y venta de acciones van dentro del monto
del `INVESTMENT_BUY`/`INVESTMENT_SELL` (ver [sección 8](#8-inversiones-y-trm)). Un `FEE` sobre una cajita, un CDT o un
fondo (hoy ningún flujo lo crea) se descontaría de su rentabilidad en Tableros.

**Tarjetas de crédito.** La cuenta `CREDIT_CARD` sigue la misma regla, así que su saldo es **negativo cuando hay
deuda**: una compra (`EXPENSE`), un cargo (`FEE`) o un avance (`TRANSFER` desde ella) lo bajan; un pago (`TRANSFER`
hacia ella) o una devolución (`INCOME`) lo suben. Deuda = −saldo, nunca negativa (`debtFromBalance` en
`src/modules/cards/domain/statement.ts`); un saldo positivo es saldo a favor. En el patrimonio estas cuentas son
**pasivos** (`LIABILITY_TYPES` en `src/modules/dashboard/domain/net-worth.ts`): restan del total y no entran en la
distribución por entidad. Pagar la tarjeta es una transferencia, no un gasto: la compra cuenta una sola vez, el día en
que se hizo.

**Préstamos entre personas.** La cuenta del préstamo sigue la misma regla. En uno que **me deben**
(`LOAN_RECEIVABLE`) lo que se debe es el saldo (positivo): prestar es una `TRANSFER` hacia él, los intereses un
`YIELD` y un abono una `TRANSFER` desde él. En uno que **debo** (`LOAN_PAYABLE`) lo que se debe es −saldo: recibir el
dinero es una `TRANSFER` desde él (el saldo queda negativo), los intereses un `FEE` y un abono una `TRANSFER` hacia él
(`owedFromBalance` en `src/modules/loans/domain/ledger-events.ts`). En el patrimonio lo que debo es un **pasivo**
(`LOAN_PAYABLE` está en `LIABILITY_TYPES`, junto a `CREDIT_CARD`) y lo que me deben un activo, con su propio grupo
"Préstamos que me deben" en la distribución por entidad (`buildNetWorth`). Prestar o abonar no es gasto ni ingreso: el
patrimonio no cambia (sección 12.1).

### 1.4 Origen del movimiento (`source`)

| `TransactionSource` | Significado | Quién lo usa |
|---|---|---|
| `WEB` (por defecto) | Lo registró el usuario | Movimientos, registro rápido, cuadrar saldo, rendimientos de cajita, inversiones; pagos, cargos del banco y cuadrar deuda de tarjetas; préstamos (prestar, abonos, "Dar por perdido" / "Me la perdonaron") |
| `TELEGRAM` | Lo registró el bot | Mensajes al bot, borradores de la IA confirmados y pagos de tarjeta y movimientos de préstamos confirmados en el chat |
| `SYSTEM` | Lo creó la app sola | Aperturas de cajitas, CDTs y fondos; liquidación de CDTs; extractos de fondos; recurrentes; intereses de compras a cuotas y de préstamos |

`source` no es decorativo: la reversión de un CDT borra solo los movimientos `SYSTEM` de la fecha de liquidación, y
"Deshacer" en el bot solo puede borrar movimientos `TELEGRAM`. En Movimientos se puede filtrar por origen.
`CardStatement.source` reutiliza el mismo enum con otro sentido (solo `SYSTEM` o `WEB`, sección 11.4).

### 1.5 Dinero, tasas, fechas e identificadores

| Concepto | En la BD | Detalle |
|---|---|---|
| Dinero | `Decimal(18,2)` en la moneda de la cuenta | Nunca `float`. Sumas grandes en SQL; en TypeScript `number` + `round2` (D-7) |
| Cantidades y precios de acciones | `Decimal(20,8)` y `Decimal(20,6)` | Fracciones de acción y precios con más decimales |
| Tasas E.A. | `Decimal(9,4)` en **porcentaje** | `9.25` = 9,25 % efectivo anual (D-11). Fórmulas en `src/lib/finance.ts` |
| Tasa mensual de un préstamo | `Decimal(9,4)` en **porcentaje** | `LoanDetails.monthlyRate`: `2` = 2 % **mensual** (D-32), no E.A.; Tableros la lleva a E.A. con `eaFromMonthlyPct` |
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

29 tablas y 18 enums.

| Grupo | Tabla | Para qué |
|---|---|---|
| Autenticación | `User` | El usuario: credenciales, 2FA, cuenta predeterminada, recordatorios de tarjetas y de préstamos |
| | `Session` | Sesiones abiertas (solo el hash del token) |
| | `RecoveryCode` | Códigos de recuperación del 2FA (hash) |
| | `LoginAttempt` | Intentos de login: límite de intentos y auditoría |
| Núcleo contable | `Institution` | Bancos, billeteras y plataformas |
| | `Account` | Todo lo que guarda dinero (y la deuda de las tarjetas de crédito y los préstamos entre personas) |
| | `Category` | Categorías de ingreso y gasto |
| | `Transaction` | El libro: cada movimiento de dinero |
| Cajitas | `PocketDetails`, `PocketRate` | Meta de la cajita e historial de tasas |
| CDTs | `CdtDetails` | Condiciones, estado y renovación del CDT |
| Fondos | `FundDetails`, `FundSnapshot` | Datos del fondo y sus extractos |
| Inversiones y TRM | `Instrument`, `Trade`, `PriceQuote`, `ExchangeRate` | Activos, operaciones, precios y TRM |
| Recurrentes | `RecurringRule` | Plantillas de ingresos y gastos que se repiten |
| Telegram | `TelegramLink`, `TelegramLinkCode`, `TelegramDraft` | Chats vinculados, códigos de vinculación, borradores de la IA, de pagos de tarjeta y de préstamos |
| Tarjetas | `Card`, `CardCycle`, `CardStatement`, `CardPayment`, `CardInstallmentPlan`, `CardInstallmentCharge` | Ficha de la tarjeta, historial de fechas de corte, extractos, enlace de cada pago con su extracto y compras diferidas a cuotas con sus intereses causados |
| Préstamos | `LoanDetails`, `LoanInterestCharge` | Ficha del préstamo (persona y condiciones) y marca de cada periodo de intereses ya causado |

Relaciones de las tablas de tarjetas (el resto del ER está en
[ARCHITECTURE.md, sección 7](ARCHITECTURE.md#7-modelo-de-datos)):

```mermaid
erDiagram
    User ||--o{ Card : "tiene"
    Institution |o--o{ Card : "emite (SetNull)"
    Account ||--o{ Card : "crédito: su cuenta CREDIT_CARD / débito: la cuenta que debita"
    Card ||--o{ CardCycle : "historial del ciclo"
    Card ||--o{ CardStatement : "extractos"
    Card |o--o{ Transaction : "cardId (SetNull)"
    Transaction ||--o| CardPayment : "el pago (TRANSFER)"
    CardStatement |o--o{ CardPayment : "pagos enlazados (SetNull)"
    Card ||--o{ CardInstallmentPlan : "compras a cuotas"
    Transaction ||--o| CardInstallmentPlan : "la compra (EXPENSE)"
    CardInstallmentPlan ||--o{ CardInstallmentCharge : "intereses causados"
    Transaction |o--o| CardInstallmentCharge : "el FEE de intereses (SetNull)"
```

Relaciones de las tablas de préstamos:

```mermaid
erDiagram
    Account ||--o| LoanDetails : "type = LOAN_RECEIVABLE o LOAN_PAYABLE (Cascade)"
    Account ||--o{ Transaction : "desembolsos, abonos e intereses"
    LoanDetails ||--o{ LoanInterestCharge : "periodos de intereses causados (Cascade)"
    Transaction |o--o| LoanInterestCharge : "el YIELD o FEE del periodo (SetNull)"
    Transaction |o--o| LoanDetails : "writeOffTransactionId: dar por perdido (SetNull)"
```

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
| `defaultAccountId` | `String?` | Cuenta del registro rápido y del bot. **Sin llave foránea** (ver sección 13) |
| `cardReminderDays` | `Int?` (`3`) | Días antes de la fecha límite de una tarjeta para el recordatorio por Telegram: 1, 2, 3, 5 o 7. `null` = sin recordatorios de tarjetas |
| `loanReminderDays` | `Int?` (`3`) | Días antes de una cuota o de la fecha esperada de un préstamo para el recordatorio de cobro o de pago por Telegram: 1, 2, 3, 5 o 7 (`LOAN_REMINDER_DAY_OPTIONS`). `null` = sin recordatorios de préstamos |
| `createdAt`, `updatedAt` | `DateTime` | |

`totpSecretEnc` se llena al empezar a configurar el 2FA (con `totpEnabled` aún en `false`); el 2FA solo queda activo
cuando el usuario confirma un código. Vuelve a `null` al desactivarlo.

**Restricciones.** `username` único.

**Relaciones.** Es la raíz: `Session`, `RecoveryCode`, `Institution`, `Account`, `Category`, `Transaction`,
`RecurringRule`, `Instrument`, `ExchangeRate`, `TelegramLink`, `TelegramLinkCode`, `TelegramDraft` y `Card` cuelgan de
él con `onDelete: Cascade` (sección 16). Los préstamos no cuelgan directo de `User`: van por su cuenta
(`Account` → `LoanDetails` → `LoanInterestCharge`).

**Quién la escribe.**

- `scripts/create-user.ts`: crea el usuario con sus datos iniciales (sección 15), `--reset-password` (y cierra todas
  sus sesiones) y `--disable-2fa` (si perdiste el celular).
- `src/modules/auth/actions.ts`: cambio de contraseña, configurar/confirmar/desactivar 2FA, `totpLastStep` en cada
  código aceptado.
- `src/modules/accounts/service.ts`: `defaultAccountId` (`setDefaultAccount`, `repairDefaultAccount`).
- `src/modules/cards/service.ts`: `cardReminderDays` (`setCardReminderDays`, desde Configuración → Preferencias → "Recordatorios de tarjetas"; la opción "no enviar" llega como `0` y se guarda
  `null`).
- `src/modules/loans/service.ts`: `loanReminderDays` (`setLoanReminderDays`, desde Configuración → Preferencias →
  "Recordatorios de préstamos"; "No enviar recordatorios" llega como `0` y se guarda `null`).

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
borra con el usuario (sección 16).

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

**Relaciones.** `user` → `Cascade`. Al borrar una entidad, sus cuentas y tarjetas quedan sin entidad
(`Account.institutionId` y `Card.institutionId` → `SetNull`).

**Quién la escribe.** `src/modules/institutions/service.ts` (Configuración) y `seedUserDefaults` (sección 15).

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
| `CREDIT_CARD` | Deuda de una tarjeta de crédito: saldo **negativo** cuando se debe (sección 1.3) | Tarjetas | — (su ficha es `Card`, con `Card.accountId` = esta cuenta) |
| `LOAN_RECEIVABLE` | Préstamo que me deben ("Préstamo que me deben"): saldo **positivo** = lo que me deben; activo del patrimonio | Préstamos | `LoanDetails` |
| `LOAN_PAYABLE` | Préstamo que debo ("Préstamo que debo"): saldo **negativo** = lo que debo; pasivo del patrimonio (`LIABILITY_TYPES`) | Préstamos | `LoanDetails` |

Las etiquetas (`ACCOUNT_TYPE_LABELS`), las rutas por tipo (`ACCOUNT_TYPE_ROUTES`: los dos tipos de préstamo van a
`/prestamos`) y `LOAN_ACCOUNT_TYPES` están en `src/modules/transactions/domain/ledger.ts`. Los préstamos **no** están
en `BASIC_ACCOUNT_TYPES` (nunca son la cuenta predeterminada) y `listAccountOptions` (`src/modules/accounts/queries.ts`)
no los ofrece en los selectores salvo con `{ includeLoans: true }`, que usan Movimientos y Registrar para prestar o
abonar con una transferencia.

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
- `cards`: en una cuenta `CREDIT_CARD`, su ficha (una; cada tarjeta de crédito crea su propia cuenta, aunque la BD no
  lo obliga con un único); en una `BANK`/`WALLET`, las tarjetas de débito que debitan de ella. `Card.accountId` →
  `Cascade`.
- `loan`: en una cuenta `LOAN_RECEIVABLE`/`LOAN_PAYABLE`, su ficha `LoanDetails` (1:1, `Cascade`; sección 12).
- Al borrar una cuenta se borran en cascada: sus movimientos (**tanto los que salen como los que llegan a ella**),
  `PocketDetails`/`CdtDetails`/`FundDetails`/`LoanDetails` (y los `LoanInterestCharge` del préstamo), sus `Trade`, sus
  `RecurringRule` y sus `Card` (con sus ciclos y extractos).
- Por eso el código casi nunca borra cuentas con historia: cuentas y cajitas solo se borran sin movimientos; un fondo
  solo si no tiene más que los rendimientos de sus extractos; un CDT solo si está activo (y se lleva su transferencia de
  apertura); una tarjeta de crédito solo sin movimientos; un préstamo solo con su desembolso inicial y nada más (se
  lleva esa transferencia y sus intereses). Lo demás se **archiva**.

**Quién la escribe.**

| Tipo | Servicio | Particularidades |
|---|---|---|
| `BANK`, `WALLET`, `CASH` | `src/modules/accounts/service.ts` | COP o USD. Crear, editar, archivar, borrar y cuadrar saldo |
| `POCKET` | `src/modules/pockets/service.ts` | Saldo inicial o transferencia de apertura desde una cuenta en COP |
| `CDT` | `src/modules/cdts/service.ts` | `openingBalance = principal` o transferencia de apertura (`openingBalance = 0`) |
| `FUND` | `src/modules/funds/service.ts` | Siempre COP. Saldo inicial o transferencia de apertura |
| `BROKERAGE` | `src/modules/investments/service.ts` | COP o USD; `openingBalance = 0` y `openingDate = hoy` |
| `CREDIT_CARD` | `src/modules/cards/service.ts` | Siempre COP; `openingBalance = −deuda inicial` y `openingDate` = "registrada desde". Nombre y entidad siguen a los de la tarjeta; archivar o borrar la tarjeta archiva o borra la cuenta |
| `LOAN_RECEIVABLE`, `LOAN_PAYABLE` | `src/modules/loans/service.ts` | Siempre COP y sin entidad; `openingDate` = fecha del préstamo. Con cuenta de origen o destino, `openingBalance = 0` y una `TRANSFER`; si "ya existía", `openingBalance` = monto (me deben) o −monto (debo). Nombre por defecto "Préstamo a …" / "Deuda con …". Archivar solo sin saldo |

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

**Quién la escribe.** `src/modules/categories/service.ts` (Configuración) y `seedUserDefaults` (sección 15). Además
`writeOffLoan` (`src/modules/loans/service.ts`) crea, la primera vez que se usa, "Préstamos incobrables" (gasto) o
"Deudas perdonadas" (ingreso) con un `upsert` sobre `(userId, kind, name)` (sección 12.1).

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
| `cardId` | `String?` | Tarjeta con la que se hizo (sección 11.1): débito → `accountId` es la cuenta del banco; crédito → la cuenta `CREDIT_CARD`. En un pago o un avance, la tarjeta de crédito pagada o de origen |
| `createdAt`, `updatedAt` | `DateTime` | |

**Índices.** `(userId, date)` para el historial y los reportes; `(accountId, date)` y `(counterpartAccountId, date)`
para los saldos y el detalle de una cuenta; `categoryId` para los reportes por categoría; `(cardId, date)` para el
filtro "Tarjeta" de Movimientos, los movimientos de una tarjeta de débito y el reporte de tarjetas en Tableros.

**Relaciones y borrado.**

- `account` y `counterpartAccount` → `Cascade` (borrar cualquiera de las dos cuentas borra la transferencia).
- `category` → `SetNull`; `recurringRule` → `SetNull` (borrar una regla conserva los movimientos que ya creó); `card` →
  `SetNull` (borrar la ficha de una tarjeta de débito deja sus gastos en la cuenta, sin tarjeta).
- Inversas 1:1: `trade` (`Trade.transactionId`, `Cascade`: borrar el movimiento borra la operación), `fundSnapshot`
  (`FundSnapshot.yieldTransactionId`, `SetNull`: borrar el rendimiento deja el extracto sin enlace) y `cardPayment`
  (`CardPayment.transactionId`, `Cascade`: borrar la transferencia de un pago borra el pago), `installmentPlan`
  (`CardInstallmentPlan.transactionId`, `Cascade`: borrar la compra borra su diferido; el servicio borra antes sus
  intereses) e `installmentCharge` (`CardInstallmentCharge.transactionId`, `SetNull`: borrar el interés deja la marca),
  `loanInterestCharge` (`LoanInterestCharge.transactionId`, `SetNull`: borrar el interés de un préstamo deja la marca y
  no se vuelve a causar) y `loanWriteOff` (`LoanDetails.writeOffTransactionId`, `SetNull`: borrar el movimiento de "Dar
  por perdido" / "Me la perdonaron" reabre el préstamo, sección 12.2).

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
| `src/modules/recurring/service.ts` (`runDueRecurring`) | `INCOME`, `EXPENSE` (con `cardId` si la cuenta es de una tarjeta de crédito) | `SYSTEM` |
| `src/modules/cards/service.ts` (`recordCardCharge`; `adjustCardDebt` vía `adjustBalance`) | `FEE` (cargos del banco), `INCOME` (devolución) · `ADJUSTMENT` (cuadrar deuda) | `WEB` |
| `src/modules/cards/statements.ts` (`payCard`) | `TRANSFER` de pago con su `CardPayment` | `WEB` · `TELEGRAM` (borrador confirmado) |
| `src/modules/cards/installment-ledger.ts` (`syncInstallmentCharges`, al cerrar extractos y al diferir) | `FEE` de intereses de una cuota de compra diferida | `SYSTEM` |
| `src/modules/loans/service.ts` (`createLoan`, `lendMore`, `recordLoanPayment`, `writeOffLoan`) | `TRANSFER` de desembolso y de abono · `EXPENSE` ("Préstamos incobrables") o `INCOME` ("Deudas perdonadas") del cierre | `WEB` · `TELEGRAM` (borrador confirmado; no el cierre) |
| `src/modules/loans/ledger.ts` (`syncLoanInterest`, al crear o cambiar un préstamo y en el cron) | `YIELD` (me deben) o `FEE` (debo) de intereses de un periodo | `SYSTEM` |

`createTransaction` y `updateTransaction` también mantienen `cardId` y `CardPayment` (`resolveCard` y
`syncCardPayment`, sección 13): una transferencia hacia una tarjeta de crédito registrada desde Movimientos queda como
*Abono*. `updateTransaction` además mantiene la compra diferida (`syncInstallmentPurchase`, sección 11.6) y
`deleteTransaction` borra los intereses de una compra diferida antes de borrarla. Los tres llaman
`syncLoansAfterMovement` (`src/modules/loans/ledger.ts`) en la misma transacción de BD: si el movimiento toca la cuenta
de un préstamo, sus intereses se recalculan desde la fecha del movimiento (sección 12.3). `createTransaction` y
`updateTransaction` rechazan un ingreso o un gasto sobre la cuenta de un préstamo ("Un préstamo no lleva ingresos ni
gastos: usa una transferencia para prestar o abonar, o hazlo desde Préstamos").

Desde Movimientos solo se **editan** `INCOME`, `EXPENSE` y `TRANSFER`; el resto se edita desde su sección. Se puede
**borrar** cualquier movimiento excepto los que tienen `Trade` (se borran desde Inversiones, que valida las ventas).
El cierre de un préstamo es un `INCOME`/`EXPENSE` sobre su cuenta, así que la misma validación impide editarlo desde
Movimientos (sí se puede borrar, o deshacer desde Préstamos).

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
| `renewedToId` | `String?` | CDT que nació de renovar este. **Sin llave foránea** (ver sección 13) |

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
| `accountId` | `String` | Cuenta `BANK`, `WALLET`, `CASH`, `POCKET` o `CREDIT_CARD` (esta solo para gastos: suscripciones), no archivada |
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
- Si la cuenta es la de una tarjeta de crédito, cada movimiento creado lleva el `cardId` de esa tarjeta.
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

**Para qué existe.** Movimiento interpretado por la IA, pago de tarjeta o movimiento de préstamo pedido en el chat,
pendiente de que el usuario lo confirme con un botón en el chat.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `chatId` | `String` | Chat donde se mostró el borrador |
| `payload` | `Json` | Movimiento: `{ type, amount, date, accountId, categoryId, cardId, note }`. Pago de tarjeta: `{ action: "CARD_PAYMENT", cardId, kind, amount, fromAccountId, date }`. Préstamo: `{ action: "LOAN", op: "PAYMENT" \| "MORE", loanId, amount, accountId, date }` (abono o prestar / recibir más) o `{ action: "LOAN", op: "NEW", direction, counterparty, amount, accountId, date, monthlyRatePct }` (préstamo nuevo) |
| `createdAt` | `DateTime` | Vence a los 30 minutos |

`payload` se valida al confirmar, en este orden: como pago con `cardPaymentDraftSchema`, como préstamo con
`loanDraftSchema` y, si no, como movimiento con `draftPayloadSchema` (`src/modules/telegram/schemas.ts`). En un
movimiento `type` es `INCOME` o `EXPENSE` y `cardId` puede faltar (borradores anteriores a la Fase 18: queda `null`); en
un pago `amount` es `null` salvo en un abono (`payCard` calcula el monto al confirmar); un préstamo nuevo desde el chat
siempre se paga "cuando se pueda" con interés sobre el saldo, a la tasa escrita (`monthlyRatePct`, 0 = sin interés).
Si no cumple ninguno de los tres esquemas, el borrador se trata como vencido.

**Relaciones.** `user` → `Cascade`. Los ids dentro de `payload` no son llaves foráneas: al confirmar,
`createTransaction`, `payCard` o el servicio de préstamos (`createLoan`, `lendMore`, `recordLoanPayment`) vuelven a
validar que la cuenta, la categoría, la tarjeta y el préstamo sean del usuario.

**Quién la escribe.** `src/modules/telegram/service.ts`: al crear uno se borran los vencidos; `confirmDraft` lo
**borra primero** y solo si lo logró crea el movimiento, el pago o el movimiento del préstamo (`source = TELEGRAM`),
así un doble toque no duplica; `cancelDraft`. `cleanupTelegramData` (cron) borra los vencidos.

---

## 11. Tarjetas

Ver D-27 a D-30 y el [ADR 0016](adr/0016-tarjetas-en-el-libro-contable.md). Las tarjetas no tienen un libro aparte:
la deuda y los movimientos viven en `Account` + `Transaction` (sección 1) y estas tablas solo agregan la ficha, el
ciclo de facturación, los extractos y el enlace de cada pago con su extracto. Fórmulas puras en
`src/modules/cards/domain/` (`cycle.ts`, `statement.ts`, `reminders.ts`, `installments.ts`); casos de uso en
`src/modules/cards/` (`service.ts`: tarjetas, ciclo y cargos; `statements.ts`: extractos y pagos; `installments.ts` e
`installment-ledger.ts`: compras diferidas a cuotas, paso 18.13).

### 11.1 Cómo se registra cada operación (D-27)

| Operación | Tarjeta de crédito | Tarjeta de débito |
|---|---|---|
| La tarjeta | Cuenta `CREDIT_CARD` (deuda = saldo negativo; la deuda que ya tenía entra como `openingBalance` negativo) + ficha `Card` con `accountId` = esa cuenta | Solo la ficha `Card`, con `accountId` = la cuenta `BANK`/`WALLET` que debita |
| Compra | `EXPENSE` sobre la cuenta de la tarjeta **en la fecha de la compra**, con `cardId` (en dólares: el valor en pesos que cobra el banco) | `EXPENSE` sobre la cuenta del banco, con `cardId` |
| Pago (mínimo, total o abono) | `TRANSFER` desde la cuenta de origen hacia la cuenta de la tarjeta, con `cardId` + `CardPayment` enlazado al extracto que paga | — |
| Intereses, cuota de manejo, otros cargos | `FEE` sobre la cuenta de la tarjeta, sin categoría, con `cardId` (D-30) | — |
| Devolución o reverso | `INCOME` sobre la cuenta de la tarjeta, en "Reembolsos", con `cardId` | — |
| Avance | `TRANSFER` desde la cuenta de la tarjeta (la deuda sube), con el `cardId` de origen | — |
| Compra diferida a cuotas | La compra sigue siendo un `EXPENSE` completo en su fecha + `CardInstallmentPlan`; cada corte factura solo la cuota y sus intereses entran como `FEE` del sistema el día del corte (`CardInstallmentCharge`) | — |
| Cuadrar con el banco | `ADJUSTMENT` por la diferencia ("Cuadrar deuda": `adjustCardDebt` → `adjustBalance`) | — |

Pagar la tarjeta no es un gasto (no hay doble conteo) y los `FEE` no cuentan en "Gastos del mes" (sección 1.3). La
cuenta de una tarjeta de crédito siempre es en COP. Nunca se guardan el número completo, la fecha de vencimiento del
plástico ni el CVV: solo, opcionalmente, los últimos 4 dígitos.

### 11.2 `Card`

**Para qué existe.** La ficha de una tarjeta: cómo se llama, de qué franquicia y entidad es, su cupo y qué cuenta
mueve.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | `String` | |
| `kind` | `CardKind` | `CREDIT` (crédito: tiene su propia cuenta `CREDIT_CARD`) o `DEBIT` (débito: medio de pago de una cuenta) |
| `name` | `String` | Hasta 60 caracteres; único entre las tarjetas activas del usuario (en código, sección 13) |
| `network` | `CardNetwork` (`OTHER`) | `VISA`, `MASTERCARD`, `AMEX` (American Express) u `OTHER` (otra) |
| `last4` | `VarChar(4)?` | Últimos 4 dígitos (opcional): para reconocerla y para `@4321` en Telegram |
| `institutionId` | `String?` | Entidad. En crédito, la cuenta de la tarjeta lleva la misma |
| `accountId` | `String` | Crédito: su cuenta `CREDIT_CARD` (una por tarjeta). Débito: la cuenta `BANK`/`WALLET` que debita |
| `creditLimit` | `Decimal(18,2)?` | Cupo total (solo crédito). Disponible = cupo − deuda (+ saldo a favor) |
| `archived` | `Boolean` (`false`) | Oculta la tarjeta de los selectores sin perder su historia |
| `createdAt`, `updatedAt` | `DateTime` | |

**Índices.** `(userId, kind)` para listar las tarjetas de crédito o de débito; `accountId` para encontrar la tarjeta
de una cuenta (compras sobre la cuenta de la tarjeta, transferencias hacia ella). No hay únicos en la BD.

**Relaciones y borrado.**

- `user` → `Cascade`; `institution` → `SetNull`; `account` → `Cascade` (borrar la cuenta de una tarjeta de crédito, o
  la cuenta que debita una de débito, borra la ficha).
- `cycles` y `statements` → `Cascade` con la ficha. `transactions` (`Transaction.cardId` → `SetNull`): borrar la ficha
  deja los movimientos sin tarjeta.

**Quién la escribe.** `src/modules/cards/service.ts`, cada caso dentro de `db.$transaction`:

- **Crear** (`createCard`): crédito → cuenta `CREDIT_CARD` (COP, `openingBalance = −deuda inicial`,
  `openingDate` = "registrada desde"), la ficha y la primera regla del ciclo (`effectiveFrom` = la misma fecha);
  débito → solo la ficha.
- **Editar** (`updateCard`): crédito → también renombra su cuenta y le cambia la entidad; débito → puede cambiar de
  cuenta. El tipo no se cambia.
- **Archivar** (`setCardArchived`): la de crédito archiva también su cuenta; reactivar vuelve a revisar el nombre.
- **Borrar** (`deleteCard`, solo sin movimientos): la de crédito borra su cuenta (la ficha, el ciclo y los extractos
  caen en cascada); la de débito borra solo la ficha y deja intacta la cuenta.

### 11.3 `CardCycle`

**Para qué existe.** El ciclo de facturación de una tarjeta de crédito, con historial (D-28, como `PocketRate`): los
bancos cambian la fecha de corte y un cambio no debe reescribir los extractos ya cerrados. La regla vigente en un día
es la de mayor `effectiveFrom ≤ ese día`.

| Campo | Tipo | Nota |
|---|---|---|
| `cardId` | `String` | |
| `effectiveFrom` | `@db.Date` | Desde cuándo aplica ("aplica desde") |
| `closingDay` | `Int` | Día de corte 1–31; en meses más cortos, el último día (31 → 30/04, 28/02) |
| `dueDay` | `Int?` | Fecha límite como día fijo del mes (1–31): el primero después del corte… |
| `dueDaysAfterClosing` | `Int?` | …o como N días después del corte (1–60). Exactamente uno de los dos |
| `createdAt` | `DateTime` | |

Un periodo va del día siguiente al corte anterior hasta su corte (inclusive): una compra del día de corte entra en ese
extracto. Cada regla genera los cortes desde su `effectiveFrom` hasta el inicio de la siguiente, así que en el mes del
cambio puede haber dos cortes (`closingDatesBetween` en `src/modules/cards/domain/cycle.ts`).

**Restricciones.** Único `(cardId, effectiveFrom)`: guardar otra regla con la misma fecha la reemplaza (`upsert`). En
código: el formulario guarda la fecha límite como `dueMode` + `dueValue` y `cycleColumns` llena solo una de las dos
columnas; `validateCycleRule` revisa los rangos.

**Relaciones.** `card` → `Cascade`.

**Quién la escribe.** `src/modules/cards/service.ts`: `createCard` (la primera), `setCardCycle` (agrega o reemplaza) y
`deleteCardCycle`.

### 11.4 `CardStatement`

**Para qué existe.** El extracto de un periodo (D-29): cuánto se facturó al corte, el pago mínimo y la fecha límite.
Es la base del estado de pago, de los pagos sugeridos y de los recordatorios.

| Campo | Tipo | Nota |
|---|---|---|
| `cardId` | `String` | |
| `periodStart` | `@db.Date` | Día siguiente al corte anterior (en el primer extracto, el inicio de la tarjeta) |
| `closingDate` | `@db.Date` | Fecha de corte (del historial de `CardCycle`) |
| `dueDate` | `@db.Date` | Fecha límite de pago, según la regla que generó el corte |
| `statementBalance` | `Decimal(18,2)` | Saldo facturado = la deuda de la cuenta de la tarjeta al corte (incluido ese día; también lo no pagado del extracto anterior) **menos el capital de las compras a cuotas que aún no se factura** (sección 11.6). Positivo = lo que se debe |
| `minimumPayment` | `Decimal(18,2)?` | Pago mínimo **copiado del extracto del banco** (la app no lo calcula); no mayor que el saldo facturado |
| `source` | `TransactionSource` (`SYSTEM`) | `SYSTEM`: lo creó la app y se recalcula al volver a cerrarlo. `WEB`: se copiaron los datos del banco y ya no se recalcula |
| `lastReminderOn` | `@db.Date?` | Último día en que se envió el recordatorio de pago por Telegram (evita duplicados) |
| `createdAt`, `updatedAt` | `DateTime` | |

**El estado no se guarda**: se deriva de los pagos enlazados y de la fecha límite (`statementState` en
`src/modules/cards/domain/statement.ts`).

| Estado | Cuándo |
|---|---|
| `NOTHING_DUE` (sin saldo por pagar) | El saldo facturado es 0 |
| `PAID` (pagado) | Los pagos cubren el saldo facturado |
| `MINIMUM_COVERED` (mínimo cubierto) | Los pagos cubren el mínimo pero no el total (también después de la fecha límite) |
| `OVERDUE` (vencido) | Pasó la fecha límite sin cubrir el mínimo (o el total, si no se conoce el mínimo) |
| `PARTIAL` (pago parcial) | Hay pagos que no cubren el mínimo (o el total sin mínimo), antes de la fecha límite |
| `PENDING` (pendiente) | Sin pagos, antes de la fecha límite |

**Restricciones.** Único `(cardId, closingDate)`: un extracto por corte. Índice `(cardId, dueDate)`.

**Relaciones.** `card` → `Cascade`; `payments` (`CardPayment.statementId` → `SetNull`). La app no borra extractos
sueltos: solo se van con su tarjeta.

**Quién la escribe.** `src/modules/cards/statements.ts`, siempre dentro de `db.$transaction` y con la misma función
interna (`closeStatementTx`, idempotente):

- **Cron diario** (`closeDueStatements`): cierra los cortes ya pasados de las tarjetas de crédito activas, mirando
  `AUTO_CLOSE_LOOKBACK_DAYS` = 93 días atrás (recupera los días en que no corrió); recalcula los `SYSTEM` y no toca los
  `WEB`. Una tarjeta con error no frena a las demás.
- **Registrar extracto** (`recordStatement`): copia el saldo facturado (opcional: sin él queda el calculado) y el pago
  mínimo; lo crea si faltaba y queda `WEB`.
- **Pagar** (`payCard`, `syncCardPayment`): si el último corte antes de la fecha del pago aún no tiene extracto, lo
  cierra ahí mismo.
- `closeStatement`: cierre de un corte puntual (mismo cálculo).
- `recalculateStatementsFrom`: al diferir una compra, cambiar sus condiciones, pagarla por anticipado o dejar de
  diferirla, recalcula los `SYSTEM` con corte desde la compra (los `WEB` no cambian).
- Antes de calcular, `closeStatementTx` y el cron causan los intereses pendientes de las compras a cuotas
  (`syncInstallmentCharges`), también si el extracto es `WEB`: suben la deuda aunque el extracto copiado no cambie.
- `sendCardReminders` (`src/modules/telegram/notifications.ts`) escribe `lastReminderOn`: **reclama el día** con un
  `updateMany` condicional antes de enviar (como `TelegramLink.lastCdtReminderOn`) y, si ningún chat recibió el
  mensaje, devuelve el valor anterior. Avisa sobre el último extracto cerrado de cada tarjeta, solo si falta pagar
  (`PENDING`, `PARTIAL` u `OVERDUE`): `User.cardReminderDays` días antes, el día límite y una vez al vencer
  (`cardReminderKind` en `src/modules/cards/domain/reminders.ts`).

### 11.5 `CardPayment`

**Para qué existe.** Marca una `TRANSFER` hacia una tarjeta de crédito como pago, con su tipo, y la enlaza al
extracto que paga. Sin esta tabla no se sabría qué extracto quedó pagado ni con qué tipo de pago.

| Campo | Tipo | Nota |
|---|---|---|
| `transactionId` | `String`, único | La `TRANSFER` del pago (origen → cuenta de la tarjeta) |
| `statementId` | `String?` | Extracto que paga; `null` si la tarjeta aún no tenía corte o si ese extracto ya estaba pagado (el pago queda para el periodo abierto) |
| `kind` | `CardPaymentKind` | Ver abajo |
| `createdAt` | `DateTime` | |

| `CardPaymentKind` | Etiqueta | Monto sugerido |
|---|---|---|
| `MINIMUM` | Pago mínimo | Lo que falta del mínimo del extracto (exige el mínimo registrado) |
| `STATEMENT_TOTAL` | Pago total del extracto | Lo que falta del saldo facturado |
| `FULL_BALANCE` | Pago total de la deuda | Toda la deuda a la fecha del pago (incluye compras después del corte) |
| `PARTIAL` | Abono | Ninguno: lo escribe la persona. También es el tipo de una transferencia hecha desde Movimientos |

El extracto que paga un pago es el **último corte antes de la fecha del pago**, y se enlaza solo si a ese extracto
todavía le falta algo. En un pago entre monedas (posible desde Movimientos) el extracto cuenta lo que llega a la
tarjeta (`counterpartAmount`).

**Restricciones.** `transactionId` único (un pago por movimiento); índice por `statementId`.

**Relaciones.** `transaction` → `Cascade`: borrar la transferencia (Deshacer, `/deshacer`, borrar desde Movimientos o
borrar la cuenta de origen) borra el pago y el extracto vuelve a su estado anterior. `statement` → `SetNull`.

**Quién la escribe.** `src/modules/cards/statements.ts`:

- `payCard` (pantalla Tarjetas y borrador de Telegram confirmado): crea la `TRANSFER` y el `CardPayment` con el tipo
  elegido en una sola transacción de BD; `undoCardPayment` borra la transferencia.
- `syncCardPayment`: lo llaman `createTransaction` y `updateTransaction` en la misma transacción. Una transferencia
  hacia una tarjeta de crédito queda como *Abono* (`PARTIAL`) con el mismo enlace y su `cardId`; si se edita para que
  deje de serlo, se borra el `CardPayment` y el `cardId`.

### 11.6 `CardInstallmentPlan`

**Para qué existe.** Una compra con tarjeta de crédito que el banco difirió a cuotas (paso 18.13). La compra sigue
completa en la deuda (es un `EXPENSE` en su fecha: el gasto del mes es la compra entera), pero cada extracto factura
solo el capital de su cuota más los intereses. Sin esta tabla, el extracto de la app cobraría toda la compra en el
primer corte y no cuadraría con el del banco.

| Campo | Tipo | Nota |
|---|---|---|
| `cardId` | `String` | La tarjeta de crédito de la compra |
| `transactionId` | `String`, único | La compra (`EXPENSE` sobre la cuenta de la tarjeta). El monto y la fecha se leen de ahí |
| `installments` | `Int` | Número de cuotas (2 a 48) |
| `rateEa` | `Decimal(9,4)` | Tasa E.A. en porcentaje (0 = sin intereses); la mensual es `(1 + EA)^(1/12) − 1` |
| `method` | `InstallmentMethod` | `FIXED_PRINCIPAL` (abono fijo a capital, por defecto) o `FIXED_PAYMENT` (cuota fija, sistema francés) |
| `settledOn` | `@db.Date?` | Día en que se pagó por anticipado lo que faltaba: desde ese día no se facturan cuotas ni se causan intereses |
| `createdAt`, `updatedAt` | `DateTime` | |

La tabla de amortización no se guarda: se calcula con `installmentSchedule` (`src/modules/cards/domain/installments.ts`,
fórmulas en [FINANCIAL_CALCULATIONS.md](FINANCIAL_CALCULATIONS.md#reglas-compras-diferidas-a-cuotas-paso-1813)). La
cuota k se factura en el k-ésimo corte desde la compra (un corte el mismo día de la compra cuenta).

**Restricciones.** `transactionId` único (una compra se difiere una sola vez); índice por `cardId`. Los servicios
validan que la compra sea un `EXPENSE` del usuario hecho con una tarjeta de crédito activa, sobre su cuenta.

**Relaciones.** `card` y `transaction` → `Cascade`; `charges` → `CardInstallmentCharge` (`Cascade`).

**Quién la escribe.** `src/modules/cards/installments.ts`, siempre en una transacción de BD que termina con
`recalculateStatementsFrom`:

- `createInstallmentPlan` ("Diferir una compra" en el detalle de la tarjeta).
- `updateInstallmentPlan`: nuevas cuotas, tasa o forma; borra los intereses causados y los vuelve a causar.
- `settleInstallmentPlan`: "Ya la pagué completa" (con fecha) o deshacerlo (`null`); borra los intereses de los cortes
  desde esa fecha. El pago en sí se registra aparte con *Pagar*.
- `deleteInstallmentPlan`: "Dejar de diferir" (la compra no se borra; se borran sus intereses).
- `syncInstallmentPurchase` (desde `updateTransaction`): si la compra deja de ser un gasto con esa tarjeta, deja de
  estar diferida; si cambian el monto o la fecha, se recalculan los intereses. `deleteInstallmentFeesOf` (desde
  `deleteTransaction` y el `/deshacer` del bot) borra los intereses antes de borrar la compra.

### 11.7 `CardInstallmentCharge`

**Para qué existe.** Marca que los intereses de una cuota ya se causaron, para causarlos **una sola vez** aunque el
cierre de extractos se repita (cron diario, pagos, registrar extracto).

| Campo | Tipo | Nota |
|---|---|---|
| `planId` | `String` | La compra diferida |
| `number` | `Int` | Número de la cuota |
| `closingDate` | `@db.Date` | Corte de la cuota (la fecha del `FEE`) |
| `transactionId` | `String?`, único | El `FEE` de intereses; `null` si la persona lo borró en Movimientos |
| `createdAt` | `DateTime` | |

**Restricciones.** Único `(planId, number)`. `syncInstallmentCharges` inserta la marca con `skipDuplicates` **antes**
de crear el `FEE`: si dos cierres corren a la vez, el segundo espera al primero y no duplica el interés. (La BD local
de `prisma dev` ejecuta las transacciones de una en una, así que esta carrera solo se da en Neon.)

**Relaciones.** `plan` → `Cascade`; `transaction` → `SetNull`: si se borra el interés desde Movimientos (p. ej. para
registrar el valor exacto del banco con "Cargo del banco"), la marca queda y el cierre no lo vuelve a crear.

**Quién la escribe.** `src/modules/cards/installment-ledger.ts`: `syncInstallmentCharges` (crea la marca y el `FEE`
para cada cuota con corte anterior a hoy, no cancelada y con intereses > 0) y `clearInstallmentCharges` (borra marcas
y `FEE`, todas o desde un corte).

---

## 12. Préstamos

Ver D-31 a D-34 y el [ADR 0017](adr/0017-prestamos-en-el-libro-contable.md). Como las tarjetas, los préstamos entre
personas no tienen un libro aparte: cada préstamo es una cuenta (`LOAN_RECEIVABLE` si me deben, `LOAN_PAYABLE` si
debo) y lo que se debe sale de sus movimientos (sección 1). Estas tablas solo agregan la ficha con la persona y las
condiciones, y la marca de cada periodo de intereses ya causado. Fórmulas puras en `src/modules/loans/domain/`
(`loan.ts`: condiciones, línea de tiempo, reparto de abonos y estado; `interest.ts`: periodos e intereses;
`installments.ts`: cuotas fijas; `ledger-events.ts`: del libro a la línea de tiempo; `reminders.ts`; `labels.ts`);
casos de uso en `src/modules/loans/` (`service.ts`; `ledger.ts`: carga de los préstamos y causación de intereses;
`queries.ts`). Los cálculos con ejemplos están en [FINANCIAL_CALCULATIONS.md](FINANCIAL_CALCULATIONS.md).

### 12.1 Cómo se registra cada operación (D-31 a D-33)

Todas tocan la cuenta del préstamo y van en una transacción de BD que termina causando o recalculando los intereses
(sección 12.3). Solo en pesos: la cuenta del préstamo y la cuenta de donde sale o a donde llega el dinero son COP.

| Operación | Me deben (`LOAN_RECEIVABLE`) | Debo (`LOAN_PAYABLE`) |
|---|---|---|
| El préstamo | Cuenta `LOAN_RECEIVABLE` + ficha `LoanDetails` | Cuenta `LOAN_PAYABLE` + ficha `LoanDetails` |
| Presté / me prestaron (`createLoan` con cuenta) | `TRANSFER` de la cuenta de origen **hacia** el préstamo ("Préstamo a …"); `openingBalance = 0` | `TRANSFER` **desde** el préstamo hacia la cuenta de destino ("Préstamo de …"): el saldo queda negativo; `openingBalance = 0` |
| Un préstamo que ya existía (`createLoan` sin cuenta, "Ya existía") | `openingBalance` = monto, `openingDate` = fecha del préstamo | `openingBalance` = −monto, `openingDate` = fecha del préstamo |
| Prestar más / recibir más (`lendMore`) | Otra `TRANSFER` hacia el préstamo ("Préstamo adicional a …") | Otra `TRANSFER` desde el préstamo ("Préstamo adicional de …") |
| Abono (`recordLoanPayment`) | `TRANSFER` **desde** el préstamo hacia la cuenta de destino ("Abono de …") | `TRANSFER` de la cuenta de origen **hacia** el préstamo ("Abono a …") |
| Intereses de un periodo (`syncLoanInterest`) | `YIELD` en el préstamo, `source = SYSTEM`, el último día del periodo ("Intereses al dd/mm/aaaa · persona") + `LoanInterestCharge` | `FEE` en el préstamo, igual |
| "Dar por perdido" / "Me la perdonaron" (`writeOffLoan`) | `EXPENSE` en el préstamo por lo que se debía ese día, categoría "Préstamos incobrables" ("Préstamo dado por perdido · persona") | `INCOME` en el préstamo por lo que se debía ese día, categoría "Deudas perdonadas" ("Deuda perdonada · persona") |
| Desde Movimientos | Una transferencia hacia o desde el préstamo que sube lo que se debe cuenta como desembolso y una que lo baja, como abono (`loanEventsFromLedger` trata igual cualquier movimiento de la cuenta, salvo sus intereses y su cierre); ingresos y gastos se rechazan | Igual |

Lo que se debe es el saldo de la cuenta con signo (me deben: saldo; debo: −saldo). Nada más se guarda: el capital
pendiente, los intereses pendientes, el reparto de cada abono (**primero los intereses pendientes y luego el capital**,
art. 1653 del Código Civil) y el estado se derivan de los movimientos (`loanEventsFromLedger` → `loanState` y
`loanStatus` en `src/modules/loans/domain/`). Prestar, recibir prestado y abonar son transferencias: no cuentan en
"Ingresos/Gastos del mes" ni cambian el patrimonio. Los intereses (`YIELD`/`FEE`) tampoco cuentan en el flujo de caja
(D-9), pero sí mueven el patrimonio. "Dar por perdido" y "Me la perdonaron" **sí** son gasto o ingreso del mes:
es una pérdida o una ganancia real. Las dos categorías del cierre no vienen en los datos iniciales: `writeOffLoan` las
crea la primera vez (sección 4.3).

### 12.2 `LoanDetails`

**Para qué existe.** La ficha de un préstamo: con quién es y en qué condiciones (tasa, base del interés, día de pago,
forma de pago). Sin ella no se podrían causar los intereses, armar el calendario de cuotas ni avisar antes de un cobro
o un pago. El nombre y las notas del préstamo son los de su `Account`.

| Campo | Tipo | Nota |
|---|---|---|
| `accountId` | `String`, llave primaria | = `Account.id` del préstamo (`LOAN_RECEIVABLE` o `LOAN_PAYABLE`) |
| `counterparty` | `String` | La otra persona ("Juan", "Mamá"), texto libre de hasta 60 caracteres. Es lo que el bot busca en "juan me pagó …" |
| `startDate` | `@db.Date` | Fecha del préstamo (no futura). De ella salen el día de pago por defecto y el primer periodo de intereses; no cambia al editar |
| `monthlyRate` | `Decimal(9,4)` (`0`) | Tasa **mensual** en porcentaje (`2` = 2 % mensual; `0` = sin interés), de 0 a 50 (`MAX_MONTHLY_RATE_PCT`) |
| `interestBase` | `LoanInterestBase` (`OUTSTANDING`) | Sobre qué se calcula el interés de cada mes. Ver abajo |
| `interestDay` | `Int` | Día de pago y de causación de intereses (1–31; en meses más cortos, el último día). Sin valor en el formulario: el día del préstamo o el de la primera cuota (`defaultInterestDay`) |
| `repayment` | `LoanRepayment` (`FLEXIBLE`) | Forma de pago. Ver abajo |
| `installments` | `Int?` | Número de cuotas (1–120), solo con `INSTALLMENTS` |
| `firstDueDate` | `@db.Date?` | Fecha de la primera cuota, solo con `INSTALLMENTS`: después del préstamo y en el día de pago; las demás, cada mes |
| `expectedPayoffDate` | `@db.Date?` | Solo con `FLEXIBLE` (opcional): fecha en que se espera el pago total, después del préstamo. Si pasa con saldo, el préstamo queda atrasado y hay recordatorio |
| `writtenOffAt` | `@db.Date?` | Fecha de "Dar por perdido" / "Me la perdonaron". Los periodos que empiezan después ya no causan intereses (el que estaba en curso sí: empezó con capital) |
| `writeOffTransactionId` | `String?`, único | El `EXPENSE`/`INCOME` que dejó el saldo en 0 |
| `lastReminderOn` | `@db.Date?` | Último día en que se envió el recordatorio de cobro o de pago por Telegram (evita duplicados) |
| `createdAt`, `updatedAt` | `DateTime` | |

| Enum | Valores |
|---|---|
| `LoanInterestBase` | `OUTSTANDING` ("Sobre el saldo": el capital pendiente al inicio del periodo; por defecto), `ORIGINAL` ("Sobre el monto prestado": lo prestado, mientras quede capital). Nunca sobre intereses atrasados |
| `LoanRepayment` | `FLEXIBLE` ("Cuando se pueda", con fecha esperada opcional; por defecto), `INSTALLMENTS` ("Cuotas fijas": sobre el saldo, sistema francés; sobre el monto prestado, capital / n + tasa × monto) |

**El estado no se guarda** (no hay `settledAt`): se deriva de lo que se debe hoy y de las fechas (`loanStatus` en
`src/modules/loans/domain/loan.ts`; textos en `labels.ts`).

| Estado | Cuándo |
|---|---|
| `CURRENT` ("Al día") | Se debe algo y no hay cuotas vencidas sin cubrir ni pasó la fecha esperada |
| `OVERDUE` ("Atrasado") | Cuotas fijas: alguna cuota vencida sin cubrir. Cuando se pueda: pasó la fecha esperada |
| `SETTLED` ("Saldado") | No se debe nada |
| `WRITTEN_OFF` ("Dado por perdido" si me debían, "Perdonada" si debía) | No se debe nada porque se cerró sin pagar |

Cada cuota fija tiene su propio estado derivado (lo abonado cubre las cuotas en orden): "Pagada", "Parcial",
"Pendiente" o "Vencida" (desde el día siguiente a su fecha; `installmentStates` en `installments.ts`).

**Restricciones.** Llave primaria `accountId` (una ficha por cuenta); `writeOffTransactionId` único. Los rangos y
combinaciones (tasa, día, cuotas solo con `INSTALLMENTS`, fechas) no tienen `CHECK` en la BD: los valida
`validateLoanTerms` (sección 13).

**Relaciones.** `account` → `Cascade`; `writeOff` (`Transaction`) → `SetNull`: si se borra el movimiento del cierre
desde Movimientos, la siguiente recalculación (`recalculateLoanInterest`) quita también `writtenOffAt` y el préstamo
vuelve a estar abierto; `interestCharges` → `LoanInterestCharge` (`Cascade`).

**Quién la escribe.** `src/modules/loans/service.ts`, cada caso dentro de `db.$transaction`:

- **Crear** (`createLoan`): la cuenta (COP, sin entidad), la ficha y, si hay cuenta, la transferencia (sección 12.1);
  causa de una vez los intereses de los periodos ya cerrados si la fecha es pasada.
- **Editar** (`updateLoan`): persona, nombre, notas y condiciones (no la fecha ni el monto). Si cambian las condiciones,
  vuelve a causar los intereses desde el inicio: la tasa no tiene historial.
- **Dar por perdido / Me la perdonaron** (`writeOffLoan`, solo si tiene saldo en esa fecha y no está cerrado) y
  **Deshacer cierre** (`undoLoanWriteOff`: borra el movimiento y quita `writtenOffAt`).
- **Archivar** (`setLoanArchived`): solo sin saldo (saldado o cerrado); restaurar, siempre. Lo hace sobre la cuenta.
- **Borrar** (`deleteLoan`): solo si no tiene más que su desembolso inicial (ni abonos, ni otros desembolsos, ni
  cierre); borra la cuenta y con ella, en cascada, la ficha, la transferencia inicial y los intereses.
- `sendLoanReminders` (`src/modules/telegram/notifications.ts`) escribe `lastReminderOn`: **reclama el día** con un
  `updateMany` condicional antes de enviar (como `CardStatement.lastReminderOn`) y, si ningún chat recibió el mensaje,
  devuelve el valor anterior. Avisa de los préstamos activos con saldo: `User.loanReminderDays` días antes de la
  próxima cuota o de la fecha esperada, el mismo día y una vez por cada fecha vencida nueva (`loanDueDates` y
  `loanReminderKind` en `src/modules/loans/domain/reminders.ts`). Saldados, cerrados y archivados no avisan.

### 12.3 `LoanInterestCharge`

**Para qué existe.** Marca que los intereses de un periodo de un préstamo ya se causaron, para causarlos **una sola
vez** aunque la causación se repita (cron diario, crear o editar el préstamo, cada abono o desembolso). Como
`CardInstallmentCharge` (sección 11.7).

| Campo | Tipo | Nota |
|---|---|---|
| `accountId` | `String` | → `LoanDetails.accountId` (el préstamo) |
| `periodEnd` | `@db.Date` | Último día del periodo = día de causación = fecha del `YIELD`/`FEE` |
| `transactionId` | `String?`, único | El `YIELD` (me deben) o `FEE` (debo) de intereses; `null` si la persona lo borró en Movimientos |
| `createdAt` | `DateTime` | |

Los periodos se calculan, no se guardan (`interestDates` y `accrueInterest` en `src/modules/loans/domain/interest.ts`):
uno por mes en `interestDay`; el primero, la primera cuota (cuotas fijas) o el primer día de pago al menos 15 días
después del préstamo (`MIN_FIRST_PERIOD_DAYS`). Cada periodo se cobra como un mes completo: tasa mensual × la base al
cierre del día en que empieza el periodo (un abono o un desembolso cuenta desde el periodo siguiente). Si el préstamo
queda en 0 antes del día de causación (saldado, dado por perdido o perdonado a mitad del periodo), ese periodo no
causa intereses y el préstamo no se reabre.

**Restricciones.** Único `(accountId, periodEnd)`. `syncLoanInterest` inserta la marca con `skipDuplicates`
**antes** de crear el movimiento y solo lo crea si la insertó: si dos causaciones corren a la vez, la segunda no
duplica el interés. Un periodo con interés 0 no deja marca.

**Relaciones.** `loan` (`LoanDetails`) → `Cascade`; `transaction` → `SetNull`: si se borra el interés desde
Movimientos, la marca queda (con interés 0 en el cálculo) y no se vuelve a crear.

**Quién la escribe.** `src/modules/loans/ledger.ts`:

- `syncLoanInterest`: crea la marca y el movimiento de cada periodo ya cerrado (hasta hoy, incluido) que aún no esté
  registrado. Lo llaman `createLoan`, `recalculateLoanInterest` y el paso del cron `accrueDueLoanInterest`
  (`src/modules/loans/service.ts`: préstamos no archivados de todos los usuarios, cada uno en su propia transacción;
  recupera los días en que el cron no corrió).
- `recalculateLoanInterest(desde)`: borra las marcas y los movimientos de los periodos que terminan **después** de esa
  fecha (también las marcas de intereses borrados a mano) y vuelve a causar. La usan `updateLoan` (desde el inicio),
  `lendMore`, `recordLoanPayment`, `writeOffLoan` y `undoLoanWriteOff` (desde la fecha del movimiento) y
  `syncLoansAfterMovement`, que llaman `createTransaction`, `updateTransaction` y `deleteTransaction` cuando el
  movimiento toca la cuenta de un préstamo.

---

## 13. Reglas de integridad que se cumplen en código

La BD garantiza llaves foráneas, unicidad y cascadas; estas reglas las garantizan los servicios (`service.ts`):

1. **Pertenencia por `userId`.** La BD no impide que un movimiento de un usuario apunte a la cuenta de otro. Todo
   servicio valida antes de escribir: `assertOwnedAccount(client, userId, accountId, allowedTypes?)` y
   `assertOwnedInstitution` (`src/modules/accounts/service.ts`), `assertOwnedPocket`/`assertOwnedCdt`/
   `assertOwnedFund` en cada módulo, `assertOwnedCard`/`assertCreditCard` (`src/modules/cards/service.ts`), `assertLoan`
   (`src/modules/loans/service.ts`, que carga el préstamo con `{ id, userId }`), y
   búsquedas con `{ id, userId }` para categorías, instrumentos, reglas y TRM.
   Las tablas sin `userId` (`Trade`, `PriceQuote`, `PocketRate`, `FundSnapshot`, `CardCycle`, `CardStatement`,
   `CardPayment`, `LoanInterestCharge`, detalles) se filtran por su relación (`account: { userId }`,
   `instrument: { userId }`, `pocket: { account: { userId } }`, la tarjeta o el préstamo ya validados,
   `transaction: { userId }`). Ediciones y borrados simples usan `updateMany`/`deleteMany` con `userId` en el filtro.
2. **Transferencias** (`createTransaction`/`updateTransaction`): origen y destino distintos y ambos del usuario;
   `counterpartAmount` obligatorio si las monedas difieren y `null` si son iguales; sin categoría.
   `counterpartAccountId` queda `null` en cualquier tipo que no sea `TRANSFER`.
3. **Categoría del tipo correcto.** En movimientos y reglas recurrentes, `Category.kind` debe ser igual al tipo
   (`INCOME`/`EXPENSE`).
4. **Signos.** No hay `CHECK` en la BD: los esquemas Zod exigen montos positivos (`positiveMoney`) en movimientos
   manuales, reglas, operaciones, cupos, cargos del banco, pagos de tarjeta, préstamos y abonos; la deuda inicial, la
   deuda de "Cuadrar deuda" y los montos de un extracto no pueden ser negativos. Solo `YIELD` (cajitas, extractos) y
   `ADJUSTMENT` se crean con signo; el `openingBalance` negativo de una cuenta `CREDIT_CARD` (−deuda inicial) o
   `LOAN_PAYABLE` (−monto de un préstamo que ya existía) lo calcula el servicio.
5. **Monedas.** La cuenta de origen de la apertura de una cajita, un CDT o un fondo y la cuenta destino de la
   liquidación de un CDT deben estar activas y en COP; el instrumento de una operación debe tener la moneda de la
   cuenta `BROKERAGE`; la cuenta de una tarjeta de crédito se crea en COP y la cuenta desde la que se paga
   (`payCard`) debe tener su misma moneda; un préstamo se crea en COP y el dinero sale de o llega a una cuenta en COP
   (`assertMoneyAccount`); el tipo y la moneda de una cuenta no se cambian al editarla.
6. **Operaciones atómicas** (`db.$transaction`): crear un movimiento (validación + inserción + `syncCardPayment`);
   crear cajitas, CDTs y fondos con su transferencia de apertura; editar, liquidar, revertir, renovar y eliminar CDTs;
   guardar y borrar extractos de fondos con su re-cuadre; crear, editar y borrar operaciones con su movimiento; cada
   corrida de una regla recurrente; consumir un código de vinculación; activar el 2FA con sus códigos de recuperación;
   crear, editar, archivar y borrar tarjetas (con su cuenta y su primera regla del ciclo); cambiar el ciclo; cerrar los
   extractos de una tarjeta; registrar un extracto; pagar (`TRANSFER` + `CardPayment` + el extracto que se cierre ahí:
   si algo falla no queda nada a medias); crear, editar, prestar más, abonar, cerrar, deshacer el cierre, archivar y
   borrar un préstamo (con su transferencia y la recalculación de sus intereses); crear, editar o borrar un movimiento
   que toca un préstamo junto con esa recalculación (`syncLoansAfterMovement`); la causación de cada préstamo en el cron.
7. **Idempotencia.** Recurrentes (fecha existente + reclamo de `nextDate`), recordatorios de CDT (reclamo de
   `lastCdtReminderOn`), cierre de extractos de tarjetas (único `(cardId, closingDate)`: se crea o se recalcula, y los
   `WEB` no se tocan), recordatorios de tarjetas (reclamo de `CardStatement.lastReminderOn`), intereses de compras a
   cuotas y de préstamos (únicos `(planId, number)` y `(accountId, periodEnd)`, la marca antes del movimiento),
   recordatorios de préstamos (reclamo de `LoanDetails.lastReminderOn`), códigos de vinculación y borradores (borrado
   condicional antes de actuar).
8. **Referencias sin llave foránea.** `User.defaultAccountId` lo mantiene `repairDefaultAccount` al crear, archivar o
   borrar cuentas (debe ser una cuenta propia, activa, `BANK`/`WALLET`/`CASH`, nunca una tarjeta de crédito ni un
   préstamo; si no, la más antigua o `null`). `CdtDetails.renewedToId` lo mantienen `deleteCdt` (limpia las
   referencias) y `revertCdtLiquidation`/`renewCdt`.
9. **Archivar en vez de borrar.** Cuentas y cajitas con movimientos no se borran; los fondos tampoco si tienen aportes
   o retiros; las categorías solo se archivan; instrumentos con operaciones no se borran; una tarjeta solo se borra sin
   movimientos (crédito: ninguno que salga o llegue a su cuenta; débito: ninguno con su `cardId`); un préstamo solo se
   borra con su desembolso inicial y nada más, y solo se archiva sin saldo. Esto protege el historial de las cascadas
   de la sección 4.2.
10. **Ediciones por sección.** Movimientos solo edita `INCOME`/`EXPENSE`/`TRANSFER` y no borra movimientos con `Trade`;
    los CDTs solo se editan o eliminan activos; las operaciones validan que ninguna venta quede sin unidades; un ingreso
    o un gasto sobre la cuenta de un préstamo se rechaza (sus intereses y su cierre los registra Préstamos).
11. **Fechas.** Liquidación de CDT: no antes de la apertura ni futura. Extracto de fondo: no antes de la apertura ni
    futuro. Operaciones y precios: no futuros. Regla recurrente: `endDate ≥ nextDate`. Cargos del banco y pagos de
    tarjeta: no futuros. Regla del ciclo de una tarjeta: no antes de su primera regla (el inicio de la tarjeta) ni en
    o antes del último extracto cerrado. Extracto de tarjeta: solo en una fecha de corte del historial y desde el día
    siguiente al corte (el día de corte el periodo sigue abierto). Préstamo: no futuro; prestar más, abonos y cierre,
    no futuros ni antes de la fecha del préstamo.
12. **Nombres únicos sin importar mayúsculas** en entidades y categorías (la BD solo los hace únicos exactos). En
    tarjetas, únicos entre las **activas**, sin importar mayúsculas, tildes ni signos (`normalizeText`, así `@nombre`
    en Telegram no es ambiguo); la BD no tiene ningún único sobre `Card.name`.
13. **Mínimos.** Una cajita conserva al menos una tasa. Una tarjeta de crédito conserva al menos una regla del ciclo:
    no se borra la única ni la primera, ni una con extractos cerrados desde su `effectiveFrom`.
14. **Tarjetas** (`src/modules/cards/service.ts`, `statements.ts`, `schemas.ts` y `domain/`):
    - **Ficha.** Débito: ligada a una cuenta propia `BANK`/`WALLET` no archivada (al crearla o al cambiarle la cuenta).
      `last4` vacío o exactamente 4 dígitos. Cupo opcional y mayor a 0.
    - **Ciclo.** Día de corte 1–31 y **exactamente uno** de `dueDay` (1–31) o `dueDaysAfterClosing` (1–60)
      (`validateCycleRule`).
    - **Operaciones solo de crédito** (`assertCreditCard`): ciclo, extractos, pagos, cargos del banco y cuadrar deuda.
      Pagos y cargos además exigen la tarjeta no archivada.
    - **Extracto.** El pago mínimo copiado del banco no puede ser mayor que el saldo facturado.
    - **Pagos** (`payCard`, `checkPayment`): monto mayor a 0 y no mayor que la **deuda a la fecha del pago** (un pago
      con fecha pasada no paga compras posteriores); sin deuda no se puede pagar. La cuenta de origen debe ser propia,
      `BANK`/`WALLET`/`CASH`/`POCKET`, no archivada y en la moneda de la tarjeta. Sin monto escrito, *Pago mínimo*
      exige un extracto cerrado con mínimo registrado y aún no cubierto, y *Pago total del extracto*, un extracto con
      saldo pendiente (`suggestedPaymentAmount`); el *Abono* siempre lleva monto. Un abono por debajo del mínimo
      pendiente se permite con un aviso.
    - **`Transaction.cardId`** (`resolveCard` en `src/modules/transactions/service.ts`): en ingresos y gastos, la tarjeta
      elegida debe ser propia, no archivada y **de esa cuenta** (débito: la que debita; crédito: su cuenta
      `CREDIT_CARD`); si no se elige y la cuenta es la de una tarjeta de crédito, se deduce. En una transferencia se
      ignora el valor recibido: queda la tarjeta de crédito de origen (avance) y, si el destino es una tarjeta de
      crédito, `syncCardPayment` pone esa tarjeta y crea o actualiza su `CardPayment`.
    - **Recurrentes.** A una cuenta `CREDIT_CARD` solo se cargan gastos (`EXPENSE`); cada movimiento lleva la tarjeta.
15. **Préstamos** (`src/modules/loans/service.ts`, `ledger.ts`, `schemas.ts` y `domain/`):
    - **Condiciones** (`createLoanInput`/`updateLoanInput` en Zod y `validateLoanTerms` en el servicio): persona de 1 a
      60 caracteres; tasa mensual de 0 a 50 %; día de pago 1–31; con cuotas fijas, de 1 a 120 cuotas y la primera cuota
      después del préstamo y en el día de pago; la fecha esperada, si hay, después del préstamo. `termsFrom` guarda solo
      los campos de la forma de pago elegida (cuotas y primera cuota con `INSTALLMENTS`; fecha esperada con
      `FLEXIBLE`).
    - **Cuenta del dinero** (`assertMoneyAccount`): propia, `BANK`/`WALLET`/`CASH`/`POCKET`, no archivada y en COP.
    - **Abonos** (`recordLoanPayment`, `checkLoanPayment`): monto mayor a 0 y no mayor que lo que se debía **en la fecha
      del abono** (con los intereses causados hasta ese día); sin saldo no se puede abonar. Cada abono paga primero los
      intereses pendientes y luego el capital.
    - **Cierre** (`writeOffLoan`): solo si no está cerrado y tiene saldo en esa fecha; el monto es todo lo que se debía.
      Un préstamo cerrado no admite "prestar más" hasta deshacer el cierre.
    - **Intereses**: nunca sobre intereses atrasados; la base es el capital al inicio de cada periodo. Un movimiento
      con fecha anterior (también desde Movimientos) recalcula los intereses causados desde esa fecha.
    - **Selectores**: `listAccountOptions` no ofrece préstamos salvo con `includeLoans` (Movimientos y Registrar), así
      los formularios no ofrecen fondear un CDT, aportar a un fondo o pagar una tarjeta "desde Préstamo a Juan"; los
      préstamos tampoco pueden ser la cuenta de una regla recurrente (`RULE_ACCOUNT_TYPES`).

---

## 14. Migraciones

| Migración | Fecha | Qué cambia |
|---|---|---|
| `20261213043549_init` | 2026-12-13 | Crea los 12 enums, las 21 tablas, sus índices y llaves foráneas |
| `20261213044520_user_totp_last_step` | 2026-12-13 | Agrega `User.totpLastStep` (`INTEGER`, anti-replay del TOTP) |
| `20261215163834_telegram_cdt_reminder_day` | 2026-12-15 | Agrega `TelegramLink.lastCdtReminderOn` (`DATE`, sin recordatorios repetidos) |
| `20261215213507_cards` | 2026-12-15 | Tarjetas (Fase 18): enums `CardKind`, `CardNetwork` y `CardPaymentKind`; valor `CREDIT_CARD` en `AccountType`; tablas `Card`, `CardCycle`, `CardStatement` y `CardPayment` con sus índices, únicos y llaves foráneas; columna `Transaction.cardId` (`TEXT`, opcional, `ON DELETE SET NULL`) con índice `(cardId, date)` |
| `20261216202951_card_reminder_days` | 2026-12-16 | Agrega `User.cardReminderDays` (`INTEGER DEFAULT 3`, recordatorios de pago de tarjetas; los usuarios existentes quedan con 3) |
| `20261216214952_card_installments` | 2026-12-16 | Compras a cuotas (paso 18.13): enum `InstallmentMethod`; tablas `CardInstallmentPlan` (`transactionId` único, índice por `cardId`, `ON DELETE CASCADE` desde la tarjeta y la compra) y `CardInstallmentCharge` (único `(planId, number)`, `transactionId` único con `ON DELETE SET NULL`) |
| `20261223201904_loans` | 2026-12-23 | Préstamos (Fase 19): enums `LoanInterestBase` y `LoanRepayment`; valores `LOAN_RECEIVABLE` y `LOAN_PAYABLE` en `AccountType`; columna `User.loanReminderDays` (`INTEGER DEFAULT 3`: los usuarios existentes quedan con 3); tablas `LoanDetails` (llave `accountId`, `ON DELETE CASCADE` desde la cuenta; `writeOffTransactionId` único con `ON DELETE SET NULL`) y `LoanInterestCharge` (único `(accountId, periodEnd)`, `ON DELETE CASCADE` desde `LoanDetails`; `transactionId` único con `ON DELETE SET NULL`) |

Las de tarjetas y la de préstamos **solo agregan** (tablas, enums, valores de enum y columnas opcionales): no modifican
ni borran datos existentes. Se aplican como las demás (ver el final de esta sección y [DEPLOYMENT.md](DEPLOYMENT.md),
sección 7). La de préstamos agrega dos valores al enum `AccountType` en una sola migración: Prisma lo advierte porque
eso falla en PostgreSQL 11 o anterior; local y la CI usan PostgreSQL 17 (Neon tampoco ofrece versiones tan viejas). Por
esa advertencia,
`npm run db:migrate` pidió una confirmación interactiva al crearla (paso 19.1): se generó con
`prisma migrate dev --create-only` y se aplicó con `npm run db:deploy`.

**Crear una migración nueva** (en local, con `npm run db:dev` corriendo y `SHADOW_DATABASE_URL` en `.env`; ver
[DEPLOYMENT.md](DEPLOYMENT.md), secciones 2.3 y 3):

1. Cambia `prisma/schema.prisma`. Todo lo del usuario debe colgar de `User` (directo o vía su cuenta) con
   `onDelete: Cascade`.
2. `npm run db:migrate -- --name <cambio>` (= `prisma migrate dev && prisma generate`): genera
   `prisma/migrations/<fecha>_<cambio>/`, la aplica a la base local y actualiza el cliente en `src/generated/prisma`
   (no se versiona; desde Prisma 7 `migrate dev` no lo regenera solo).
3. Reinicia `npm run dev` si estaba corriendo.
4. Revisa el SQL generado y versiona la carpeta junto con el cambio del esquema. No edites migraciones ya aplicadas.
5. Actualiza este documento.

En otras máquinas se aplican con `npm run db:deploy` (`prisma migrate deploy && prisma generate`); en Vercel, el script `vercel-build`
las aplica en cada despliegue, y la CI las aplica sobre un Postgres vacío antes de las pruebas de integración y E2E.

---

## 15. Datos iniciales de un usuario nuevo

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

"Otros gastos" y "Otros ingresos" no tienen palabras clave. "Reembolsos" es la categoría que usan las devoluciones de
una tarjeta de crédito (`recordCardCharge` la busca por nombre; si no existe o está archivada, la devolución queda sin
categoría). "Préstamos incobrables" y "Deudas perdonadas" **no** vienen aquí: las crea `writeOffLoan` la primera vez
que se da por perdido un préstamo o se registra una deuda perdonada (sección 12.1). **No se crean cuentas, tarjetas ni
préstamos**: `defaultAccountId` queda en `null` hasta que el usuario crea su primera cuenta `BANK`/`WALLET`/`CASH`, que
queda como predeterminada, y `cardReminderDays` y `loanReminderDays` quedan en 3 (valor por defecto de las columnas).
El usuario de E2E además recibe las cuentas "Ahorros E2E" (predeterminada) y "Nómina E2E" (de donde paga la tarjeta la
prueba `e2e/cards.spec.ts` y de donde sale el préstamo de `e2e/loans.spec.ts`); el de las pruebas de integración no usa
estos datos (crea solo una entidad de prueba, `src/test/integration/fixtures.ts`).

---

## 16. Borrado de un usuario

La app no tiene una opción para borrar usuarios, pero el modelo está hecho para que `db.user.delete(...)` deje la base
limpia: todo lo del usuario cae en cascada.

```
User
├── Session, RecoveryCode, TelegramLink, TelegramLinkCode, TelegramDraft, ExchangeRate
├── Institution
├── Category
├── RecurringRule
├── Transaction ──────────────── (y sus Trade, CardPayment y CardInstallmentPlan, por transactionId)
├── Instrument
│   ├── Trade
│   └── PriceQuote
├── Card ─────────────────────── (también por Card.accountId)
│   ├── CardCycle
│   ├── CardStatement
│   └── CardInstallmentPlan ──── CardInstallmentCharge
└── Account
    ├── Transaction (como origen y como destino)
    ├── PocketDetails ── PocketRate
    ├── CdtDetails
    ├── FundDetails ──── FundSnapshot
    ├── LoanDetails ──── LoanInterestCharge
    ├── Trade
    ├── RecurringRule
    └── Card ── CardCycle, CardStatement, CardInstallmentPlan
```

Las pruebas se apoyan en esto: las de integración crean un usuario temporal y en `afterAll` hacen
`db.user.delete({ where: { id } })` (`src/test/integration/fixtures.ts`); las E2E lo borran con
`scripts/e2e-user.ts delete <usuario>`.

La excepción es **`LoginAttempt`**: no tiene relación con `User` (guarda el `username` como texto), así que no se
borra en cascada. `scripts/e2e-user.ts` borra aparte los intentos del usuario temporal; en uso normal, el cron los
elimina a los 90 días.
