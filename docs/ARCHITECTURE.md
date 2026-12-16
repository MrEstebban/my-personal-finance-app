# Arquitectura de Mis Finanzas

> Cómo está construida la app y por qué. Para instalarla y publicarla ver [DEPLOYMENT.md](DEPLOYMENT.md); para el
> estado de cada paso y las decisiones detalladas (D-1…D-30), el [plan de desarrollo](DEVELOPMENT_PLAN.md).
> Fuente de verdad del modelo de datos: `prisma/schema.prisma` (comentado).

## Índice

1. [Visión general](#1-visión-general)
2. [Contexto: con qué se comunica](#2-contexto-con-qué-se-comunica)
3. [Capas y regla de dependencias](#3-capas-y-regla-de-dependencias)
4. [Estructura de carpetas](#4-estructura-de-carpetas)
5. [Módulos](#5-módulos)
6. [Flujo de una request](#6-flujo-de-una-request)
7. [Modelo de datos](#7-modelo-de-datos)
8. [Dinero, fechas y monedas](#8-dinero-fechas-y-monedas)
9. [Seguridad](#9-seguridad)
10. [Pruebas y CI](#10-pruebas-y-ci)
11. [Cómo agregar una sección nueva](#11-cómo-agregar-una-sección-nueva)

---

## 1. Visión general

App web personal (un solo usuario, sin registro público) para llevar ingresos y gastos, cuentas, tarjetas de crédito y
débito, cajitas, CDTs, fondos de inversión colectiva, inversiones en bolsa, tableros y un bot de Telegram. En español de Colombia, pesos (COP) y
dólares (USD).

| Pieza | Tecnología |
|---|---|
| Aplicación | **Next.js 16** (App Router, React 19, TypeScript estricto): UI y backend en un solo proyecto |
| Datos | **PostgreSQL** (Neon en producción, `prisma dev` en local) con **Prisma 7** y `@prisma/adapter-pg` |
| UI | Tailwind CSS 4, shadcn/ui (Radix), lucide-react, Recharts |
| Validación | Zod 4, compartido por formularios y servidor |
| Bot | grammY (webhook en producción, *long polling* en local) y Claude (opcional) |
| Hosting | Vercel (funciones + cron diario) |
| Pruebas | Vitest (unitarias e integración), Playwright (humo E2E), GitHub Actions |

Principios que guían todo lo demás:

- **Monolito modular.** Un solo despliegue; la separación es por carpetas de dominio (`src/modules/<dominio>`), no por
  servicios. Uso personal: lo simple gana.
- **Un libro contable unificado.** Todo lo que guarda dinero es una `Account` y todo movimiento es una `Transaction`
  (sección 7). Así historial, saldos, transferencias y patrimonio funcionan igual para todos los productos.
- **Saldos calculados, nunca guardados.** Se suman en SQL a partir de los movimientos: editar o borrar uno corrige todo.
- **Lógica financiera pura y probada.** Las fórmulas viven en `domain/` sin acceso a BD y con pruebas unitarias.
- **Defensa en profundidad.** Cada lectura y escritura valida la sesión y filtra por `userId`.

## 2. Contexto: con qué se comunica

```mermaid
flowchart LR
  user(["Tú<br/>(navegador o PWA)"])
  tg(["Telegram"])
  subgraph vercel["Vercel"]
    app["App Next.js<br/>páginas, Server Actions,<br/>Route Handlers"]
    cron["Vercel Cron<br/>0 11 * * * (6:00 a. m.)"]
  end
  neon[("Neon<br/>PostgreSQL")]
  claude(["API de Claude<br/>(opcional)"])

  user -- "HTTPS, cookie de sesión" --> app
  tg -- "webhook + secreto" --> app
  app -- "sendMessage" --> tg
  cron -- "GET /api/cron/daily<br/>Bearer CRON_SECRET" --> app
  app -- "Prisma (pool ≤ 5)" --> neon
  app -- "solo si el parser no entiende" --> claude
```

- **Navegador**: toda la app es privada; el login usa contraseña y, si está activo, un segundo factor (TOTP).
- **Telegram**: el bot recibe mensajes por webhook (`/api/telegram/webhook`) y responde con la API de Telegram. En
  local corre por *long polling* (`npm run bot:dev`) con el mismo código.
- **Vercel Cron**: una llamada diaria genera recurrentes, cierra los extractos de las tarjetas, envía recordatorios de
  CDT y de pago de tarjetas y limpia datos vencidos.
- **Claude**: solo interpreta mensajes del bot que el parser determinista no entiende, y nunca guarda sin confirmación.

## 3. Capas y regla de dependencias

```mermaid
flowchart TB
  subgraph ui["UI (src/app, modules/*/components)"]
    sc["Server Components<br/>páginas y layouts"]
    cc["Client Components<br/>formularios, gráficas, diálogos"]
  end
  subgraph entry["Entradas al servidor"]
    actions["actions.ts<br/>'use server' + authedAction"]
    queries["queries.ts<br/>lecturas (server-only)"]
    routes["Route Handlers<br/>api/telegram, api/cron, exportar CSV"]
  end
  service["service.ts<br/>casos de uso, transacciones de BD, reglas de pertenencia"]
  domain["domain/*.ts<br/>funciones puras + pruebas"]
  schemas["schemas.ts<br/>Zod (cliente y servidor)"]
  prisma[("Prisma → PostgreSQL")]

  sc --> queries
  cc -- "llama" --> actions
  cc -. "valida con" .-> schemas
  actions --> schemas
  actions --> service
  routes --> service
  queries --> prisma
  queries --> domain
  service --> domain
  service --> prisma
```

Reglas (se respetan en todo el código):

| Archivo | Qué contiene | Dónde corre |
|---|---|---|
| `domain/*.ts` | Cálculos puros (sin BD, sin fechas de "hoy" implícitas). Con `*.test.ts` al lado | Cualquiera |
| `schemas.ts` | Esquemas Zod; los mismos validan el formulario (inmediato) y la acción (servidor) | Cliente y servidor |
| `queries.ts` | Lecturas para Server Components. `import "server-only"` | Servidor |
| `service.ts` | Casos de uso: validan pertenencia (`userId`), abren `db.$transaction`, lanzan `UserError` | Servidor |
| `actions.ts` | `"use server"`: cada acción es `authedAction(schema, handler)` y solo delega en el servicio | Servidor |
| `components/` | UI del módulo. Los componentes cliente solo importan **tipos** de archivos server-only | Ambos |

`authedAction` (`src/lib/action.ts`) centraliza lo transversal de toda escritura: sesión (`requireUser`) → Zod →
servicio → convierte errores en `ActionResult` (`UserError` = mensaje mostrable, con campo opcional; el resto =
"Ocurrió un error inesperado") → `revalidatePath("/", "layout")` para que todas las pantallas muestren datos frescos.

En el cliente, `useFormAction` (`src/hooks/use-form-action.ts`) maneja estado, validación inmediata con el mismo
esquema, la llamada a la acción y los avisos (*toasts*).

## 4. Estructura de carpetas

```
prisma/                  schema.prisma (comentado) y migrations/
prisma.config.ts         Prisma 7: URL y shadow DB desde .env
scripts/                 create-user, telegram-set-webhook, telegram-dev-polling, generate-favicon, e2e-user
e2e/                     Playwright: global-setup (usuario temporal), smoke.spec.ts y cards.spec.ts
.github/workflows/       ci.yml (calidad + integración/E2E sobre Postgres)
vercel.json              cron diario
src/
  proxy.ts               barrera de cookie (antes "middleware")
  app/
    layout.tsx           raíz: fuentes, tema, avisos, metadatos
    (auth)/login/…       login y segundo paso (2FA)
    (app)/               zona privada: layout con requireUser(), navegación y "Registrar"
      resumen/ movimientos/ cuentas/ tarjetas/ cajitas/ cdts/ fondos/ inversiones/ tableros/ configuracion/
      loading.tsx error.tsx not-found.tsx [...ruta]/   estados de carga, error y 404
    api/telegram/webhook/  api/cron/daily/
    manifest.ts icon.tsx apple-icon.tsx icons/maskable/   PWA
    error.tsx global-error.tsx not-found.tsx
  components/            ui/ (shadcn), layout/, forms/, charts/, brand/ y piezas compartidas
  hooks/use-form-action.ts
  lib/                   env, db, dates, money, finance, crypto, validation, action, action-result
  modules/<dominio>/     domain/ schemas.ts service.ts queries.ts actions.ts components/
  generated/prisma/      cliente Prisma (generado por postinstall; no se versiona)
  test/                  stub de server-only, guardia de BD local, fixtures de integración
docs/
```

## 5. Módulos

| Módulo | Responsabilidad |
|---|---|
| `auth` | Contraseñas (bcrypt), sesiones, 2FA TOTP y códigos de recuperación, límite de intentos, limpieza |
| `accounts` | Cuentas de todo tipo, saldos calculados en SQL (`ledgerDeltas`, `monthlyLedgerDeltas`), cuadrar saldo, cuenta predeterminada |
| `transactions` | El libro: crear/editar/borrar movimientos, reglas de signos (`ledger.ts`), filtros del historial y CSV |
| `institutions`, `categories` | Catálogos del usuario (entidades; categorías con ícono, color y palabras clave para el bot) |
| `onboarding` | Datos iniciales de un usuario nuevo (10 entidades y 24 categorías) |
| `cards` | Tarjetas de crédito (cuenta `CREDIT_CARD` + ficha) y débito (ficha ligada a una cuenta): ciclo de facturación con historial, extractos (cierre automático y datos del banco), pagos (mínimo, total, abono) y su enlace al extracto, cargos del banco, cuadre de deuda, resumen y recordatorios (D-27 a D-30) |
| `pockets` | Cajitas: historial de tasas, saldo estimado con interés diario, metas, registrar rendimientos |
| `cdts` | CDTs: proyección, causado a la fecha, liquidación (intereses, retención, traslado), reversión y renovación |
| `funds` | Fondos (FIC): extractos mensuales que generan el rendimiento por diferencia, cuadre del libro |
| `investments` | Cuentas de broker, instrumentos, operaciones, posiciones con costo promedio, precios (`PriceProvider`) |
| `fx` | TRM manual y conversión USD → COP con la tasa vigente a una fecha |
| `recurring` | Reglas de ingresos/gastos recurrentes y su generación idempotente |
| `dashboard` | Lecturas agregadas para Resumen y Tableros (flujo de caja, patrimonio con las tarjetas como pasivo, comparativos, rendimientos, reporte de tarjetas) |
| `telegram` | Parser de mensajes (también pagos de tarjeta), emparejamiento de cuenta/tarjeta/categoría, bot, IA opcional, vinculación, recordatorios de CDT y de tarjetas |
| `cron` | Autorización del cron y orquestación de las tareas diarias |

Dependencias reales entre módulos (qué módulo importa de cuál):

```mermaid
flowchart LR
  dashboard --> accounts & transactions & pockets & cdts & funds & investments & fx & cards
  telegram --> accounts & transactions & cards
  cron --> recurring & telegram & auth & cards
  cards --> accounts & transactions
  cards -. "solo la serie mensual (dominio)" .-> pockets
  recurring --> accounts & transactions
  pockets --> accounts & transactions
  cdts --> accounts & transactions
  funds --> accounts & transactions
  investments --> accounts & transactions & fx
  transactions --> accounts & fx
  accounts -. "solo ledger.ts (dominio)" .-> transactions
  transactions -. "solo syncCardPayment" .-> cards
```

`accounts` y `transactions` forman el núcleo: los demás módulos crean movimientos con las mismas reglas
(`createTransaction` o escrituras dentro de su propia transacción de BD) y leen saldos con las mismas consultas. Los
nombres y formas de las funciones que otros módulos consumen están en la sección 10 del plan de desarrollo
("Contratos entre módulos").

Entre `transactions` y `cards` hay un ciclo controlado: `cards` lee movimientos (`listAccountTransactions`,
`listCardTransactions`) y `transactions/service.ts` llama `syncCardPayment` (`cards/statements.ts`) dentro de la misma
transacción de BD, para que una transferencia hacia una tarjeta hecha desde Movimientos cuente como abono a su
extracto. `cards/statements.ts` no importa nada de `transactions`, así que no hay ciclo de archivos.

## 6. Flujo de una request

### 6.1 Ver una página (lectura)

```mermaid
sequenceDiagram
  autonumber
  participant B as Navegador
  participant P as proxy.ts
  participant L as (app)/layout.tsx
  participant Pg as page.tsx (Server Component)
  participant Q as modules/*/queries.ts
  participant DB as PostgreSQL

  B->>P: GET /resumen (cookie fin_session)
  alt sin cookie
    P-->>B: 307 → /login
  end
  P->>L: continúa
  L->>DB: requireUser(): busca el hash SHA-256 del token en Session
  alt sesión inválida o vencida
    L-->>B: redirect /login
  end
  Note over L,B: mientras tanto se muestra loading.tsx (esqueleto)
  L->>Pg: render
  Pg->>Q: getMonthSummary, getNetWorth… (siempre con user.id)
  Q->>DB: SQL agregado (saldos = saldo inicial + Σ efectos)
  DB-->>Q: filas
  Q-->>Pg: datos ya calculados (dominio puro)
  Pg-->>B: HTML en streaming (+ componentes cliente para gráficas)
```

Todas las páginas privadas son dinámicas (no hay caché de datos entre usuarios ni entre visitas): `cacheComponents`
está desactivado a propósito porque todo depende de la sesión.

### 6.2 Registrar un movimiento (escritura)

```mermaid
sequenceDiagram
  autonumber
  participant F as TransactionForm (cliente)
  participant A as createTransactionAction
  participant S as transactions/service.ts
  participant DB as PostgreSQL

  F->>F: valida con transactionInput (Zod) al escribir
  F->>A: Server Action con los valores crudos
  A->>A: authedAction: requireUser() y vuelve a validar con Zod
  A->>S: createTransaction(user.id, datos)
  S->>DB: BEGIN
  S->>DB: las cuentas son del usuario, la categoría es del tipo correcto, monto destino si cambia la moneda
  S->>DB: INSERT Transaction (source = WEB)
  S->>DB: COMMIT
  A->>A: revalidatePath("/", "layout")
  A-->>F: { ok: true } o { ok: false, error, fieldErrors }
  F->>F: aviso y cierra el diálogo, las páginas muestran el saldo nuevo
```

Las operaciones compuestas (liquidar un CDT, guardar un extracto de fondo, una compra de acciones con su movimiento de
efectivo, generar recurrentes) se hacen **dentro de una sola transacción de BD**: o queda todo o no queda nada.

### 6.3 Iniciar sesión con 2FA

```mermaid
sequenceDiagram
  autonumber
  participant B as Navegador
  participant L as loginAction
  participant T as verifyTwoFactorAction
  participant DB as PostgreSQL

  B->>L: usuario + contraseña
  L->>DB: ¿bloqueado? (LoginAttempt: 5 fallos por usuario / 20 por IP en 15 min)
  L->>L: bcrypt (con hash de relleno si el usuario no existe)
  alt sin 2FA
    L->>DB: crea Session (guarda solo el SHA-256 del token)
    L-->>B: cookie fin_session (httpOnly, Secure, SameSite=Lax) → /resumen
  else con 2FA
    L-->>B: cookie fin_preauth firmada (HMAC, 5 min) → /login/2fa
    B->>T: código TOTP o de recuperación
    T->>DB: verifica (±30 s, anti-replay con totpLastStep) o consume el código de recuperación
    T->>DB: crea Session
    T-->>B: cookie fin_session → /resumen
  end
```

### 6.4 Mensaje al bot de Telegram

```mermaid
sequenceDiagram
  autonumber
  participant TG as Telegram
  participant W as api/telegram/webhook
  participant Bot as telegram/bot.ts (grammY)
  participant S as telegram/service.ts
  participant AI as Claude (opcional)
  participant DB as PostgreSQL

  TG->>W: POST update + X-Telegram-Bot-Api-Secret-Token
  W->>W: compara el secreto en tiempo constante
  W->>Bot: handleWebhookUpdate(update)
  Bot->>DB: ¿chat vinculado? (TelegramLink)
  Bot->>S: draftCardPaymentFromText(texto)
  alt es un pago de tarjeta ("pago tarjeta visa minimo @nomina")
    S->>DB: TelegramDraft (action CARD_PAYMENT)
    Bot-->>TG: "💳 ¿Registro este pago?" + ✅ Pagar / ❌ Cancelar
    TG->>Bot: ✅ Pagar → confirmDraft → payCard (TRANSFER + CardPayment)
    Bot-->>TG: "✅ Pago registrado" + ↩️ Deshacer
  end
  Bot->>S: recordFromText("g 25k almuerzo @nequi")
  alt el parser entiende
    S->>DB: createTransaction(…, source = TELEGRAM)
    Bot-->>TG: "✅ Gasto registrado" + Deshacer / Cambiar categoría
  else no hay monto y hay ANTHROPIC_API_KEY
    S->>AI: messages.parse (salida estructurada)
    S->>DB: TelegramDraft (borrador, 30 min)
    Bot-->>TG: "🤖 Esto fue lo que entendí… ¿Lo guardo?"
  end
  W-->>TG: 200 siempre que el secreto sea válido, para que Telegram no reintente y duplique
```

El pago de tarjeta se detecta **antes** que un gasto ("pagué la tarjeta…" no debe quedar como gasto) y nunca se
registra sin confirmar. En un gasto, `@…` puede ser una cuenta o una tarjeta (nombre, últimos 4 dígitos o franquicia).

### 6.5 Cron diario

```mermaid
sequenceDiagram
  autonumber
  participant C as Vercel Cron
  participant R as api/cron/daily
  participant J as cron/daily.ts
  participant DB as PostgreSQL
  participant TG as Telegram

  C->>R: GET (Authorization: Bearer CRON_SECRET)
  R->>R: 503 sin secreto configurado, 401 si no coincide
  R->>J: runDailyJobs(hoy en Bogotá)
  J->>DB: 1. runDueRecurring: crea lo vencido (idempotente, "reclama" cada regla)
  J->>DB: 2. closeDueStatements: cierra los extractos de tarjetas cuyo corte pasó (≤ 93 días atrás, idempotente)
  J->>DB: 3. CDTs que vencen hoy, en 3 días o ya vencidos
  J->>TG: recordatorio por chat (marca el día antes de enviar: sin duplicados)
  J->>DB: 4. extractos con fecha límite cerca, hoy o vencida sin cubrir el mínimo
  J->>TG: recordatorio de tarjetas (marca cada extracto antes de enviar)
  J->>DB: 5. limpia códigos, borradores y sesiones vencidas e intentos de más de 90 días
  R-->>C: JSON por tarea, 500 si alguna falló (las demás corren igual)
```

## 7. Modelo de datos

### 7.1 El libro contable

```mermaid
erDiagram
  User ||--o{ Institution : tiene
  User ||--o{ Account : tiene
  User ||--o{ Category : tiene
  User ||--o{ Transaction : registra
  Institution |o--o{ Account : agrupa
  Account |o--o{ Account : "cajita dentro de"
  Account ||--o{ Transaction : "origen (accountId)"
  Account |o--o{ Transaction : "destino (counterpartAccountId)"
  Category |o--o{ Transaction : clasifica

  Account {
    string id
    AccountType type "BANK WALLET CASH POCKET CDT FUND BROKERAGE CREDIT_CARD"
    Currency currency "COP USD"
    decimal openingBalance
    date openingDate
    boolean archived
  }
  Transaction {
    date date
    TransactionType type
    decimal amount
    decimal counterpartAmount "si la destino tiene otra moneda"
    TransactionSource source "WEB TELEGRAM SYSTEM"
    string cardId "tarjeta con la que se hizo"
    string note
  }
  Category {
    CategoryKind kind "INCOME EXPENSE"
    string icon
    string_array keywords
  }
```

**Saldo de una cuenta** a una fecha = `openingBalance` (si `openingDate ≤ fecha`) + Σ efecto de sus movimientos. Se calcula
en SQL (`ledgerDeltas`, `monthlyLedgerDeltas` en `modules/accounts/queries.ts`) con la misma regla que el dominio:

| Tipo de movimiento | Efecto en `accountId` | Efecto en `counterpartAccountId` |
|---|---|---|
| `INCOME`, `INVESTMENT_SELL` | + monto | — |
| `EXPENSE`, `TAX`, `FEE`, `INVESTMENT_BUY` | − monto | — |
| `YIELD`, `ADJUSTMENT` | ± monto (con signo: un fondo puede perder) | — |
| `TRANSFER` | − monto | + `counterpartAmount ?? monto` (permite COP → USD) |

La regla está en `modules/transactions/domain/ledger.ts` (`accountDelta` y `SQL_ACCOUNT_DELTA`, que deben coincidir).
Rendimientos, impuestos y comisiones son tipos propios para no inflar los "ingresos" y "gastos" del mes. Una cuenta
`CREDIT_CARD` tiene saldo **negativo** cuando se debe (deuda = −saldo): las compras con la tarjeta son `EXPENSE` sobre
ella y pagarla es una `TRANSFER` hacia ella, así la compra cuenta como gasto una sola vez (D-27).

### 7.2 Productos (detalle 1:1 de una cuenta)

```mermaid
erDiagram
  Account ||--o| PocketDetails : "type = POCKET"
  PocketDetails ||--o{ PocketRate : "historial de tasas"
  Account ||--o| CdtDetails : "type = CDT"
  CdtDetails |o--o| CdtDetails : "renovado en"
  Account ||--o| FundDetails : "type = FUND"
  FundDetails ||--o{ FundSnapshot : extractos
  FundSnapshot |o--o| Transaction : "YIELD que cuadra el extracto"
  Account ||--o{ Trade : "type = BROKERAGE"
  Instrument ||--o{ Trade : opera
  Trade ||--|| Transaction : "movimiento de efectivo"
  Instrument ||--o{ PriceQuote : precios
  User ||--o{ Instrument : sigue
  User ||--o{ ExchangeRate : "TRM USD"
  Account ||--o{ Card : "CREDIT_CARD propia o cuenta que debita"
  Card ||--o{ CardCycle : "fechas de corte (aplica desde)"
  Card ||--o{ CardStatement : extractos
  CardStatement |o--o{ CardPayment : "pagos del extracto"
  CardPayment ||--|| Transaction : "TRANSFER del pago"
  Card |o--o{ Transaction : "cardId"

  CdtDetails {
    decimal principal
    date startDate
    int termDays
    date maturityDate
    decimal rateEa
    decimal withholdingPct
    CdtStatus status "ACTIVE LIQUIDATED"
  }
  FundSnapshot {
    date date
    decimal balance
    decimal rateEa
  }
  Trade {
    TradeType type "BUY SELL DIVIDEND"
    decimal quantity
    decimal price
    decimal fees
  }
  Card {
    CardKind kind "CREDIT DEBIT"
    CardNetwork network "VISA MASTERCARD AMEX OTHER"
    string last4 "opcional, nunca el número completo"
    decimal creditLimit
  }
  CardStatement {
    date closingDate
    date dueDate
    decimal statementBalance
    decimal minimumPayment "del extracto del banco"
    TransactionSource source "SYSTEM o WEB"
  }
  CardPayment {
    CardPaymentKind kind "MINIMUM STATEMENT_TOTAL FULL_BALANCE PARTIAL"
  }
```

Cada producto mueve dinero con movimientos normales del libro, sobre su propia cuenta:

- **Cajita**: aportes y retiros son `TRANSFER`; "Registrar rendimientos" crea un `YIELD`.
- **CDT**: la apertura es una `TRANSFER` (o saldo inicial); la liquidación crea `YIELD` (intereses) y `TAX` (retención)
  sobre el CDT y una `TRANSFER` del saldo a la cuenta destino; el CDT queda `LIQUIDATED` y archivado.
- **Fondo**: cada extracto genera (o ajusta) un `YIELD` por la diferencia con el saldo de la app.
- **Inversiones**: cada `Trade` tiene su `Transaction` (`INVESTMENT_BUY`, `INVESTMENT_SELL` o `YIELD` para dividendos); el
  saldo de la cuenta del broker es el efectivo y las posiciones se valoran aparte con el último precio.
- **Tarjeta de crédito**: compras = `EXPENSE` sobre su cuenta `CREDIT_CARD` (con `cardId`); pago = `TRANSFER` hacia ella
  con su `CardPayment` enlazado al extracto que paga; intereses y cuota de manejo = `FEE`; devolución = `INCOME`
  ("Reembolsos"); avance = `TRANSFER` desde ella. El extracto guarda el saldo al corte y el mínimo del banco; su estado
  (pendiente, mínimo cubierto, pagado, vencido…) se deriva de los pagos. Una **tarjeta de débito** no tiene cuenta propia:
  sus compras son `EXPENSE` sobre la cuenta que debita, con `cardId`.

### 7.3 Lo demás

```mermaid
erDiagram
  User ||--o{ Session : "sesiones (hash del token)"
  User ||--o{ RecoveryCode : "códigos 2FA (hash)"
  User ||--o{ RecurringRule : programa
  RecurringRule }o--|| Account : "en la cuenta"
  RecurringRule |o--o{ Transaction : genera
  User ||--o{ TelegramLink : "chats vinculados"
  User ||--o{ TelegramLinkCode : "códigos de un solo uso"
  User ||--o{ TelegramDraft : "borradores de la IA"
```

`LoginAttempt` (por usuario e IP) no tiene relación: sirve de límite de intentos y auditoría. Todas las tablas del usuario
cuelgan de `User` con `onDelete: Cascade` (las pruebas de integración y E2E lo usan para limpiar).

## 8. Dinero, fechas y monedas

- **Dinero**: `Decimal(18,2)` en la BD; `number` + `round2` en TypeScript (montos personales: la precisión sobra). Las
  sumas grandes se hacen en SQL. Nunca `float` en la BD.
- **Tasas** en porcentaje (`9.25` = 9,25 % E.A.), `Decimal(9,4)`. Fórmulas en `src/lib/finance.ts` y en cada `domain/`.
- **Fechas contables** como texto `YYYY-MM-DD` (columnas `@db.Date`) y "hoy" calculado en `America/Bogota`
  (`src/lib/dates.ts`): Vercel corre en UTC y un gasto de las 9 p. m. del 31 no debe quedar el día 1.
- **Monedas**: cada cuenta tiene la suya. Totales y patrimonio se muestran en COP convirtiendo USD con la TRM vigente a
  la fecha (`modules/fx`), que se registra a mano; si falta, la UI lo avisa.

## 9. Seguridad

Resumen (detalle en D-12 y D-26 del plan; en la Fase 17 tendrá su propio documento):

- **Sin registro público**: los usuarios se crean con `npm run user:create`.
- **Sesión**: token aleatorio en cookie `httpOnly`; en la BD solo su SHA-256; vence a los 14 días **sin usarla** (la BD extiende la vigencia con el uso y `proxy.ts` renueva el vencimiento de la cookie en cada navegación; ver [SECURITY.md](SECURITY.md)); se puede
  cerrar cada sesión desde Configuración.
- **2FA TOTP** con secreto cifrado (AES-256-GCM, `ENCRYPTION_KEY`), anti-replay y códigos de recuperación hasheados.
- **Tres barreras**: `proxy.ts` (¿hay cookie?) → `requireUser()` en el layout, en **cada** Server Action autenticada
  y en las rutas privadas como la exportación CSV (¿sesión válida en BD?) → cada consulta filtra por `userId`.
- **Entradas externas autenticadas**: webhook de Telegram con secreto en encabezado, cron con `Bearer CRON_SECRET`
  (comparaciones en tiempo constante), solo chats vinculados con código de un solo uso.
- **Encabezados HTTP** (`next.config.ts`): CSP con recursos solo del propio sitio (`'self'`; scripts y estilos además con
  `'unsafe-inline'`, que exigen las librerías de UI), `X-Frame-Options: DENY`, HSTS, `nosniff`; `noindex`.
- **Variables de entorno validadas** con Zod de forma perezosa (`src/lib/env.ts`), para que el build no las necesite.
- **Tarjetas** (D-27): solo nombre, franquicia, entidad y últimos 4 dígitos opcionales; nunca el número completo, la
  fecha de vencimiento ni el código de seguridad. Pagar desde Telegram siempre pasa por un borrador con confirmación.

## 10. Pruebas y CI

```mermaid
flowchart BT
  unit["Unitarias (Vitest) · 360<br/>dominio, parser del bot, formatos, esquemas<br/>npm test — sin BD"]
  int["Integración (Vitest) · 74<br/>servicios reales contra Postgres: CDTs, fondos, inversiones, tarjetas, bot, cron<br/>npm run test:integration"]
  e2e["Humo E2E (Playwright) · 2<br/>login → registrar gasto → Movimientos, Resumen, Cuentas<br/>tarjeta → gasto → extracto → pago mínimo<br/>npm run test:e2e"]
  unit --> int --> e2e
```

- Las de integración y E2E crean un **usuario temporal** y lo borran al final, y se niegan a correr si la base no es
  local (`src/test/local-db.ts`).
- `npm run check` = tipos + lint (sin advertencias) + formato (Prettier) + unitarias + build.
- **GitHub Actions** (`.github/workflows/ci.yml`): un trabajo con `check` y otro con Postgres 17 vacío que aplica las
  migraciones y corre integración y E2E.

## 11. Cómo agregar una sección nueva

1. **Datos**: si hacen falta tablas o columnas, cambia `prisma/schema.prisma` y crea la migración
   (`npm run db:migrate -- --name <cambio>`); todo lo del usuario cuelga de `User` con `onDelete: Cascade`.
2. **Dominio**: cálculos puros en `modules/<x>/domain/` con sus pruebas.
3. **Servidor**: `schemas.ts` → `service.ts` (pertenencia por `userId`, `db.$transaction` si escribe varias cosas,
   `UserError` para lo que el usuario debe corregir) y `queries.ts` → `actions.ts` con `authedAction`.
4. **UI**: componentes con `useFormAction`, `Field`, `MoneyInput` y los selects compartidos; montos con `<Amount>`.
5. **Página**: `src/app/(app)/<x>/page.tsx` con `const user = await requireUser()` y las queries; agrégala a `NAV_ITEMS`
   (`src/components/layout/nav-items.ts`).
6. **Calidad**: `npm run check`; si toca dinero en la BD, una prueba de integración; y probar en el navegador.
