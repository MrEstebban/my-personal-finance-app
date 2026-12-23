# Plan de desarrollo — Mis Finanzas (app de finanzas personales)

> **Documento maestro del proyecto.** Describe qué es la app, cómo está construida, por qué se tomaron
> las decisiones de arquitectura, y el plan completo dividido en fases y pasos pequeños para avanzar de
> forma incremental. Está pensado para que tú, otro desarrollador o un agente de IA puedan retomar el
> trabajo sin contexto previo.
>
> **Última evaluación del estado:** 2026-12-13.

---

## Índice

1. [Cómo usar este documento](#1-cómo-usar-este-documento)
2. [Estado actual (resumen ejecutivo)](#2-estado-actual-resumen-ejecutivo)
3. [Qué es la app (requisitos)](#3-qué-es-la-app-requisitos)
4. [Stack tecnológico y versiones](#4-stack-tecnológico-y-versiones)
5. [Entorno local: particularidades importantes](#5-entorno-local-particularidades-importantes)
6. [Decisiones de arquitectura (ADR resumidas)](#6-decisiones-de-arquitectura-adr-resumidas)
7. [Estructura del código y convenciones](#7-estructura-del-código-y-convenciones)
8. [Modelo de datos](#8-modelo-de-datos)
9. [Reglas financieras](#9-reglas-financieras)
10. [Contratos entre módulos](#10-contratos-entre-módulos)
11. [Fases y pasos (con estado)](#11-fases-y-pasos-con-estado)
12. [Riesgos, deudas técnicas y cosas a vigilar](#12-riesgos-deudas-técnicas-y-cosas-a-vigilar)
13. [Backlog futuro (ideas)](#13-backlog-futuro-ideas)
14. [Plantilla para pedirle un paso a un agente de IA](#14-plantilla-para-pedirle-un-paso-a-un-agente-de-ia)

---

## 1. Cómo usar este documento

- Ejecuta **un paso a la vez** (sección 11). Cada paso es pequeño, tiene archivos concretos, criterio de
  aceptación y cómo verificarlo. Al terminar un paso: verifica, haz commit y marca el estado aquí.
- Leyenda de estado:

| Marca | Significado |
|---|---|
| ✅ | Implementado, verificado (tipos + lint + pruebas) y **en un commit** |
| 🟡 | Código escrito y compila (tipos, lint y pruebas unitarias pasan), pero **sin commit y sin probar en el navegador**. Requiere revisión. |
| ⬜ | Pendiente |

- Regla de oro para no sobrecargar una sesión de trabajo (humana o de IA): **un paso = una sesión = un commit**.
  Si un paso se siente grande, divídelo antes de empezar.

---

## 2. Estado actual (resumen ejecutivo)

**Commits existentes** (rama `main`):
- `283f263 feat: base del proyecto, autenticación con 2FA y núcleo contable`
- `1f73b7b feat(telegram): …` — commit hecho por el usuario que guarda **todo el trabajo parcial** (Movimientos,
  componentes de Configuración, Cajitas, CDTs sin UI, Fondos, Inversiones sin consultas ni UI, TRM, bot de
  Telegram sin scripts ni tarjeta de configuración, calendario de Recurrentes) y este plan.
- Commit del paso 0.5.1 (revisión y correcciones de Movimientos y Configuración).

Las piezas 🟡 están en Git pero **no han sido revisadas a fondo ni probadas en el navegador** (las
escribieron sub-agentes que se interrumpieron). Se revisan módulo por módulo en la Fase 0.5.

**Verificación hecha el 2026-12-13 sobre TODO el árbol** (actualizada tras el paso 5.4):

| Chequeo | Resultado |
|---|---|
| `npx tsc --noEmit` (tras `npx next typegen`) | ✅ 0 errores |
| `npx eslint src scripts` | ✅ sin problemas |
| `npx vitest run` | ✅ 15 archivos, 180 pruebas pasan |
| `npm run build` | ✅ pasa (paso 0.5.5) |
| Prueba manual en navegador (`npm run dev`) | 🟡 primer recorrido en 0.5.5 (ver resultado); la ronda completa se hace al terminar las funcionalidades básicas |

> Decisión del usuario (2026-12-13): las pruebas en navegador se hacen **al final de las funcionalidades
> básicas**, siguiendo el recorrido de `docs/DEPLOYMENT.md` (sección 5). Mientras tanto cada paso se verifica
> con tipos, lint y pruebas unitarias.

---

## 3. Qué es la app (requisitos)

App web **personal** (un usuario, preparada para varios), usada principalmente desde el computador y
también desde el navegador del celular, desplegada en **Vercel**. Moneda principal COP, idioma español (Colombia).

Requisitos funcionales (solicitados por el usuario):

1. Registrar **ingresos y gastos** (diarios o mensuales) y visualizarlos.
2. Registrar **cuentas** (Bancolombia, Nu, Tyba, Nequi, Daviplata…) y su saldo.
3. **Cajitas** (estilo Nu) con nombre, ahorro y rentabilidad **E.A. que cambia mes a mes**, para estimar
   de forma realista el saldo.
4. **CDTs** en distintos bancos: monto, banco, inicio, plazo en días, tasa, y otra info relevante. Al
   vencer, el usuario **liquida manualmente con un botón** y elige a dónde va el dinero (cajita o cuenta).
5. **Fondos (FIC)**: seguimiento mensual con saldo total, perfil de riesgo, rentabilidad E.A.,
   rendimientos acumulados, aportes y retiros históricos, comisión anual, historial de transacciones y entidad.
6. **ETFs y acciones** (futuro; el usuario aún no tiene experiencia): registrar y hacer seguimiento.
7. **Tableros** para visualizar y comparar información relevante.
8. **Historial general de movimientos** filtrable por fechas y otros filtros.
9. **Bot de Telegram** para registrar gastos/ingresos enviando un mensaje.
10. **Seguridad**: usuario, contraseña y **2FA con Google Authenticator**.
11. Colores de marca: Principal `#8847BA`, Secundario `#2D2327`, Terciario `#9BB1FF`, Cuaternario `#BFD7FF`.
12. Carpeta `docs/` con `ARCHITECTURE.md`, `DEPLOYMENT.md` y demás documentación.
13. **Tarjetas de crédito y débito** (pedido el 2026-12-15): registrar las tarjetas y los gastos hechos con cada una;
    pagar las de crédito con **pago mínimo, pago total o abono**; definir las **fechas de corte** (y de pago) y
    editarlas cuando se quiera; integrado con todo lo existente, incluido Telegram. Construido en la **Fase 18**
    (18.1–18.10): pantalla Tarjetas, "Pagar con" al registrar, extractos y pagos, Resumen y Tableros, Telegram
    (`@tarjeta`, `/tarjetas`, pagar con confirmación) y recordatorios de pago.
14. **Préstamos entre personas** (pedido el 2026-12-23): llevar lo que le presto a otras personas y lo que me
    prestan, con o sin **interés mensual** (sobre el saldo que queda —por defecto— o sobre el monto inicial),
    pagados **cuando se pueda** (por defecto) o en **cuotas fijas**. Construido en la **Fase 19** (19.1–19.10):
    pantalla Préstamos con su detalle, abonos con el reparto entre intereses y capital, cuotas fijas, "dar por
    perdido" / "me la perdonaron"; Cuentas, Movimientos, patrimonio, Resumen y Tableros; Telegram (`/prestamos`,
    registrar con confirmación) y recordatorios de cobro y de pago. Decisiones en 19.0 (D-31 a D-34 y
    [ADR 0017](adr/0017-prestamos-en-el-libro-contable.md)).

Referencia visual: app con pestañas Resumen / Registrar / Historial / Configuración, KPIs en tarjetas,
dona de gastos por categoría, barras ingresos vs gastos, línea de saldo y metas de ahorro con barra de
progreso. Se usó como inspiración, no como copia.

Decisiones tomadas con el usuario al planear:

| Tema | Decisión |
|---|---|
| Base de datos | **Neon Postgres** (Vercel Marketplace) |
| Bot de Telegram | **Parser de formato simple + IA opcional** (Claude, solo si hay `ANTHROPIC_API_KEY`) |
| Usuarios | **Un solo usuario** creado por script, sin registro público; todo lleva `userId` |
| Precios ETFs/acciones | **Manuales** ahora, con interfaz `PriceProvider` lista para una API |
| Tarjetas | Crédito = cuenta de **deuda** dentro del mismo libro contable; débito = medio de pago de una cuenta. Las 8 preguntas de diseño se respondieron el 2026-12-15 (paso 18.0): D-27 a D-30 y [ADR 0016](adr/0016-tarjetas-en-el-libro-contable.md) |
| Préstamos | Cada préstamo = una cuenta del libro (me deben = activo, debo = pasivo); prestar y abonar son transferencias; interés mensual causado solo, sobre el saldo (por defecto) o el monto prestado, sin intereses sobre intereses; abonos primero a intereses; pago cuando se pueda (por defecto) o en cuotas fijas. Las 10 preguntas se respondieron el 2026-12-23 (paso 19.0): D-31 a D-34 y [ADR 0017](adr/0017-prestamos-en-el-libro-contable.md) |

---

## 4. Stack tecnológico y versiones

| Capa | Tecnología (versión instalada) | Notas |
|---|---|---|
| Runtime | Node.js **24.24.0** (instalado con `fnm`) | `engines.node >= 22` en package.json |
| Framework | **Next.js 16.5.1** (App Router, Turbopack) | `cacheComponents` **desactivado** a propósito |
| UI | React 19.3, **Tailwind CSS 4.3**, **shadcn/ui** (estilo `radix-nova`, base Radix), lucide-react, sonner | componentes en `src/components/ui` |
| Gráficas | **Recharts 3.11** | componentes propios en `src/components/charts` |
| ORM / BD | **Prisma 7.10.1** + `@prisma/adapter-pg` + `pg`; PostgreSQL | Prisma 8 estaba en RC, no se usó |
| Validación | **Zod 4.6** | mismos esquemas en cliente y servidor |
| Auth | Propia: `bcryptjs`, `otplib` 13 (TOTP), `qrcode` | sin NextAuth |
| Bot | **grammY 1.48** | webhook en producción, long-polling en local |
| IA opcional | `@anthropic-ai/sdk`, modelo por defecto `claude-haiku-5-5` (`ANTHROPIC_MODEL`) | |
| Tests | **Vitest 5** | Unitarias (`npm test`, sin BD), integración contra Postgres local (`npm run test:integration`, 15.2) y humo E2E con **Playwright** (`npm run test:e2e`, 15.3) |
| Calidad | ESLint 10 (`eslint-config-next`), Prettier 3 + plugin Tailwind, TypeScript 5 estricto | |
| Utilidades | `date-fns` (instalado, casi no se usa), `next-themes` (modo oscuro), `tsx` (scripts), `dotenv` | |

Dependencias que se instalaron y luego se **retiraron** por no usarse: `react-hook-form`,
`@hookform/resolvers`, `decimal.js` (ver decisiones D-12 y D-7).

---

## 5. Entorno local: particularidades importantes

Estas cosas costaron tiempo descubrirlas; tenlas presentes:

1. **Node no está en el PATH del sistema.** Se instaló con `fnm` (ya existía vía Chocolatey). En Git Bash:
   ```bash
   export PATH="/c/Users/epedrazasolano/AppData/Roaming/fnm/node-versions/v24.24.0/installation:$PATH"
   ```
   (o configura `fnm env` en tu perfil y `fnm use 24`).
2. **Proxy corporativo con certificado propio.** `npm install` funciona, pero otras descargas de Node
   (CLI de shadcn, `prisma dev`, APIs externas) fallan con *self-signed certificate*. Solución:
   anteponer `NODE_OPTIONS=--use-system-ca` (usa el almacén de certificados de Windows).
3. **npm 11 bloquea scripts de instalación** salvo aprobación. Ya están aprobados en `package.json → allowScripts`
   (prisma, @prisma/engines, esbuild). Si cambias de versión de Prisma, vuelve a aprobar
   (`npm install-scripts approve <pkg>`) y ejecuta `npm rebuild <pkg>`.
4. **Base de datos local sin Docker:** `npm run db:dev` (= `prisma dev -n finance`) levanta un Postgres local
   (PGlite) en `localhost:51214` y una BD *shadow* en `51215`. Ambas URLs están en `.env`
   (`DATABASE_URL` y `SHADOW_DATABASE_URL`, base `template1`). `prisma.config.ts` lee `SHADOW_DATABASE_URL`
   para que `prisma migrate dev` funcione. Si el servidor se detiene: `npx prisma dev start finance`.
5. **Usuario de prueba local:** `demo` / `ClaveDePrueba123` (solo en la BD local; nunca en producción).
6. **Prisma bloquea `migrate reset` cuando lo ejecuta una IA** (pide consentimiento explícito del usuario).
   Por eso quedaron **dos migraciones** (`init` y `user_totp_last_step`) en vez de una sola. Es correcto así.
7. **El repo está dentro de OneDrive.** `node_modules` y `.next` generan mucha sincronización. Recomendado:
   mover el repo fuera de OneDrive o excluir esas carpetas de la sincronización. Síntoma visto (2026-12-14):
   `npm run build` falla con `EPERM … unlink '.next\static\…'` porque OneDrive marcó la carpeta como solo lectura;
   solución: `attrib -R .next\* /S /D` y borrar `.next` (se regenera).
8. **`AGENTS.md`** lo genera/actualiza `next dev`: indica que esta versión de Next.js tiene cambios
   incompatibles y que la documentación correcta está en `node_modules/next/dist/docs/`. Consúltala antes
   de usar APIs de Next.
9. **Tipos de rutas:** al crear una página nueva, `PageProps<"/ruta">` falla hasta ejecutar
   `npx next typegen` (o `next dev`/`next build`). No es un error de código.
10. **Prisma 7 no regenera el cliente automáticamente** tras `migrate dev`: ejecuta `npx prisma generate`
    (también corre en `postinstall`). El cliente generado vive en `src/generated/prisma` (ignorado por git).

### Comandos (package.json)

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` / `npm start` | Build y ejecución de producción |
| `npm run vercel-build` | `prisma generate && prisma migrate deploy && next build` (lo usa Vercel) |
| `npm run typecheck` / `npm run lint` / `npm test` | Calidad |
| `npm run db:dev` | Postgres local (Prisma) |
| `npm run db:migrate` / `db:deploy` / `db:studio` | Migraciones / Prisma Studio |
| `npm run user:create -- --username X --name "Y"` | Crea usuario (pide contraseña). Flags: `--reset-password`, `--disable-2fa` |
| `npm run bot:dev` | Bot de Telegram en local por long polling (`-- --drop-pending`, `-- --force`) |
| `npm run telegram:set-webhook` | Registra el webhook y los comandos (`-- --info`, `-- --delete`, `-- --url`, `-- --drop-pending`) |

---

## 6. Decisiones de arquitectura (ADR resumidas)

Cada decisión con su **por qué**. Si vas a cambiar alguna, actualiza esta sección.

**D-1. Monolito modular en Next.js (App Router).** Un solo proyecto con UI + backend (Server Components,
Server Actions, Route Handlers). *Por qué:* uso personal, despliegue trivial en Vercel, sin infraestructura
extra. La modularidad se logra por carpetas de dominio (`src/modules/<dominio>`), no por servicios.

**D-2. `cacheComponents` desactivado.** Next 16 lo trae activo en la plantilla; obliga a envolver toda lectura
de cookies en `<Suspense>` y a razonar sobre `use cache`. *Por qué:* el 100 % de la app es privada y
dinámica (depende de la sesión), así que el beneficio es casi nulo y la complejidad alta. Todas las páginas
son dinámicas y siempre muestran datos frescos.

**D-3. `src/proxy.ts` (antes "middleware") solo revisa que exista la cookie de sesión**; la validación real
contra BD la hace `requireUser()` en el layout privado y en **cada** Server Action / Route Handler
(defensa en profundidad). Rutas públicas: `/login`, `/api/telegram`, `/api/cron`, manifest.

**D-4. Prisma 7 con `@prisma/adapter-pg`** (no `adapter-neon`). *Por qué:* el mismo adaptador sirve para
Postgres local y para Neon (cadena de conexión *pooled*), un solo camino de código.

**D-5. Libro contable unificado (decisión central del modelo).** *Todo lo que guarda dinero es una
`Account`* con un `type` (`BANK`, `WALLET`, `CASH`, `POCKET`, `CDT`, `FUND`, `BROKERAGE`), con tablas de
detalle 1:1 (`PocketDetails`, `CdtDetails`, `FundDetails`). *Todo movimiento de dinero es una `Transaction`.*
*Por qué:* el historial general, los saldos, las transferencias (p. ej. liquidar un CDT hacia una cajita)
y el patrimonio funcionan igual para todos los productos, sin casos especiales.

**D-6. Saldos calculados, no almacenados.** Saldo = `openingBalance` (si `openingDate ≤ fecha`) + suma de
efectos de movimientos, agregada **en SQL** (`ledgerDeltas`, `monthlyLedgerDeltas` en
`src/modules/accounts/queries.ts`). *Por qué:* nunca hay saldos desincronizados; editar o borrar un
movimiento corrige todo automáticamente. "Cuadrar saldo" crea un `ADJUSTMENT` por la diferencia.

**D-7. Dinero como `Decimal(18,2)` en BD y `number` en TypeScript.** Las sumas grandes se hacen en SQL
(exactas); en el dominio se usa `number` y `round2`. *Por qué:* para montos personales (< 10^13) la
precisión de double sobra y evita la fricción de `decimal.js` en toda la UI.

**D-8. Convención de signos.** `amount` siempre positivo, excepto en `YIELD` y `ADJUSTMENT` (con signo,
p. ej. un fondo puede tener rendimiento negativo). Efecto por tipo: `INCOME`, `INVESTMENT_SELL` suman;
`EXPENSE`, `TAX`, `FEE`, `INVESTMENT_BUY` restan; `TRANSFER` resta en origen y suma
`counterpartAmount ?? amount` en destino (soporta COP→USD). Implementado en
`src/modules/transactions/domain/ledger.ts` (`accountDelta`, `SQL_ACCOUNT_DELTA` — mantener sincronizados).

**D-9. Rendimientos (`YIELD`) e impuestos/comisiones separados de ingresos/gastos** para no inflar el
"ingreso del mes". Los movimientos automáticos usan `source = SYSTEM` (los del bot `TELEGRAM`, los manuales `WEB`).

**D-10. Fechas contables como strings ISO `YYYY-MM-DD`** (columnas `@db.Date`) y "hoy" calculado en
`America/Bogota` (`src/lib/dates.ts`). *Por qué:* Vercel corre en UTC; un gasto a las 9 p. m. del 31 no debe
quedar el día 1. Conversión en el borde: `toDbDate` / `fromDbDate` (medianoche UTC).

**D-11. Tasas guardadas en porcentaje** (`9.25` = 9,25 % E.A.), `Decimal(9,4)`. Fórmulas en `src/lib/finance.ts`.

**D-12. Autenticación propia (sin NextAuth).**
- Contraseña con bcrypt (costo 12); comparación con hash de relleno si el usuario no existe (no revela usuarios por tiempo).
- Sesión: token aleatorio en cookie `fin_session` (`httpOnly`, `Secure` en prod, `SameSite=Lax`), guardado
  **hasheado (SHA-256)** en la tabla `Session`; expira a los 14 días **sin uso** (la BD extiende `expiresAt` y `proxy.ts` renueva la cookie en cada navegación `GET`;
  corregido el 2026-12-15: antes la cookie no se renovaba); revocable.
- 2FA TOTP: secreto cifrado con **AES-256-GCM** (`ENCRYPTION_KEY`), tolerancia ±30 s, **anti-replay** con
  `totpLastStep`; 10 códigos de recuperación `XXXX-XXXX` guardados como hash.
- Paso intermedio del login: cookie `fin_preauth` firmada con HMAC (`SESSION_SECRET`), 5 minutos.
- Límite de intentos persistido en BD (`LoginAttempt`): 5 fallos por usuario o 20 por IP en 15 min (en
  serverless un contador en memoria no sirve). Los intentos quedan como auditoría.
- Sin registro público: usuarios por `npm run user:create`.
- *Por qué propia:* control total del flujo 2FA y cero dependencias de terceros para algo tan sensible.

**D-13. Server Actions con un envoltorio único `authedAction(schema, handler)`** (`src/lib/action.ts`):
valida sesión → valida Zod → ejecuta → convierte errores en `ActionResult` → `revalidatePath("/", "layout")`.
Errores esperados se lanzan como `UserError` (mensaje mostrable). *Por qué revalidar todo:* app personal;
consistencia por encima de micro-optimizar caché.

**D-14. Formularios con el hook propio `useFormAction`** (`src/hooks/use-form-action.ts`) en vez de
react-hook-form: estado local + validación inmediata con **el mismo esquema Zod del servidor** + llamada a la
acción + toasts. Envía los valores crudos y el servidor vuelve a validar/transformar.
*Por qué:* las uniones discriminadas y `z.coerce` de Zod 4 son incómodas con RHF; esto es más simple y uniforme.

**D-15. Separación de archivos por entorno.** `schemas.ts` (cliente+servidor, sin `server-only`),
`service.ts`/`queries.ts` (`import "server-only"`), `actions.ts` (`"use server"`), `domain/*.ts` (funciones
puras, sin BD, con pruebas). Los componentes cliente solo importan tipos (`import type`) de archivos server-only.

**D-16. Scripts con `tsx --conditions=react-server`** para que los módulos con `import "server-only"`
se puedan importar fuera de Next. En Vitest, `server-only` se reemplaza por un stub (`vitest.config.mts`).

**D-17. Sistema visual.** Tokens en CSS variables (`src/app/globals.css`) mapeados a la paleta de marca;
modo claro y oscuro (en oscuro, la superficie de tarjetas es el secundario `#2D2327`). Paleta de **gráficas
validada para daltonismo** con la skill *dataviz*: 6 colores en orden fijo
(`#8847BA, #1BAF7A, #EB6834, #2A78D6, #EDA100, #E87BA4`; variantes oscuras en el CSS) + gris "Otros";
nunca ciclar colores, máximo 6 categorías + "Otros" (`topWithOther`). Reglas: un solo eje Y (nunca doble eje),
barras ≤ 24 px con punta redondeada, líneas de 2 px, rejilla sólida tenue, tooltip en toda gráfica,
leyenda solo con 2+ series, texto nunca en color de serie, montos con signo además de color (verde/rojo).
Ingreso vs gasto en gráficas = morado vs naranja (seguros para daltonismo), no verde vs rojo.

**D-18. Navegación responsive.** Escritorio: barra lateral oscura (secundario). Celular: barra inferior
(Resumen, Movimientos, Cajitas, "Más") + botón flotante "+" para registrar. El registro rápido es un
diálogo disponible en toda la app (`QuickAdd`).

**D-19. Filtros del historial en la URL** (`?from=&to=&types=&accounts=…`): se pueden recargar, compartir y
exportar exactamente lo que se ve. CSV con `;` y BOM UTF-8 (Excel en español) y protección contra
inyección de fórmulas.

**D-20. CDTs.** Interés bruto = `principal × ((1+EA)^(días/365) − 1)`; retención en la fuente 4 % por defecto
(editable). **Liquidación manual**: en una transacción de BD se registran `YIELD` (+bruto) y `TAX`
(−retención) **sobre la cuenta del CDT** (así el rendimiento queda atribuido al CDT) y luego una
`TRANSFER` del saldo completo hacia la cuenta/cajita destino; el CDT queda `LIQUIDATED` y archivado.
Se puede revertir y renovar.

**D-21. Cajitas.** Historial de tasas (`PocketRate`: vigente = mayor `effectiveFrom ≤ día`). Saldo
estimado = saldo registrado + interés compuesto **diario** calculado día a día con la tasa vigente cada día,
desde el último `YIELD` registrado. "Registrar rendimientos" se pre-llena con el estimado y el usuario lo
corrige con el valor real del banco.

**D-22. Fondos (FIC).** Cada extracto mensual es un `FundSnapshot`; al guardarlo se crea un `YIELD`
(con signo) por la diferencia entre el saldo del extracto y el saldo contable a esa fecha. Así el libro
siempre cuadra con el extracto y los rendimientos aparecen en el historial.

**D-23. Inversiones.** Cuenta `BROKERAGE` = efectivo en el broker (ledger). Cada `Trade` tiene una
`Transaction` enlazada (`INVESTMENT_BUY` = qty×precio+comisión; `INVESTMENT_SELL` = qty×precio−comisión;
dividendo = `YIELD`). Posiciones y costo promedio ponderado se calculan desde los trades. Valor de mercado
con el último `PriceQuote` ≤ fecha. Precios y TRM (`ExchangeRate`) **manuales**; `PriceProvider` permite
conectar una API después. Patrimonio en COP usa la TRM vigente.

**D-24. Bot de Telegram.** Parser determinista primero (gratis, predecible); IA solo como respaldo y
**nunca guarda sin confirmación** (borrador `TelegramDraft` + botones). Solo chats vinculados con código de
un solo uso (`/vincular CODIGO`). Webhook verificado con `X-Telegram-Bot-Api-Secret-Token`. Usa el mismo
`createTransaction` que la web (mismas reglas en todos los canales).

**D-25. Tareas programadas** con un único cron diario de Vercel (`/api/cron/daily`, 11:00 UTC = 6:00 a. m.
Bogotá) protegido con `CRON_SECRET`: genera recurrentes y envía recordatorios de CDTs por Telegram.
(Vercel Hobby permite crons diarios.)

**D-26. Seguridad HTTP.** Encabezados en `next.config.ts`: CSP (`'unsafe-inline'` necesario por
next-themes/Recharts; `'unsafe-eval'` solo en desarrollo), `X-Frame-Options: DENY`, HSTS, `nosniff`,
`Referrer-Policy`, `Permissions-Policy`. `robots: noindex`.

**D-27. Tarjetas en el libro contable** (Fase 18, [ADR 0016](adr/0016-tarjetas-en-el-libro-contable.md)). La tarjeta de
**crédito** es una cuenta `CREDIT_CARD` (saldo negativo = deuda; la deuda previa entra como saldo inicial negativo) con
una ficha `Card` (nombre, franquicia, entidad, cupo, últimos 4 dígitos opcionales). La de **débito** es una ficha
`Card` enlazada a una cuenta de banco o billetera; los gastos salen de esa cuenta y guardan `Transaction.cardId`.
Compra con crédito = `EXPENSE` sobre la tarjeta **en la fecha de la compra**; pago = `TRANSFER` hacia la tarjeta (no es
gasto: sin doble conteo); devolución = `INCOME` ("Reembolsos"); avance = `TRANSFER` desde la tarjeta; compra en dólares
= `EXPENSE` por el **valor en pesos** que cobra el banco (cupo en USD al backlog). Nunca se guardan el número completo,
la fecha de vencimiento del plástico ni el CVV.

**D-28. Ciclo de facturación con historial.** `CardCycle` (como `PocketRate`): día de corte 1–31 (en meses cortos, el
último día) y fecha límite como **día fijo del mes o N días después del corte** (se permiten las dos), con "aplica
desde". Editar las fechas solo afecta al extracto abierto y a los siguientes, nunca a los cerrados. *Al implementar
(18.2–18.3):* cada regla genera los cortes desde su "aplica desde" hasta la siguiente (en el mes del cambio puede haber
dos cortes); el periodo va del día siguiente al corte anterior hasta el corte inclusive; una regla no puede aplicar
antes del inicio de la tarjeta ni en o antes de un extracto ya cerrado, y no se borran la primera ni la única.

**D-29. Extractos y pagos.** `CardStatement` por periodo: el **cron diario lo crea al pasar el corte** con el saldo
calculado (idempotente, recupera cortes perdidos) y el usuario lo **edita a mano** con los datos del banco. El **pago
mínimo se copia del extracto del banco** (la app no lo calcula). Pagos con tipo (`CardPayment`: `MINIMUM`,
`STATEMENT_TOTAL`, `FULL_BALANCE`, `PARTIAL`) enlazados al extracto; el estado (pendiente, mínimo cubierto, parcial,
pagado, vencido) se deriva, no se guarda. Desde Telegram se paga **siempre con borrador y confirmación** (como la IA, D-24),
y los recordatorios de pago siguen el esquema idempotente de los de CDT (D-25). *Al implementar (18.4–18.9):* el
extracto se cierra desde el **día siguiente** al corte (ese día el periodo sigue abierto); el cron mira hasta 93 días
atrás, recalcula los automáticos (`SYSTEM`) y no toca los copiados del banco (`WEB`); mientras el último corte no se
cierra, la app muestra su extracto **estimado**. Un pago se enlaza al último extracto cerrado antes de su fecha mientras
le falte algo, valida la deuda **a la fecha del pago**, y una transferencia hacia la tarjeta hecha desde Movimientos
también cuenta como abono (`syncCardPayment`). Recordatorios: N días antes (por defecto 3, configurable o
apagado en Preferencias), el mismo día y uno al vencer sin cubrir el mínimo, con `CardStatement.lastReminderOn`.

**D-30. Intereses y cuota de manejo** de la tarjeta son `FEE`: **gasto financiero aparte** de "Gastos del mes" (como
D-9) y **visibles en Tableros**. Las compras diferidas a cuotas quedan fuera del alcance inicial (paso opcional 18.13;
se hizo: sus intereses también son `FEE`, causados solos el día de cada corte).
*Al implementar (18.7):* en el patrimonio las tarjetas son **pasivos** (restan del total, se reportan en `liabilities` y
no achican la entidad en la distribución); el reporte de Tableros suma intereses, cuota de manejo y otros cargos juntos
(la app no guarda cuál es cuál).

**D-31. Préstamos entre personas dentro del libro contable** (ADR 0017). Cada préstamo es una cuenta de tipo
`LOAN_RECEIVABLE` (*me deben*: activo) o `LOAN_PAYABLE` (*debo*: pasivo, saldo **negativo**, en `LIABILITY_TYPES` como
las tarjetas), con una ficha `LoanDetails` (persona y condiciones). Prestar, recibir dinero prestado y abonar son
`TRANSFER` (no son gasto ni ingreso); un préstamo que ya existía entra con su saldo inicial. Solo en pesos (dólares al
backlog). *Al implementar (19.1–19.5):* el nombre por defecto es "Préstamo a …" / "Deuda con …"; el dinero sale o llega
a una cuenta de banco, billetera, efectivo o cajita, activa y en pesos; los selectores solo ofrecen préstamos en
Movimientos y Registrar (como origen o destino de una transferencia, que cuenta como prestar o abonar) y un ingreso o
gasto sobre un préstamo se rechaza; en el patrimonio, lo que me deben tiene su propio grupo ("Préstamos que me deben")
en la distribución por entidad y lo que debo es pasivo (como las tarjetas).

**D-32. Intereses de los préstamos.** Tasa **mensual** en % (0 = sin interés), causada **sola** cada mes en el día
pactado, **sobre el capital pendiente** (por defecto) o **sobre el monto prestado**, con el capital **al inicio del
periodo** (un abono o desembolso cuenta desde el mes siguiente) y **nunca sobre intereses atrasados**. Me deben →
`YIELD`; debo → `FEE`: los dos aparte de "Ingresos/Gastos del mes" (D-9, D-30), `source = SYSTEM`. Un registro por
préstamo y periodo (`LoanInterestCharge`, como `CardInstallmentCharge`) evita duplicarlos; un movimiento o cambio con
fecha anterior recalcula los causados desde esa fecha. *Al implementar (19.2, 19.3 y 19.8):* el día de los intereses
es, por defecto, el del préstamo (o el de la primera cuota) y el primer periodo dura al menos 15 días
(`firstInterestDate`); los periodos cerrados se causan al crear el préstamo, con cada operación sobre él y con el cron
diario (`accrueDueLoanInterest`, que recupera los días en que no corrió); mientras tanto, las pantallas los proyectan
("Por registrar"). Cambiar las condiciones recalcula desde el inicio (la tasa no tiene historial). *Corregido en
19.10:* si el préstamo queda en 0 antes del día de causación (saldado, dado por perdido o perdonado a mitad del
periodo), ese periodo ya no causa intereses; antes los causaba y el préstamo volvía a "Al día" con saldo.

**D-33. Abonos y forma de pago.** Cada abono paga **primero los intereses pendientes** y luego el capital (art. 1653
del Código Civil); el reparto, el capital pendiente y el estado (al día, atrasado, saldado) se derivan de los
movimientos. Forma de pago **cuando se pueda** (por defecto, con fecha esperada opcional) o **cuotas fijas** (base
saldo: cuota fija por el sistema francés, la tabla de 18.13; base monto prestado: capital / n + tasa × monto), con el
estado de cada cuota derivado. Si no se va a pagar: **"Dar por perdido"** (me deben) = `EXPENSE` en "Préstamos
incobrables"; **"Me la perdonaron"** (debo) = `INCOME` en "Deudas perdonadas"; en los dos el saldo queda en 0.
*Al implementar (19.2–19.4):* un abono no puede superar lo que se debía en su fecha; el cierre usa lo que se debía ese
día (con los intereses causados hasta entonces) y se puede deshacer ("Deshacer cierre"); lo abonado cubre las cuotas
en orden (Pagada, Parcial, Pendiente, Vencida desde el día siguiente); archivar exige saldo 0 y eliminar, que no haya
abonos ni más movimientos.

**D-34. Préstamos en Telegram y recordatorios.** `/prestamos` para consultar, y abonos y préstamos nuevos desde el chat
**siempre con borrador y confirmación** (como los pagos de tarjeta, D-29), con "↩️ Deshacer". Recordatorios de
**cobro** (me deben) y de **pago** (debo) antes de una cuota o fecha esperada y al atrasarse, configurables o apagados
en Preferencias, con el esquema idempotente de D-25 (marca por préstamo antes de enviar). *Al implementar (19.7–19.8):*
frases `juan me pagó 200k @nequi`, `le pagué a mamá 300k`, `le presté 500k a juan` y `mamá me prestó 1M al 2%`; la
persona se busca solo entre los préstamos de ese lado (una pista con más palabras es otra persona: "Juan Pablo" no es
"Juan"; desde 19.10 cada palabra escrita debe estar en el nombre); un abono que hago a alguien sin préstamo sigue
el camino normal de gastos, pero el dinero que llega de alguien sin préstamo responde con un error (no se adivina);
prestar más por el chat no
cambia la tasa; `/deshacer` borra el préstamo entero si era nuevo. La IA solo recibe los nombres de las personas.
Recordatorios: N días antes de la próxima cuota o fecha acordada (por defecto 3, `User.loanReminderDays`), el mismo
día y uno por cada fecha vencida nueva, en un solo mensaje por usuario (`LoanDetails.lastReminderOn`).

---

## 7. Estructura del código y convenciones

La estructura de carpetas, las capas, los módulos y sus dependencias, el flujo de una request y el modelo de datos con
diagramas están en **[ARCHITECTURE.md](ARCHITECTURE.md)** (se mantiene allí para no tener dos versiones).

**Receta para agregar un módulo/sección nueva:**
1. Si necesita datos nuevos: cambia `prisma/schema.prisma` → `npm run db:migrate -- --name <cambio>` (ya corre
   `prisma generate`).
2. Lógica pura en `modules/x/domain/` con pruebas.
3. `schemas.ts` → `service.ts`/`queries.ts` → `actions.ts` con `authedAction`.
4. Componentes cliente con `useFormAction` + `Field`/`MoneyInput`/selects.
5. Página en `src/app/(app)/x/page.tsx`: `const user = await requireUser();` + queries + componentes.
6. Agregar a `NAV_ITEMS` en `src/components/layout/nav-items.ts`.
7. `npx next typegen && npm run typecheck && npm run lint && npm test`, probar en navegador, commit.

**Convenciones:** UI en español (Colombia); identificadores en inglés; comentarios cortos en español;
`formatMoney` / `<Amount>` para montos (con `signed` para ±); `formatDate` para fechas; nunca `float` en BD
para dinero; toda consulta filtra por `userId`; errores para el usuario con `UserError`.

---

## 8. Modelo de datos

Fuente de verdad: `prisma/schema.prisma` (está comentado). Resumen:

| Grupo | Tablas |
|---|---|
| Autenticación | `User` (username, passwordHash, totpSecretEnc, totpEnabled, totpLastStep, defaultAccountId, cardReminderDays, loanReminderDays), `Session`, `RecoveryCode`, `LoginAttempt` |
| Núcleo contable | `Institution`, `Account` (type, currency, openingBalance, openingDate, parentAccountId, archived), `Category` (kind, icon, color, keywords[]), `Transaction` (date, type, amount, accountId, counterpartAccountId, counterpartAmount, categoryId, cardId, note, source, recurringRuleId) |
| Cajitas | `PocketDetails` (goalAmount, goalDate), `PocketRate` (effectiveFrom, rateEa) |
| CDTs | `CdtDetails` (principal, startDate, termDays, maturityDate, rateEa, interestPayment, withholdingPct, certificateNumber, autoRenew, status, liquidatedAt, renewedToId) |
| Fondos | `FundDetails` (fundName, riskProfile, annualFeePct), `FundSnapshot` (date, balance, rateEa, accumulatedReturns, totalContributions, totalWithdrawals, yieldTransactionId) |
| Inversiones | `Instrument` (ticker, kind, currency), `Trade` (type, qty, price, fees, transactionId), `PriceQuote`, `ExchangeRate` |
| Recurrentes | `RecurringRule` (type, amount, accountId, categoryId, frequency, nextDate, endDate, active) |
| Telegram | `TelegramLink` (chatId), `TelegramLinkCode` (código temporal), `TelegramDraft` (borrador IA) |
| Tarjetas (Fase 18) | `Card` (kind, name, network, last4, accountId, creditLimit), `CardCycle` (effectiveFrom, closingDay, dueDay o dueDaysAfterClosing), `CardStatement` (periodStart, closingDate, dueDate, statementBalance, minimumPayment, source, lastReminderOn), `CardPayment` (transactionId, statementId, kind), `CardInstallmentPlan` y `CardInstallmentCharge` (compras a cuotas, 18.13); `Transaction.cardId`; `AccountType.CREDIT_CARD`; `User.cardReminderDays` |
| Préstamos (Fase 19) | `LoanDetails` (accountId, counterparty, startDate, monthlyRate, interestBase, interestDay, repayment, installments, firstDueDate, expectedPayoffDate, writtenOffAt, writeOffTransactionId, lastReminderOn), `LoanInterestCharge` (accountId, periodEnd, transactionId; único por préstamo y periodo); `AccountType.LOAN_RECEIVABLE` (activo) y `LOAN_PAYABLE` (pasivo); `User.loanReminderDays` |

Migraciones existentes: `20261213043549_init`, `20261213044520_user_totp_last_step`,
`20261215163834_telegram_cdt_reminder_day`, `20261215213507_cards`, `20261216202951_card_reminder_days`,
`20261216214952_card_installments` (Fase 18) y `20261223201904_loans` (Fase 19). Detalle de cada tabla en
[DATA_MODEL.md](DATA_MODEL.md), incluidas las de tarjetas y préstamos.
Datos por defecto al crear usuario (`src/modules/onboarding/defaults.ts`): 10 entidades colombianas y 24
categorías (16 de gasto, 8 de ingreso) con palabras clave para el bot.

---

## 9. Reglas financieras

| Concepto | Fórmula / regla | Dónde |
|---|---|---|
| Tasa diaria | `(1+EA)^(1/365) − 1` | `lib/finance.ts` |
| Interés compuesto | `P × ((1+EA)^(días/365) − 1)` | `lib/finance.ts` |
| E.A. implícita | `(fin/inicio)^(365/días) − 1` | `lib/finance.ts` |
| Cajita estimada | día a día: `(saldo + interés acumulado) × tasa diaria vigente` | `modules/pockets/domain/estimate.ts` |
| CDT | bruto, retención (4 % por defecto), neto, vencimiento, causado a la fecha | `modules/cdts/domain/cdt.ts` |
| Fondo | rendimiento de snapshot = saldo extracto − saldo contable | `modules/funds/domain/fund-math.ts` |
| Posiciones | costo promedio ponderado; ventas reducen a costo promedio; G/P realizada y no realizada | `modules/investments/domain/positions.ts` |
| TRM | conversión a COP con la última tasa ≤ fecha | `modules/fx/domain/convert.ts` |
| Ciclo de tarjeta | corte del mes (29–31 → último día), fecha límite (día fijo o N días después), historial "aplica desde", periodo = día siguiente al corte anterior … corte | `modules/cards/domain/cycle.ts` |
| Deuda y cupo | deuda = −saldo de la cuenta `CREDIT_CARD`; disponible = cupo − deuda (+ saldo a favor); % usado | `modules/cards/domain/statement.ts` |
| Extracto y pagos | saldo facturado = deuda al corte; mínimo del banco; montos de mínimo / total del extracto / total de la deuda (nunca más que la deuda); estado derivado de los pagos | `modules/cards/domain/statement.ts`, `modules/cards/statements.ts` |
| Recordatorios de tarjeta | N días antes, el mismo día y al vencer sin cubrir el mínimo (una vez cada uno) | `modules/cards/domain/reminders.ts` |
| Patrimonio con tarjetas | las de crédito son pasivo: restan del total, fuera de la distribución por entidad | `modules/dashboard/domain/net-worth.ts` |
| Interés de un préstamo | cada mes, el día pactado: tasa mensual × capital al inicio del periodo (sobre el saldo) o × monto prestado; nunca sobre intereses; primer periodo ≥ 15 días | `modules/loans/domain/interest.ts` |
| Abono a un préstamo | primero a los intereses pendientes y luego al capital; no más de lo que se debía en esa fecha | `modules/loans/domain/loan.ts` |
| Cuotas de un préstamo | sobre el saldo: cuota fija (sistema francés); sobre el monto prestado: capital / n + tasa × monto; estado de cada cuota según lo abonado | `modules/loans/domain/installments.ts`, `lib/amortization.ts` |
| Recordatorios de préstamo | N días antes de la próxima cuota o fecha acordada, el mismo día y una vez por cada fecha vencida nueva | `modules/loans/domain/reminders.ts` |
| Patrimonio con préstamos | me deben = activo (grupo "Préstamos que me deben"); debo = pasivo; E.A. de un préstamo con interés = `(1 + tasa mensual)^12 − 1` | `modules/dashboard/domain/net-worth.ts`, `lib/finance.ts` |

Ejemplo verificado en pruebas: CDT de $10.000.000 a 90 días al 12 % E.A. → interés bruto ≈ $283.381,57. Fórmulas y
ejemplos de tarjetas y préstamos en [FINANCIAL_CALCULATIONS.md](FINANCIAL_CALCULATIONS.md).

---

## 10. Contratos entre módulos

Funciones que otros módulos (sobre todo Resumen/Tableros) deben consumir. **Mantener nombres y formas.**

| Módulo | Función | Estado |
|---|---|---|
| accounts | `listAccounts(userId, {types?, includeArchived?, asOf?})`, `ledgerDeltas(userId, asOf)`, `monthlyLedgerDeltas(userId)`, `accountBalanceAsOf(client, accountId, asOf)` (dentro de una transacción de BD), `listAccountOptions(userId, {includeLoans?})` (sin préstamos salvo en Movimientos y Registrar), `getAccount` | ✅ |
| accounts/service | `assertOwnedAccount(client, userId, accountId, allowedTypes?)`, `assertOwnedInstitution` | ✅ |
| transactions | `createTransaction(userId, input, {source?, recurringRuleId?})` (ingreso/gasto con `cardId` opcional, validado o deducido de la cuenta de una tarjeta de crédito), `updateTransaction`, `deleteTransaction`, `listTransactions(userId, filters)`, `exportTransactions`, `listRecentTransactions`, `listAccountTransactions`, `getTransaction` | ✅ |
| categories | `listCategories`, `listCategoryOptions` | ✅ |
| institutions | `listInstitutions` | ✅ |
| pockets | `getPocketsOverview(userId)` → `{ pockets[{id,name,institution,balance,estimatedBalance,accruedYield,rateEa,goalAmount,goalDate,progressPct}], totalBalance, totalEstimated }`, `listPockets`, `getPocketDetail` | ✅ |
| cdts | `listUpcomingMaturities(userId, withinDays=60)`, `getCdtsOverview(userId)` → `{activeCount,totalPrincipal,expectedNetInterest,accruedInterest}`, `listCdts` | ✅ |
| funds | `getFundsOverview(userId)` → `{ funds[{id,name,institution,balance,rateEa,lastSnapshotDate,yieldLast30d}], totalBalance }`, `listFunds`, `getFundDetail` | ✅ |
| investments | `listInstruments(userId)` → `[{id,ticker,name,kind,currency,exchange,lastQuote,tradeCount}]`; `getPositionsValueByAccount(userId, asOf?)` → `Map<accountId, valor>`; `getPositionsValueSeries(userId, monthEnds[])` → `Map<fecha, Map<accountId, valor>>`; `getPortfolio(userId)` → `{accounts[{id,name,currency,cash,open[],closed[],totals,totalValue,totalValueCop}], totalsCop, usdRate, missingRate, recentTrades[]}`. Valores en la moneda de la cuenta (sin efectivo en ByAccount/Series) | ✅ |
| fx | `getRateAsOf(userId, currency, date?)`, `listRates`, `listRecentRates` | ✅ |
| telegram | `listTelegramLinks`, `isTelegramBotConfigured`, `getTelegramBotUsername`, `sendCdtReminders`, `sendCardReminders`, `sendLoanReminders`, `handleWebhookUpdate`; para el bot: `recordFromText`, `draftCardPaymentFromText`, `draftLoanFromText`, `confirmDraft`, `undoLastTelegramTransaction`, `undoTelegramLoanMovement`, `getChatCards`, `getChatLoans` | ✅ |
| dashboard | `getMonthlyCashflow(userId, {end?, count?})` → `{months[{month,income,expense,net,savingsRate}], missingRate}`; `getMonthSummary(userId, month?)` → `{current, previous, missingRate}`; `getExpensesByCategory(userId, month?)` → `{items[{categoryId,name,color,icon,total,pct}], total, missingRate}`; `getNetWorth(userId)` → `{total, assets, liabilities, byType[], byInstitution[], missingRate, usdRate, cdtAccruedInterest}` (tarjetas de crédito como pasivo, fuera de `byInstitution`); `getNetWorthHistory(userId, {end?, count?})` → `{points[{month,date,total,byType,missingRate}], missingRate}`; `getCardsReport(userId, {from, to})` → `{hasCards, hasCreditCards, series[{key,name,colorIndex}], creditSeries, spend[], fees[], debt[], totals{spend,fees,debtNow}, missingRate}`; `getLoansReport(userId, {from, to})` → `{hasLoans, hasReceivable, hasPayable, interest[], owed[], totals{earned,paid,receivableNow,payableNow}}`; `getNetWorth` también trae los préstamos (me deben como activo con su grupo, debo como pasivo) | ✅ |
| recurring | `nextOccurrence`, `dueOccurrences`, `upcomingDates`, `planRun` (dominio); `listRecurringRules(userId)`, `runDueRecurring({userId?, today?})` → `{rules, created, skipped, paused, finished, errors}` | ✅ |
| cards | `listCards(userId, {includeArchived?})`, `getCardDetail(userId, cardId)`; `getCardsOverview(userId)` → `{cards[{id,name,last4,network,institution,debt,creditLimit,available,usedPct,currentPeriod,pendingStatement (cerrado o estimado)}], totalDebt, totalLimit, nextPayment{cardId,name,dueDate,amount,isMinimum,status}, overdueCount}`; `paymentPreview`, `nextCardPayment` (`cards/preview.ts`); `closeStatement(userId, cardId, closingDate)` (idempotente), `recordStatement(userId, input)` (datos del banco), `payCard(userId, input, {source?})` → `{id, amount, statementId, warning}`, `undoCardPayment(userId, transactionId)`, `syncCardPayment(tx, userId, transactionId)` (lo llama `transactions/service`); `listCardOptions(userId, {includeArchived?})` (selectores), `adjustCardDebt`; `closeDueStatements({userId?, today?})` → `{cards, created, recalculated, errors}` (cron); `getCardReminderDays`, `setCardReminderDays`; dominio: `suggestedPaymentAmount`, `checkPayment`, `statementState`, `cardReminderKind` | ✅ (18.4–18.9) |
| loans | `listLoans(userId, {includeArchived?})` → `LoanSummary[]` (`owed`, `principal`, `pendingInterest`, `status`, `nextDue`, `overdueInstallments`…), `getLoanDetail(userId, loanId)` (periodos de interés, cuotas, reparto de abonos, saldo por mes, movimientos), `getLoansOverview(userId)` / `summarizeLoans(loans)` → `{receivable{total,count}, payable{total,count}, nextCollection, nextPayment, overdueCount}`; `createLoan(userId, input, {source?})` → `{id, transactionId}`, `updateLoan`, `lendMore(…, {source?})`, `recordLoanPayment(…, {source?})` → `{id, toInterest, toPrincipal}`, `writeOffLoan` → `{id, amount}`, `undoLoanWriteOff`, `setLoanArchived`, `deleteLoan`; `syncLoansAfterMovement(tx, userId, accountIds, from, today)` (lo llama `transactions/service`); `accrueDueLoanInterest({userId?, today?})` → `{loans, created, errors}` (cron); `listLoanReminderCandidates`, `getLoanReminderDays`, `setLoanReminderDays`; dominio: `splitPayment`, `checkLoanPayment`, `projectLoan`, `loanInstallmentSchedule`, `loanDueDates`, `loanReminderKind` | ✅ (19.2–19.8) |

---

## 11. Fases y pasos (con estado)

Formato de cada paso: **qué** · archivos · criterio de aceptación · verificación.
Verificación estándar (en todos los pasos): `npx next typegen && npm run typecheck && npm run lint && npm test`.

### Fase 0 — Entorno y scaffold ✅

| Paso | Descripción | Estado |
|---|---|---|
| 0.1 | Instalar Node 24 con fnm; crear proyecto Next.js 16 (TS, Tailwind, ESLint, `src/`, alias `@/*`) | ✅ |
| 0.2 | Instalar dependencias; aprobar install-scripts (npm 11) | ✅ |
| 0.3 | Inicializar shadcn/ui (radix-nova) y agregar componentes base | ✅ |
| 0.4 | Inicializar Prisma 7 (`prisma.config.ts`, cliente en `src/generated/prisma`), BD local con `prisma dev`, shadow DB | ✅ |
| 0.5 | Limpiar archivos generados no deseados (skills de Prisma, SVG de plantilla); `.gitattributes` (LF) | ✅ |
| 0.6 | Scripts npm, `engines`, `.env.example` comentado, `.gitignore` | ✅ |

### Fase 0.5 — Consolidar el trabajo parcial (⚠️ HACER PRIMERO)

> Nota: el usuario ya guardó todo el trabajo parcial en el commit `1f73b7b`. Por eso cada paso de esta fase
> consiste en **revisar, corregir y hacer commit de las correcciones** (no en commitear archivos nuevos).

| Paso | Descripción | Estado |
|---|---|---|
| 0.5.1 | Revisar Movimientos y Configuración (componentes de auth, entidades, categorías). Corregir lo que no encaje. Commit `fix: revisión de movimientos y componentes de configuración`. | ✅ (ver detalle abajo) |
| 0.5.2 | Revisar módulo **Cajitas** (`src/modules/pockets`, `src/app/(app)/cajitas`). Commit aparte. | ✅ (ver detalle abajo) |
| 0.5.3 | Revisar módulo **Fondos** (`src/modules/funds`, `src/app/(app)/fondos`). Commit aparte. | ✅ (ver detalle abajo) |
| 0.5.4 | Revisar backend de **CDTs**, **Inversiones**, **TRM**, **Telegram** y dominio de **Recurrentes** (sin UI). Commit aparte por módulo. | ✅ (ver detalle abajo) |
| 0.5.5 | Crear una página temporal mínima `/resumen` para que el login no termine en 404, y hacer el **primer recorrido en navegador**. Anotar bugs. Guía local en `docs/DEPLOYMENT.md`. | ✅ (ver detalle abajo) |

**Resultado de 0.5.1 (2026-12-13).** Correcciones hechas:
- Filtros de Movimientos: al pulsar "Limpiar" con una búsqueda pendiente, la búsqueda reconstruía la URL con
  parámetros viejos y **revivía los filtros borrados**. Ahora la búsqueda usa un temporizador cancelable y
  cada cambio parte de la URL actual. Los campos de monto mín./máx. ahora se vacían al limpiar.
- Esquema de filtros: valores inválidos en la URL (`?types=FOO`, `q` de más de 100 caracteres) causaban
  error 500; ahora se ignoran. Prueba nueva: `src/modules/transactions/schemas.test.ts`.
- Paginación: "Anterior/Siguiente" eran enlaces "deshabilitados" que igual navegaban; ahora son botones
  realmente deshabilitados en los extremos.
- 2FA: al activar, la revalidación desmontaba el componente y **los códigos de recuperación (que solo se
  muestran una vez) desaparecían**. Ahora el estado vive en el componente padre y se muestran hasta que el
  usuario confirma que los guardó.
- Sin cambios necesarios: acciones/consultas/esquemas de auth, lista de sesiones, cambio de contraseña,
  gestores de entidades y categorías, tabla de movimientos, exportación CSV.
- Pendiente (no es de este paso): los componentes de Configuración aún no tienen página → Fase 8.
  Nada de esto se ha probado en el navegador todavía → 0.5.5 y 8.2.

**Resultado de 0.5.2 (2026-12-13).** El módulo estaba bien construido; correcciones hechas:
- Formulario "Nueva cajita": si se cambiaba la fecha de apertura a una fecha pasada, la tasa quedaba vigente
  desde hoy y **no se estimaban intereses** de los días anteriores. Ahora la vigencia de la tasa sigue a la
  fecha de apertura mientras el usuario no la cambie a mano (con texto de ayuda).
- El rendimiento que registra el usuario quedaba con origen `SYSTEM` ("Automático"); ahora es `WEB`,
  como define D-9 (el traslado de apertura sí sigue siendo `SYSTEM`, porque lo crea la app).
- Tabla de movimientos de la cajita: ahora muestra cada monto en la moneda de su cuenta.
- Pruebas nuevas para las series de las gráficas: `src/modules/pockets/domain/series.test.ts`.
- **Prueba de humo contra la BD local** (script temporal, ya borrado): crear cajita con saldo y con traslado,
  cambiar tasa, registrar rendimiento, listar, resumen, detalle y reglas (no borrar la única tasa ni una
  cajita con movimientos). Cifras verificadas a mano: $1.000.000 por 60 días (30 al 9,25 % y 30 al 8,5 % E.A.)
  → $14.075 estimados.
- Sin cambios necesarios: dominio de estimación y metas, consultas, acciones, páginas, diálogos de tasa y
  rendimiento, tarjetas, gráficas.
- Observación para 0.5.5: los diálogos "Editar" viven dentro de menús desplegables (mismo patrón que en
  Cuentas); confirmar en el navegador que abren y guardan bien.

**Resultado de 0.5.3 (2026-12-13).** El núcleo (cada extracto genera un `YIELD` por la diferencia y editar
un extracto intermedio reajusta los siguientes) estaba bien. Correcciones y agregados:
- **Descuadre silencioso:** si después de guardar un extracto se registraba (o borraba) un aporte/retiro con
  fecha anterior, el libro dejaba de cuadrar con el extracto sin que nada lo indicara. Ahora se detecta
  (`outOfSyncSnapshots` en el dominio, con pruebas), se muestra un aviso en la tarjeta y en el detalle, y el
  botón **"Recalcular rendimientos"** (`resyncFund`) vuelve a cuadrar todo. Decisión: detección + botón
  explícito en vez de que el módulo de movimientos llame a fondos (mantiene los módulos desacoplados).
- **Archivar / restaurar / eliminar fondos** (no existía). Eliminar solo si no tiene aportes ni retiros (los
  extractos y sus rendimientos se borran con él). `/fondos` muestra una sección "Archivados";
  `getFundsOverview` sigue excluyéndolos.
- No se aceptan extractos con fecha futura.
- Consistencia con Cajitas: el traslado de apertura queda como `SYSTEM` y se valida que la cuenta de origen
  no esté archivada.
- Código compartido: `DecimalInput` pasó a `src/components/forms/decimal-input.tsx` (antes Fondos dependía del
  módulo de Inversiones) y la lista de movimientos de una cuenta quedó en un solo componente,
  `src/modules/transactions/components/account-transactions-list.tsx`, usado por Cajitas y Fondos (se
  eliminaron las dos copias).
- **Prueba de humo contra la BD local** (script temporal, ya borrado): crear fondos (con traslado y con saldo),
  dos extractos (rendimientos 8.000 y 12.000), editar el primero (→ 10.000 y 10.000), aporte tardío →
  descuadre detectado → recalcular (→ −40.000 y 10.000, saldo igual al extracto), fecha futura rechazada,
  borrar con aportes rechazado, borrar sin aportes permitido, archivado fuera del resumen.
- Sin cambios necesarios: esquemas, gráficas (saldo y E.A. en gráficas separadas), tabla y diálogo de
  extractos, insignia de riesgo, formulario de fondo.

**Resultado de 0.5.4 (2026-12-13).** Un commit por módulo; cada uno probado contra la BD local con scripts
temporales (ya borrados) y datos que se limpiaron al final.
- **CDTs** (`c556a79`): servicio, consultas y dominio correctos. Única corrección: no se puede liquidar con
  fecha futura. Probado el ciclo crear (con fondeo) → editar principal (ajusta el traslado) → liquidar (YIELD +
  TAX sobre el CDT y traslado del saldo al destino; CDT en 0 y archivado) → doble liquidación rechazada →
  revertir (saldos restaurados) → liquidar y renovar → revertir bloqueado mientras exista el renovado →
  eliminar renovado → revertir → eliminar (el banco vuelve exacto a su saldo inicial).
- **Inversiones** (`1edfb71`): la lógica de posiciones es correcta. Correcciones: (1) **una operación ya no se
  puede borrar desde Movimientos** (se saltaba la validación de ventas y podía dejar posiciones negativas):
  `deleteTransaction` lo rechaza y la tabla oculta el botón; (2) operaciones y precios con fecha futura
  rechazados. Probado: depósito COP→USD, 2 compras, venta parcial, dividendo, costo promedio 507, G/P
  realizada 106,5, efectivo 1.861,5 USD, sobreventa / borrado que la causaría / moneda distinta rechazados.
  Nota para 7.6: archivar o eliminar una cuenta de broker puede reutilizar las acciones genéricas de cuentas.
- **TRM**: sin cambios. Probado: reemplazo por fecha y "última TRM ≤ fecha" (null si no hay; COP = 1).
- **Recurrentes** (`278691d`): dominio sin cambios; se agregaron sus pruebas (= paso 11.2).
- **Telegram**: sin cambios. Probado: códigos de vinculación (inválido y reutilizado rechazados), mensajes
  `g 25k almuerzo @cuenta`, `gasto 18.500 uber`, `+1,5M freelance ayer`, `25000 en cine`, saludo no entendido,
  `#categoría` inexistente con aviso, cambiar categoría, deshacer por botón y `/deshacer`, `/saldo` y
  `/resumen`. Falta (pasos propios): scripts del bot (12.2), tarjeta de Configuración (12.3) y validar
  `ai.ts` contra la guía oficial del SDK de Claude (12.4; hoy compila con salida estructurada Zod).

*Aceptación de la fase:* la app arranca con `npm run dev` y se puede iniciar sesión.
*Verificación:* estándar + recorrido manual.

**Resultado de 0.5.5 (2026-12-13).** Primer recorrido en el navegador (escritorio 1440×900 y celular) contra la BD
local, con `npm run dev`; `npm run build` también pasa. Cambios hechos:
- `/resumen` **temporal** (`src/app/(app)/resumen/page.tsx`): ingresos y gastos del mes, saldo en cuentas, cajitas
  y fondos, y accesos rápidos. Se reemplaza en la Fase 9.
- Páginas "en construcción" (`src/components/coming-soon.tsx`) para `/cdts`, `/inversiones`, `/tableros` y
  `/configuracion`, para que la navegación no dé 404. Se reemplazan en sus fases (5, 7, 10, 8).
- **Bug:** en el celular el botón flotante "+" quedaba fuera de la pantalla porque el `backdrop-blur` del
  encabezado lo convertía en el contenedor de los elementos `fixed`. Se quitó el desenfoque.
- **Bug:** `User.defaultAccountId` no tiene llave foránea y quedaba apuntando a cuentas borradas, así que la
  primera cuenta nueva no quedaba "Predeterminada". Nueva `repairDefaultAccount` (se llama al crear, archivar y
  borrar cuentas); `setDefaultAccount` ya no acepta cuentas archivadas ni de otros tipos.
- `docs/DEPLOYMENT.md`: guía local para macOS (corregida en el paso 5.4: el primer borrador tenía comandos
  incorrectos).

Probado en el navegador: login (fallido y correcto), redirección sin sesión, crear y editar cuentas
("Predeterminada"), registrar un gasto con el botón flotante, Movimientos (filtros, "Limpiar", editar, CSV con
BOM), crear y editar una cajita con fecha de apertura pasada (estimado > 0), crear un fondo con extracto y ver su
detalle con gráficas.

No probado (queda para la ronda de pruebas final): 2FA (falta la página, Fase 8), modo oscuro, cerrar sesión,
registrar rendimientos y mover dinero en cajitas, archivar.

Observación UX menor: en Cuentas y Cajitas, el menú "⋯" queda abierto después de guardar el diálogo que se abrió
desde él.

### Fase 1 — Base técnica ✅

| Paso | Descripción | Estado |
|---|---|---|
| 1.1 | `lib/`: env (Zod, perezoso), db (singleton), dates, money (`parseAmountText`), finance, crypto (AES-GCM, HMAC, SHA-256), validation, action/action-result | ✅ |
| 1.2 | Tema: tokens CSS con la paleta de marca, modo oscuro, paleta de gráficas validada | ✅ |
| 1.3 | Layout raíz (fuentes, ThemeProvider, Toaster, TooltipProvider, metadata, viewport) | ✅ |
| 1.4 | Layout privado: sidebar (escritorio), barra inferior + "Más" (celular), encabezado | ✅ |
| 1.5 | Componentes compartidos: PageHeader, Amount, StatCard, EmptyState, ConfirmAction, CategoryIcon, Field, MoneyInput, selects | ✅ |
| 1.6 | Gráficas compartidas: `TimeSeriesChart` (área/línea/barras, un eje), `DonutChart`, tooltip y leyenda | ✅ (no probadas aún en navegador) |
| 1.7 | Vitest configurado + pruebas de money/dates/finance | ✅ |

### Fase 2 — Autenticación y seguridad

| Paso | Descripción | Estado |
|---|---|---|
| 2.1 | Contraseñas (bcrypt), sesiones en BD, cookie, `requireUser`, `getCurrentUser` (React `cache`) | ✅ |
| 2.2 | 2FA TOTP (secreto cifrado, anti-replay), códigos de recuperación, cookie pre-auth | ✅ |
| 2.3 | Límite de intentos y auditoría (`LoginAttempt`) | ✅ |
| 2.4 | `proxy.ts` + encabezados de seguridad | ✅ |
| 2.5 | Pantallas `/login` y `/login/2fa` (OTP de 6 dígitos o código de recuperación) | ✅ |
| 2.6 | Script `user:create` (crear, `--reset-password`, `--disable-2fa`) + datos por defecto | ✅ |
| 2.7 | Esquemas de auth compartidos (`modules/auth/schemas.ts`) y refactor de acciones | ✅ |
| 2.8 | Componentes de configuración: cambiar contraseña, activar/desactivar 2FA con QR, regenerar códigos, sesiones activas, intentos de login (`modules/auth/components/*`, `modules/auth/queries.ts`) | ✅ (falta la página → Fase 8) |

### Fase 3 — Núcleo contable

| Paso | Descripción | Estado |
|---|---|---|
| 3.1 | Dominio del libro (`ledger.ts`): efectos por tipo, etiquetas | ✅ |
| 3.2 | Cuentas: consultas de saldo en SQL, servicio (crear, editar, archivar, eliminar, cuadrar saldo, predeterminada), acciones | ✅ |
| 3.3 | Página **Cuentas** agrupada por entidad + diálogos (crear/editar, cuadrar saldo, acciones) | ✅ |
| 3.4 | Entidades y categorías: servicio + acciones | ✅ |
| 3.5 | Gestores de entidades y categorías (UI con ícono, color y palabras clave) | ✅ (falta la página → Fase 8) |
| 3.6 | Movimientos: servicio (crear/editar/borrar con validaciones) + formulario + **registro rápido** global | ✅ |
| 3.7 | Diálogo reutilizable "Agregar/Retirar dinero" (`MoveMoneyDialog`, soporta multimoneda) | ✅ |
| 3.8 | **Página Movimientos**: filtros (presets de fecha, rango, tipo, cuenta, categoría, entidad, origen, monto, búsqueda), totales, tabla (escritorio) / lista (celular), editar/eliminar, paginación | ✅ (sin prueba en navegador → 0.5.5) |
| 3.9 | Exportar CSV (`/movimientos/exportar`) con los filtros actuales | ✅ (sin prueba en navegador → 0.5.5) |

### Fase 4 — Cajitas

| Paso | Descripción | Estado |
|---|---|---|
| 4.1 | Dominio: tasa vigente, estimación diaria con cambios de tasa, metas, series (con pruebas) | ✅ |
| 4.2 | Servicio/acciones: crear (con saldo inicial o fondeo desde una cuenta), editar, tasas (agregar/borrar), registrar rendimiento, archivar/eliminar | ✅ |
| 4.3 | Consultas: `listPockets`, `getPocketsOverview`, `getPocketDetail` | ✅ |
| 4.4 | Página `/cajitas` (tarjetas con saldo, estimado, E.A., meta) y `/cajitas/[id]` (KPIs, gráfica, historial de tasas, movimientos) | ✅ |
| 4.5 | Prueba en navegador: crear cajita, cambiar tasa, registrar rendimiento, mover dinero | ⬜ (servicio y consultas ya probados contra la BD local en 0.5.2) |

### Fase 5 — CDTs

| Paso | Descripción | Estado |
|---|---|---|
| 5.1 | Dominio: vencimiento, interés bruto/neto, retención, causado, estado (activo/vencido/liquidado), pagos periódicos (con pruebas) | ✅ |
| 5.2 | Servicio/acciones: crear (con fondeo opcional), editar, **liquidar**, revertir, renovar, eliminar | ✅ |
| 5.3 | Consultas: `listCdts`, `listUpcomingMaturities`, `getCdtsOverview` | ✅ |
| 5.4 | Diálogo "Nuevo CDT" con vista previa en vivo (vencimiento e interés neto) | ✅ `CdtFormDialog` (crear y editar), ver detalle abajo |
| 5.5 | Página `/cdts`: KPIs, lista de activos con barra de progreso y estado ("Vencido — pendiente por liquidar" con ícono + texto), historial de liquidados | ✅ (ver detalle abajo) |
| 5.6 | Diálogo **Liquidar**: destino (cuenta o cajita), fecha, interés y retención pre-llenados y editables, total a recibir, opción de renovar | ✅ (ver detalle abajo) |
| 5.7 | Prueba en navegador: crear CDT → liquidar hacia una cajita → verificar saldos y movimientos → revertir | ⬜ |

**Resultado de 5.4 (2026-12-13).** `src/modules/cdts/components/cdt-form-dialog.tsx`:
- `CdtFormDialog` crea (`createCdtAction`) o edita (`updateCdtAction`, con `initial: CdtFormValues`) un CDT. Campos
  principales: entidad (obligatoria), monto, fecha de apertura, plazo en días (con atajos 90/180/360/540), tasa E.A.
  y pago de intereses. En "Más detalles" (plegable, se abre solo si hay errores ahí): nombre (vacío = automático,
  p. ej. "CDT Bancolombia · 180 días"), n.º de certificado, retención (4 % por defecto), renovación automática y notas.
- Al crear: "Ya tengo el CDT" (abre con saldo = monto) o "Sale de una cuenta" (traslado desde una cuenta COP de tipo
  banco, billetera, efectivo o cajita).
- Al editar: si el nombre guardado es el automático, se deja vacío para que se regenere al cambiar plazo o entidad.
- `CdtPreview` (exportado, reutilizable en el diálogo de renovación del 5.6): valida con un `pick` de
  `createCdtInput` y calcula con `cdtProjection` y `maturityDate` del dominio (los mismos del servidor):
  vencimiento, intereses brutos, retención, netos, total; con pago periódico, número y valor de cada pago. Si la
  fecha de vencimiento ya pasó, avisa que quedará pendiente por liquidar. `aria-live` para lectores de pantalla.
- Cambios compartidos: `InstitutionSelect` acepta `allowNone={false}` e `invalid`; `DecimalInput` deja más
  espacio a sufijos largos ("% E.A.").
- Tasa vacía = error ("Tasa inválida"), no 0 %. Retención vacía = 0 %.
- Se usa desde `/cdts` (paso 5.5). Prueba en navegador → ronda final (5.7).

**Resultado de 5.5 (2026-12-13).** `src/app/(app)/cdts/page.tsx` reemplaza la página temporal:
- KPIs (sumas en la página sobre `listCdts`, sin consultas nuevas): invertido en activos (con cuántos y el próximo
  vencimiento), intereses causados a hoy (brutos), intereses netos al vencimiento e intereses ya recibidos (liquidados).
- Aviso con ícono + texto si hay CDTs vencidos sin liquidar.
- `CdtCard` (`components/cdt-card.tsx`): monto, entidad y certificado, estado (`CdtStatusBadge`: Vigente / Vence
  pronto ≤ 15 días / Vencido — pendiente por liquidar), barra del plazo ("Día X de N" + días que faltan o desde que
  venció), tasa, vencimiento, causado, neto, total, pago de intereses y renovación automática.
- Botones directos en la tarjeta (sin menú "⋯", para no repetir el bug del menú que queda abierto): Editar
  (`CdtFormDialog`) y Eliminar (`components/cdt-actions.tsx`; borra en cascada el traslado de apertura).
- `LiquidatedCdtList`: fecha, destino, renovado en, total recibido, intereses netos y botón Revertir.
- Estado vacío con el botón "Nuevo CDT". `npm run build` pasa.
- Falta el botón **Liquidar** en la tarjeta (paso 5.6).

**Resultado de 5.6 (2026-12-13).**
- `LiquidateCdtDialog` (`components/liquidate-cdt-dialog.tsx`), botón "Liquidar" en cada tarjeta (destacado si ya
  venció). Destino: la cuenta predeterminada del usuario si es válida (cuentas COP de banco, billetera, efectivo o
  cajita: `cdtMoneyAccounts`). Fecha: hoy o el vencimiento si es anterior (no acepta fechas futuras ni anteriores a
  la apertura). Intereses y retención pre-llenados con `suggestedLiquidation` (dominio, con prueba: en pesos
  enteros; proyección completa desde el vencimiento, causado si se liquida antes, con aviso). Mientras el usuario no
  los edite, siguen a la fecha; la retención sigue a los intereses. Muestra capital, netos y total a recibir.
- **Renovar.** Al liquidar, la página se revalida y la tarjeta sale de "Activos" (el diálogo se desmonta), así que
  la renovación no puede seguir en el mismo diálogo. Decisión: si se marcó "Renovar al liquidar" (por defecto =
  `autoRenew` del CDT), se navega a `/cdts?renovar=<id>` y el `RenewCdtDialog` de esa fila en Liquidados se abre
  solo (al cerrarlo se limpia la URL). También hay un botón "Renovar" en cada liquidado sin renovar.
- `RenewCdtForm` (en `cdt-form-dialog.tsx`, reutiliza los campos y la vista previa) usa `renewCdtAction`: monto =
  lo recibido, fecha = la de liquidación, mismo plazo, tasa, banco y retención, fondeado desde la cuenta destino.
- Pendiente para la ronda de pruebas (5.7): liquidar → renovar de punta a punta en el navegador.

### Fase 6 — Fondos (FIC)

| Paso | Descripción | Estado |
|---|---|---|
| 6.1 | Dominio: rendimiento por extracto, E.A. implícita, costo de comisión (con pruebas) | ✅ |
| 6.2 | Servicio/acciones: crear, editar, guardar/borrar extracto (recalcula rendimientos de extractos posteriores) | ✅ |
| 6.3 | Consultas: `listFunds`, `getFundsOverview`, `getFundDetail` | ✅ |
| 6.4 | Páginas `/fondos` y `/fondos/[id]` (KPIs del extracto, gráfica de saldo y gráfica de E.A. **separadas**, tabla de extractos, movimientos) | ✅ |
| 6.5 | Prueba en navegador: crear fondo, aportar, registrar 2 extractos, editar el primero y verificar que el segundo se recalcula | ⬜ (servicio y consultas ya probados contra la BD local en 0.5.3) |

### Fase 7 — Inversiones (ETFs/acciones) y TRM

| Paso | Descripción | Estado |
|---|---|---|
| 7.1 | Dominio de posiciones: cantidad, costo promedio, G/P realizada/no realizada, dividendos (con pruebas) | ✅ |
| 7.2 | Servicio/acciones: cuentas de broker, instrumentos, operaciones (compra/venta/dividendo con su Transaction), precios | ✅ |
| 7.3 | `PriceProvider` + `ManualPriceProvider` (sin API externa) | ✅ |
| 7.4 | TRM: dominio de conversión, servicio, consultas (`getRateAsOf`), diálogo | ✅ |
| 7.5 | **`modules/investments/queries.ts`**: `getPortfolio`, `getPositionsValueByAccount`, `getPositionsValueSeries` | ✅ (ver detalle abajo) |
| 7.6 | Componentes: nueva cuenta de inversión, nuevo instrumento, registrar operación, actualizar precio (reusar `decimal-input.tsx`) | ✅ (ver detalle abajo) |
| 7.7 | Página `/inversiones`: KPIs en COP, efectivo + tabla de posiciones por cuenta, dona de distribución, operaciones recientes, TRM, tarjeta explicativa "¿Qué es un ETF?" | ✅ (ver detalle abajo) |
| 7.8 | Prueba en navegador: cuenta USD, depositar desde COP, comprar ETF, actualizar precio y TRM | ⬜ |

**Resultado de 7.7 (2026-12-14).** `src/app/(app)/inversiones/page.tsx` reemplaza la página temporal:
- KPIs en COP (`getPortfolio().totalsCop`): valor total (posiciones + efectivo), ganancia no realizada, realizada y
  dividendos; aviso con "Registrar TRM" si hay cuentas USD sin TRM.
- `PortfolioAccountCard`: total en la moneda de la cuenta (≈ COP), efectivo, tabla de posiciones (lista en celular)
  con "Actualizar precio" y "Vender" por fila, totales de la cuenta y posiciones cerradas plegables. Botones directos
  (sin menú "⋯"): Registrar operación, Agregar dinero / Retirar (`MoveMoneyDialog`), Editar, Archivar/Restaurar y
  Eliminar (`BrokerageAccountActions`, acciones genéricas de Cuentas). `PortfolioAccount` ahora trae `notes`.
- Columna lateral: TRM (con `ExchangeRateDialog`), dona "Distribución" en COP por instrumento + efectivo
  (`topWithOther`: ≤ 6 + "Otros"; la tabla de posiciones es la vista con valores exactos), "Instrumentos y precios"
  (incluye los que aún no se compran) y "¿Qué es un ETF?" (también en el estado vacío).
- "Operaciones recientes" con editar y eliminar.
- Verificación: tipos, lint, 201 pruebas y build. **Prueba de render** con `next start` y una sesión temporal (datos y
  sesión borrados al final): estado vacío; con datos sin TRM (efectivo 1.097, posición 1.100, costo prom. 507, cerrada
  QQQ, avisos de TRM); con TRM 4.000 → total 8.788.000 COP y dona. `/movimientos`, `/resumen` y `/cuentas` siguen en 200.
- Plan de pruebas: sección "Fase 7 — Inversiones" (INV-01 a 18); MOV-24 y la parte con TRM de MOV-25 desbloqueadas.

**Resultado de 7.6 (2026-12-14).** Diálogos en `src/modules/investments/components/` (aún sin página → 7.7):
- `BrokerageAccountDialog` (crear/editar; moneda USD/COP solo al crear). Archivar/eliminar: reutilizar las acciones
  genéricas de Cuentas (`archiveAccountAction`/`deleteAccountAction`). Depositar: `MoveMoneyDialog` ("Agregar dinero")
  desde una cuenta COP, que pide el monto recibido en USD.
- `InstrumentDialog` (crear/editar; moneda bloqueada si tiene operaciones) y `DeleteInstrumentButton`.
- `PriceDialog` (instrumento preseleccionable, muestra el último precio registrado; reemplaza el del mismo día).
- `TradeDialog` (crear/editar compra, venta o dividendo) y `DeleteTradeButton`. Recibe `accounts: BrokerChoice[]`
  ({id, name, currency, cash, holdings: instrumentId → unidades}) e `instruments: PricedInstrument[]`; la página los
  arma con `getPortfolio` (cash y `open[].quantity`) y `listInstruments`. Solo ofrece instrumentos de la moneda de la
  cuenta; sugiere el último precio; muestra en vivo el efectivo que mueve y el saldo resultante, avisa si queda en
  negativo o si se vende más de lo que se tiene (el servidor lo bloquea), y "Vender todo". Al editar, una nota
  automática se deja vacía para que se regenere. `defaults` permite abrirlo como "Vender" desde una posición.
- Consultas nuevas: `listInstruments` (con último precio y número de operaciones); `RecentTrade` ahora trae
  `instrumentId` y `note` (para editar desde la lista).

**Resultado de 7.5 (2026-12-14).**
- Dominio puro `domain/portfolio.ts` (5 pruebas): `accountPositions(trades, prices, instruments, asOf)` → posiciones
  abiertas (de mayor a menor valor, con precio, fecha y origen del precio: MANUAL/API/TRADE), cerradas con ganancia
  realizada o dividendos (historia) y totales de la cuenta.
- `queries.ts` carga operaciones, cotizaciones e instrumentos una sola vez (`loadInvestments`). Las cotizaciones se
  leen de `PriceQuote` (como prevé `PriceProvider`); sin cotización se usa el precio de la última operación.
  - `getPositionsValueByAccount` / `getPositionsValueSeries`: valor de las posiciones **sin el efectivo** (el efectivo
    ya está en el libro contable), en la moneda de la cuenta; para 9.2 y 9.3.
  - `getPortfolio`: por cuenta efectivo + posiciones + total, y total en COP con la TRM vigente hoy (null y
    `missingRate` si falta). Una cuenta archivada solo aparece si aún tiene efectivo o posiciones. Últimas 10 operaciones.
- Prueba de humo contra la BD local (script temporal, borrado; datos limpiados): depósito 8.000.000 COP → 2.000 USD,
  compras 2 @ 500 (+1) y 1 @ 520, venta 1 @ 600 (−0,5), dividendo 10 (−1,5), cotización 550 → efectivo 1.087,
  posiciones 1.100, costo promedio 507, G/P no realizada 86 y realizada 92,5; sin TRM avisa, con TRM 4.000 → 8.748.000 COP;
  serie 31-oct 0 · 30-nov 1.560 (precio de la compra) · 13-dic 1.100.

### Fase 8 — Configuración

| Paso | Descripción | Estado |
|---|---|---|
| 8.1 | Página `/configuracion` con pestañas: **Seguridad** (contraseña, 2FA, sesiones, intentos), **Entidades**, **Categorías**, **Preferencias** (cuenta predeterminada) | ✅ (ver detalle abajo) |
| 8.2 | Probar el flujo completo de 2FA con Google Authenticator (activar, cerrar sesión, entrar con código, entrar con código de recuperación, desactivar) | ⬜ |

**Resultado de 8.1 (2026-12-14).** `src/app/(app)/configuracion/page.tsx` reemplaza la página temporal:
- Pestañas (`settings-tabs.tsx`, cliente) sincronizadas con `?tab=seguridad|entidades|categorias|preferencias` (valor
  inválido → seguridad); en celular se ven en 2 filas.
- **Seguridad:** `TwoFactorSettings`, `ChangePasswordForm`, `SessionsList` (marca "Esta sesión" con
  `user.sessionId`) y `LoginAttempts` (de `getSecurityOverview`).
- **Entidades:** `InstitutionsManager` (con número de productos). **Categorías:** `CategoriesManager` (incluye archivadas).
- **Preferencias:** nuevo `DefaultAccountForm` (`accounts/components/default-account-form.tsx`; solo
  BANK/WALLET/CASH activas, con `setDefaultAccountAction`) y datos del usuario (solo lectura: el script no los cambia).
- Verificación: tipos, lint, build y prueba de render con `next start` + sesión temporal (borrada): las 4 pestañas y un
  `?tab` inválido responden 200 con su contenido. Nota: un `next start` anterior seguía ocupando el puerto (detener la
  tarea no mató el proceso de Node); para pruebas futuras, verificar el puerto con `netstat` y cerrarlo con `taskkill`.
- Plan de pruebas: 2FA y seguridad pasan a casos normales (AUTH-15 a 21, = paso 8.2) y nueva sección "Fase 8 —
  Configuración" (CFG-01 a 07). Ya no queda nada bloqueado.

### Fase 9 — Resumen (dashboard principal) ✅

| Paso | Descripción | Estado |
|---|---|---|
| 9.1 | Módulo `modules/dashboard/queries.ts`: resumen del mes (ingresos, gastos, neto, tasa de ahorro), gastos por categoría, ingresos vs gastos últimos 12 meses | ✅ (ver detalle abajo) |
| 9.2 | Patrimonio: total actual en COP (saldos de todas las cuentas + valor de posiciones × TRM + estimado de cajitas), distribución por tipo y por entidad | ✅ (ver detalle abajo) |
| 9.3 | Patrimonio histórico mensual (con `monthlyLedgerDeltas` + `getPositionsValueSeries`) | ✅ (ver detalle abajo) |
| 9.4 | Página `/resumen`: selector de mes, KPIs, dona por categoría, barras ingresos vs gastos, área de patrimonio, distribución, próximos vencimientos de CDT, metas de cajitas, últimos movimientos | ✅ (ver detalle abajo) |

**Dependencias de la Fase 9 (revisado 2026-12-14).** 9.1 y la parte de flujo de caja de 9.4 no dependen de las
Fases 7 ni 8. 9.2 y 9.3 necesitan el valor de las inversiones (`getPositionsValueByAccount` /
`getPositionsValueSeries`, paso **7.5**); la Fase 8 no bloquea nada de la Fase 9.

**Resultado de 9.4 (2026-12-14).** `src/app/(app)/resumen/page.tsx` reemplaza la página temporal de 0.5.5:
- Mes en la URL (`?mes=AAAA-MM`; inválido o futuro → mes actual) con `MonthPicker` (anterior/siguiente).
- KPIs del mes (`getMonthlyCashflow`): ingresos, gastos, ahorro neto, tasa de ahorro, cada uno comparado con el mes
  anterior en texto con signo (`versus`, `versusPoints`); "Patrimonio hoy" (`getNetWorth`) con el interés causado de
  CDTs como dato aparte ("Sin contar …").
- Gráficas (`dashboard/components/dashboard-charts.tsx`, cliente porque `formatLabel` es una función): barras
  ingresos (morado) vs gastos (naranja) de 12 meses y área de patrimonio (`getNetWorthHistory`, termina en el mes
  elegido). Cada una con "Ver como tabla" (`MonthlyTable`). Donas: gastos por categoría del mes y distribución del
  patrimonio con pestañas "Por tipo" / "Por entidad" (`topWithOther`, ≤ 6 + "Otros").
- Listas (`summary-widgets.tsx`): próximos vencimientos de CDT (60 días; vencidos con ícono + texto), metas de cajitas
  (`GoalBar`, de menor a mayor avance) y últimos 8 movimientos. Aviso único si falta TRM, con enlace a Inversiones.
- Verificación: tipos, lint, build y prueba de render con `next start` + sesión temporal (borrada): mes actual, mes
  pasado, futuro e inválido → 200 con su contenido y sin errores del servidor.
- Plan de pruebas: sección "Fase 9 — Resumen" (RES-01 a 14); ENT-03 a 05 (página temporal) quedan retirados.

**Resultado de 9.3 (2026-12-14).**
- Dominio puro `dashboard/domain/net-worth-history.ts` (4 pruebas): `buildNetWorthHistory` → por mes `{ month, date,
  total, byType, missingRate }`. Saldo al corte = saldo inicial (si `openingDate ≤ corte`) + movimientos acumulados
  (`monthlyLedgerDeltas`, lo anterior al rango entra como base); inversiones + posiciones al corte
  (`getPositionsValueSeries`); USD con la TRM vigente en cada corte.
- `getNetWorthHistory(userId, { end?, count = 12 })` → `{ points, missingRate }`. Corte = último día del mes u hoy;
  un `end` futuro se acota al mes actual. **El punto del mes en curso es `getNetWorth`** (incluye el estimado de las
  cajitas), para que la gráfica termine exactamente en la tarjeta de patrimonio; los meses anteriores usan el saldo
  registrado de las cajitas (decisión: reconstruir el estimado diario hacia atrás no compensa).
- Prueba de humo contra la BD local (datos temporales borrados): cada cierre coincide con la suma independiente de
  `listAccounts(asOf)` + posiciones × TRM de ese día; el mes en curso = `getNetWorth`.

**Resultado de 9.2 (2026-12-14).**
- Dominio puro `dashboard/domain/net-worth.ts` (4 pruebas): `buildNetWorth(items, usdRate, labels)` → `{ total, assets,
  byType[], byInstitution[], missingRate }`. Las cuentas en 0 no aparecen; un saldo negativo resta del total pero no
  entra en la base de los porcentajes (`assets`); "Sin entidad" agrupa las cuentas sin entidad.
- `getNetWorth(userId)` en `dashboard/queries.ts`: todas las cuentas (también archivadas) con su saldo contable;
  **cajitas con el estimado de hoy**; **inversiones = efectivo + posiciones** (`getPositionsValueByAccount`); USD con la
  TRM vigente hoy (sin TRM se omite y `missingRate`). Devuelve además `usdRate` y `cdtAccruedInterest`.
- Decisión: el interés causado de los CDTs **no** suma al total (se recibe al liquidar y lleva retención); se expone
  aparte para mostrarlo como dato. Las cajitas sí suman su estimado porque el rendimiento ya está en la cuenta.
- Prueba de humo contra la BD local (datos temporales borrados): cuenta COP 1.000.000 → traslado 400.000 COP = 100 USD
  a un broker, compra 1 a 50, precio 60 → sin TRM +600.000 y aviso; con TRM 4.000 +1.040.000 (inversiones 440.000);
  porcentajes por tipo suman 100.

**Resultado de 9.1 (2026-12-14).**
- Dominio puro `src/modules/dashboard/domain/cashflow.ts` (con 9 pruebas): `savingsRate` (un decimal, puede ser
  negativa, null sin ingresos), `buildCashflow` (meses vacíos en 0) y `rankCategoryExpenses` (de mayor a menor, con
  %; categoría inexistente → "Sin categoría").
- Consultas `src/modules/dashboard/queries.ts` (sumas en SQL por mes, tipo y moneda de la cuenta):
  `getMonthlyCashflow(userId, { end?, count = 12 })`, `getMonthSummary(userId, month?)` → `{ current, previous,
  missingRate }` y `getExpensesByCategory(userId, month?)` → `{ items, total, missingRate }`.
- Solo cuentan `INCOME` y `EXPENSE` (D-9). Decisión multimoneda: lo que está en USD se convierte con la TRM vigente
  al cierre del mes (o hoy si el mes sigue abierto); sin TRM se omite y `missingRate = true` para que la UI avise.
- Prueba de humo contra la BD local (script temporal, borrado; datos limpiados): coincide con los totales de
  Movimientos; noviembre con 6 M de ingreso, 3 M + 100 USD de gasto → sin TRM avisa y omite los USD; con TRM 4.100
  → gasto 3.410.000, ahorro 43,2 %; 12 meses de enero a diciembre.
- Nota: el `/resumen` temporal todavía suma los movimientos sin convertir moneda; se reemplaza en 9.4.

### Fase 10 — Tableros comparativos ✅

| Paso | Descripción | Estado |
|---|---|---|
| 10.1 | Comparar mes vs mes y año vs año por categoría (tabla + barras) | ✅ (ver detalle abajo) |
| 10.2 | Rentabilidad E.A. comparada entre cajitas, CDTs y fondos; rendimientos acumulados por producto | ✅ (ver detalle abajo) |
| 10.3 | Flujo de caja mensual y top de gastos; filtros en una fila arriba (rango de fechas primero) | ✅ (ver detalle abajo) |
| 10.4 | Página `/tableros` | ✅ (ver detalle abajo) |

**Resultado de 10.4 (2026-12-15).** Página final `src/app/(app)/tableros/page.tsx`:
- Orden: filtro de rango (primero) → Flujo de caja + Top de gastos → Comparar por categoría → Rentabilidad. Navegación
  "Secciones de la página" con anclas (`#flujo-de-caja`, `#top-de-gastos`, `#comparar`, `#rentabilidad`; `scroll-mt-20`
  para no quedar bajo el encabezado fijo; en celular se desplaza horizontalmente).
- `CategoryComparisonSection` (en `category-comparison.tsx`) saca la comparación de la página; tipo `CategoryComparison`.
- Estado vacío único (`hasDashboardData`: algún ingreso/gasto o alguna cajita, CDT o fondo) con accesos a Cajitas, CDTs y
  Fondos; si no hay datos no se ejecutan las demás consultas.
- Revisión responsive en el código (no en un navegador): filas de filtros y controles con `flex-wrap`, tablas con scroll
  propio y ancho mínimo, ejes de las barras horizontales de 112–128 px (≈ 200 px de barra en 390 px).
- Verificación: tipos, lint, 229 pruebas, build y prueba de render (usuario con datos: anclas y secciones; parámetros
  combinados; usuario temporal sin datos: solo el estado vacío; sesiones y usuario temporal borrados).
- Plan de pruebas: TAB-19 y TAB-20.

**Resultado de 10.3 (2026-12-15).** Bloque superior de `/tableros`: filtro de rango + "Flujo de caja" + "Top de gastos".
- Dominio puro `dashboard/domain/cashflow-range.ts` (7 pruebas): `rangePresets` (3/6/12 meses, este año, año anterior),
  `parseMonthRange` (`desde`/`hasta` AAAA-MM; por defecto 12 meses; ordena invertidos, acota al mes actual y a 60 meses),
  `rangeDates`, `summarizeCashflow` (acumulado, totales, promedios, meses en déficit) y `rankTopExpenses` (USD con la TRM
  al cierre de su mes, % del gasto total).
- `getCashflowReport(userId, { from, to })`: reutiliza `getMonthlyCashflow`; para el top trae los N gastos en COP más
  grandes + todos los gastos en USD del rango (para ordenarlos ya convertidos).
- UI: `cashflow-report.tsx` (servidor): `RangeFilter` (atajos como enlaces + formulario GET "Desde/Hasta" con `type=month`,
  sin JavaScript), `CashflowSection` (recuadros, gráfica, "Detalle por mes" con acumulado) y `TopExpensesSection`.
  `net-flow-chart.tsx` (cliente): barras de ahorro neto sobre/bajo cero (morado = sobró, naranja = faltó; misma convención
  que ingresos vs gastos), línea en cero, leyenda y tooltip con signo.
- Parámetros combinados: la comparación (`comparisonQuery`, `extraQuery`) y el rango (`keepQuery`) se conservan
  mutuamente en todos los enlaces y en el formulario.
- Verificación: tipos, lint, 229 pruebas, build; prueba de humo contra la BD (gasto de 1.000 USD = 4.000.000 queda 2.º en el
  top; % suman 100; acumulado final = neto) y prueba de render (parámetros combinados e inválidos → 200, enlaces conservan
  ambos grupos). El build volvió a fallar por el bloqueo de OneDrive sobre `.next` (solución de la sección 5, ítem 7).
- Plan de pruebas: TAB-13 a TAB-18.

**Resultado de 10.2 (2026-12-15).** Sección "Rentabilidad de tus productos" en `/tableros`:
- Dominio puro `dashboard/domain/product-yields.ts` (5 pruebas): `weightedRate` (E.A. ponderada por saldo; ignora sin
  tasa o sin saldo) y `summarizeProductYields` → activos de mayor a menor E.A., cerrados con rendimientos, resumen por
  tipo (cajitas, CDTs, fondos) y total. Los rendimientos acumulados incluyen los productos cerrados.
- `getProductYields(userId)`: cajitas (`listPockets`, tasa vigente, causado estimado), CDTs (`listCdts`, tasa pactada,
  interés causado si está activo) y fondos (`listFunds`, E.A. del último extracto). Rendimientos registrados en una sola
  consulta SQL: YIELD − TAX − FEE por cuenta (en un CDT liquidado = intereses − retención).
- UI: `product-yields-section.tsx` (recuadros por tipo + total, tabla con enlaces al detalle, cerrados plegables) y
  `product-rates-chart.tsx` (barras horizontales de E.A., color por tipo en orden fijo de la paleta, leyenda con 2+ tipos).
- Verificación: tipos, lint, 222 pruebas, build; prueba de humo contra la BD (CDT liquidado con 30.000 − 1.200 → +28.800
  en cerrados; CDT activo al 10 % con su interés causado) y prueba de render de `/tableros` (200).
- Plan de pruebas: TAB-08 a TAB-12.

**Resultado de 10.1 (2026-12-15).** Se monta directamente en `/tableros` (reemplaza la página temporal) para que se
pueda ver; 10.2 y 10.3 agregan secciones y 10.4 deja la página final.
- Dominio puro `dashboard/domain/compare.ts` (8 pruebas): `comparisonPeriods(mode, period, today)` — mes vs mes o año vs
  año; **si el período está en curso, ambos se cortan en el mismo día** (1–15 dic vs 1–15 nov; año hasta hoy vs mismo
  tramo del año anterior), para no comparar un mes a medias con uno completo. `categoryTotalsInCop` (USD con la TRM al
  cierre de cada mes) y `compareCategories` (une ambos períodos, diferencia y %, "Sin categoría", orden por el mayor).
- `getCategoryComparison(userId, { kind, mode, period })` en `dashboard/queries.ts` (SQL por categoría, mes y moneda).
- UI: `category-comparison.tsx` (servidor): controles en una fila como enlaces (`?comparar=mes|anio&tipo=gastos|ingresos&periodo=…`,
  validados en `parseComparisonParams`; inválido o futuro → período actual) y tabla con total; la diferencia va con flecha
  y signo en color neutro (en gastos subir no es "bueno"). `category-comparison-chart.tsx` (cliente): barras horizontales
  agrupadas, actual en morado y anterior en gris atenuado, leyenda y tooltip; máximo 8 categorías (la tabla tiene todas).
- Verificación: tipos, lint, 217 pruebas, build; prueba de humo contra la BD (corte por día y año verificados con datos
  temporales borrados) y prueba de render (5 combinaciones de parámetros → 200).
- Plan de pruebas: sección "Fase 10 — Tableros" (TAB-01 a 07); ENT-06 retirado.

### Fase 11 — Recurrentes (salario, arriendo, suscripciones) ✅

| Paso | Descripción | Estado |
|---|---|---|
| 11.1 | Dominio de calendario: `nextOccurrence`, `dueOccurrences` (recupera días perdidos), `upcomingDates` | ✅ |
| 11.2 | Pruebas del dominio (fin de mes, quincenal, fecha fin, tope de recuperación) | ✅ (hecho en 0.5.4) |
| 11.3 | Servicio: CRUD de reglas + `runDueRecurring(hoy)` idempotente (no duplica por regla/fecha) | ✅ (ver detalle abajo) |
| 11.4 | UI `RecurringSettingsCard` (crear/editar/pausar/borrar) y pestaña en Configuración | ✅ (ver detalle abajo) |

**Resultado de 11.4 (2026-12-15).** Pestaña **Recurrentes** en `/configuracion` (`?tab=recurrentes`):
- `recurring/components/recurring-rule-dialog.tsx`: crear/editar (Gasto/Ingreso, nombre = nota de cada movimiento, monto
  en la moneda de la cuenta, cuenta, categoría del tipo, frecuencia, primera/próxima fecha, "Hasta" opcional). Vista previa
  en vivo con el dominio: cuántos movimientos pendientes se crearán al guardar (al editar: "se pondrán al día… sin repetir")
  y las próximas 3 fechas.
- `recurring-rules-card.tsx`: lista (activas primero) con insignias En pausa / En pausa · cuenta archivada / Terminado,
  próximas fechas, cuántos movimientos creó; botones directos (sin menú "⋯"): Editar, Pausar/Reanudar, Eliminar y
  "Poner al día" (`runMyRecurringAction`, con avisos de creados/pausados/errores).
- Cuentas permitidas: banco, billetera, efectivo y cajitas activas; categorías activas. Pestañas en celular: 3 columnas.
- Verificación: tipos, lint, 234 pruebas, build y prueba de render (sin reglas y con una activa y una pausada; datos
  temporales borrados).
- Plan de pruebas: sección "Fase 11 — Recurrentes" (REC-01 a 11); CFG-01 ajustado a 5 pestañas.

**Resultado de 11.3 (2026-12-15).** `src/modules/recurring/` (`schemas.ts`, `service.ts`, `queries.ts`, `actions.ts`):
- Reglas de **ingreso o gasto** (el modelo no tiene contrapartida: no hay transferencias recurrentes) sobre cuentas de
  banco, billetera, efectivo o cajita activas; la categoría debe ser del tipo de la regla; fin ≥ próxima fecha.
- `createRecurringRule` / `updateRecurringRule` ponen al día de inmediato lo pendiente del usuario (una regla que empieza
  en el pasado genera sus movimientos al guardarla). Editar no cambia los movimientos ya creados; editar una regla que
  terminó por su fecha final la reactiva (una pausada a mano sigue pausada).
- `setRecurringRuleActive`: al **reanudar**, la próxima fecha salta a la primera ocurrencia ≥ hoy (no se generan de golpe
  los movimientos del tiempo en pausa). `deleteRecurringRule`: los movimientos creados se conservan (quedan sin regla).
- `runDueRecurring({ userId?, today? })` (el cron 13.1 lo llama sin `userId`): **idempotente** por dos vías —
  `planRun` (dominio, 5 pruebas) omite fechas que ya tienen movimiento de la regla, y cada regla se "reclama" con un
  `updateMany` condicional sobre `nextDate` dentro de la misma transacción que crea los movimientos (dos corridas
  simultáneas no duplican). Movimientos con `source = SYSTEM`, nota = nombre de la regla, `recurringRuleId`. Ancla del día
  29/30/31 recuperada del primer movimiento. Cuenta archivada → la regla se pausa. Errores aislados por regla.
- `listRecurringRules` (activas primero; próximas 3 fechas, cuántos movimientos generó, último, si terminó).
- Acciones: crear, editar, pausar/reanudar, eliminar y `runMyRecurringAction` (poner al día sin esperar al cron).
- Prueba de humo contra la BD (datos temporales borrados): regla mensual desde el 31-oct → crea 31-oct y 30-nov; segunda
  corrida 0; dos corridas simultáneas → 3 (sin duplicados); retroceder la fecha → 2 omitidos; reanudar desde ago → próxima
  31-dic sin crear nada; fecha final → termina y editar sin fin la reactiva; categoría de ingreso en gasto rechazada; cuenta
  archivada → pausada; eliminar conserva los 2 movimientos. Sin UI todavía (11.4).

### Fase 12 — Bot de Telegram

| Paso | Descripción | Estado |
|---|---|---|
| 12.1 | Parser (montos colombianos, fechas, `#categoría`, `@cuenta`), matching difuso, mensajes, IA opcional con borrador, servicio, bot (comandos `/gasto /ingreso /saldo /resumen /cuentas /categorias /ultimos /deshacer /ayuda /vincular`), webhook verificado | ✅ (IA: validación funcional en 12.4) |
| 12.2 | Scripts `scripts/telegram-set-webhook.ts` (webhook + comandos, `--delete`) y `scripts/telegram-dev-polling.ts` | ✅ (ver detalle abajo) |
| 12.3 | `TelegramSettingsCard` (generar código de vinculación, chats vinculados, desvincular) + pestaña en Configuración | ✅ (ver detalle abajo) |
| 12.4 | Revisar `ai.ts` contra la guía oficial del SDK de Claude (tool use / salida estructurada, modelo por env) | ✅ (ver detalle abajo) |
| 12.5 | Prueba real con un bot de BotFather en local (`npm run bot:dev`): vincular, `g 25k almuerzo @nequi`, deshacer, cambiar categoría | ⬜ |

**Resultado de 12.4 (2026-12-15).** `telegram/ai.ts` revisado contra la guía del SDK de Claude (`@anthropic-ai/sdk` 1.20):
- Ya cumplía: salida estructurada con `messages.parse` + `zodOutputFormat` en `output_config.format` (no se necesita
  tool use: la respuesta es un solo objeto), `effort: "low"` dentro de `output_config`, modelo desde `ANTHROPIC_MODEL`
  (por defecto `claude-haiku-5-5`), sin `temperature` ni prefill (Haiku 5.5 los rechaza), errores tipados del SDK y el
  resultado siempre pasa por borrador + confirmación.
- Cambios: la interpretación de la respuesta pasó a `interpretExtraction` (pura) y distingue `refusal` y `max_tokens`
  (con aviso en el log) de la salida vacía; el mensaje se arma en `buildUserContent` y quita `<`/`>` del texto para que
  no pueda cerrar la etiqueta `<message>`; `.env.example` aclara que el modelo debe aceptar `effort` (Haiku 5.5 o
  posterior). Nuevo `ai.test.ts` (9 pruebas: esquema JSON con todos los campos requeridos y sin extras, contenido del
  mensaje, validación, nombres inventados descartados, negativa/corte/salida vacía).
- Verificación: tipos, lint, 247 pruebas. **Sin llamada real**: `ANTHROPIC_API_KEY` está vacía en `.env` (con clave,
  la red corporativa exige `NODE_OPTIONS=--use-system-ca`). Probarla en el Mac junto con el paso 12.5.

**Resultado de 12.3 (2026-12-15).** Pestaña **Telegram** en `/configuracion` (`?tab=telegram`):
- `telegram/components/telegram-settings-card.tsx`: sin token, pasos para activarlo; con token, "Bot: @…" (enlace t.me),
  aviso si falta `TELEGRAM_WEBHOOK_SECRET` (necesario solo en producción), "Generar código" (código de un solo uso, cuenta
  regresiva de 10 min, copiar `/vincular CODIGO`, **"Abrir el bot y vincular"** con `t.me/<bot>?start=CODIGO`, "Ya lo
  vinculé: actualizar"), chats vinculados con "Desvincular" y ejemplos de uso (verificados contra el parser).
- `bot.ts`: `/start CODIGO` vincula el chat (enlace directo); con el chat ya vinculado, o sin código, saluda como antes.
- `queries.ts`: `isTelegramBotConfigured` = hay token (basta para `bot:dev`); nuevo `isTelegramWebhookSecretConfigured`.
  `getTelegramBotUsername` ahora también guarda en caché los fallos (10 min): sin eso, si Telegram no responde, cada carga
  de Configuración esperaba hasta 3 s.
- Verificación: tipos, lint, 238 pruebas, build; prueba sin red del vínculo por `/start CODIGO` (actualización simulada
  con las llamadas a Telegram interceptadas: vincula, ya vinculado saluda, código usado rechazado, `/start` normal) y
  prueba de render con token falso (200; 2.ª carga 0,38 s gracias a la caché del fallo).
- Plan de pruebas: sección "Fase 12 — Telegram" (TG-01 a 12); CFG-01 ajustado a 6 pestañas.

**Resultado de 12.2 (2026-12-15).**
- `scripts/telegram-set-webhook.ts` (`npm run telegram:set-webhook`): `getMe`, valida el secreto (Telegram solo acepta
  `[A-Za-z0-9_-]{1,256}`: un secreto en base64 con `+ / =` fallaría → se recomienda `openssl rand -hex 32`) y exige HTTPS;
  registra `APP_URL/api/telegram/webhook` (o `--url`) con `secret_token` y `allowed_updates = message, callback_query`,
  publica `BOT_COMMANDS` (`setMyCommands`) y muestra `getWebhookInfo` (incluido el último error). `--info`, `--delete`,
  `--drop-pending`. Usa `process.env` directamente: **no necesita la BD** (se puede correr desde el Mac con los valores
  de producción).
- `scripts/telegram-dev-polling.ts` (`npm run bot:dev`): `getBot()` (mismo código que el webhook), publica los comandos y
  arranca long polling; Ctrl+C lo detiene limpio. Si el bot tiene un webhook registrado **se niega a arrancar** (quitarlo
  dejaría sin bot a producción) salvo con `--force`.
- Validaciones puras en `src/modules/telegram/setup.ts` (4 pruebas). `.env.example` y `docs/DEPLOYMENT.md` (sección 4.3,
  comandos y paso 8 de producción) actualizados.
- Verificación: tipos, lint, pruebas; los scripts responden bien sin token y llegan hasta la llamada a Telegram, pero
  **desde la red corporativa `api.telegram.org` está bloqueado** (ni `curl` conecta), así que la prueba real con un bot
  queda para el Mac (paso 12.5).

### Fase 13 — Cron diario ✅

| Paso | Descripción | Estado |
|---|---|---|
| 13.1 | `src/app/api/cron/daily/route.ts` (Bearer `CRON_SECRET`): `runDueRecurring` + `sendCdtReminders` + limpieza de borradores/códigos vencidos | ✅ (ver detalle abajo) |
| 13.2 | `vercel.json` con el cron `0 11 * * *` | ✅ (ver detalle abajo) |

**Resultado de 13.2 (2026-12-15).** `vercel.json` con `{"path": "/api/cron/daily", "schedule": "0 11 * * *"}`, revisado
contra la documentación actual de Vercel:
- **Hobby**: un cron diario está permitido, pero corre en cualquier minuto de esa hora (6:00–6:59 a. m. Bogotá). Solo corre
  en producción; sin redirecciones (la ruta no lleva barra final) y `dynamic = "force-dynamic"` (ya estaba).
- **Entregas duplicadas**: Vercel advierte que puede llamar dos veces la misma corrida. Recurrentes y limpieza ya eran
  idempotentes; los **recordatorios de CDT no** (13.1 lo había aceptado). Ahora sí: `TelegramLink.lastCdtReminderOn`
  (migración `telegram_cdt_reminder_day`) y `sendCdtReminders` "reclama" el día con un `updateMany` condicional antes de
  enviar; si el envío falla, libera el día para que una nueva llamada lo reintente. Nuevo contador `alreadySent`.
- `CRON_SECRET` viaja en un encabezado: `DEPLOYMENT.md` ahora lo genera con `openssl rand -hex 32` (antes `-base64`). Si
  se cambia en Vercel hay que volver a desplegar (cada despliegue guarda su copia). Paso 9 de Vercel ampliado (horario,
  logs en *Observability → Schedules → Cron Jobs*, prueba manual).
- Nota: Vercel ahora llama "legado" a los Cron Jobs y recomienda migrar a *Schedules* (con zona horaria); `vercel.json`
  sigue soportado. Queda en el backlog.
- `modules/cron/vercel-config.test.ts` (3 pruebas): horario, que la ruta exista como route handler y sin barra final, y
  que ningún cron corra más de una vez al día (Hobby rechazaría el despliegue).
- Verificación: tipos, lint, 253 pruebas, build; migración aplicada en la BD local; prueba de recordatorios con Telegram
  simulado y un CDT temporal que vence hoy: 1.ª corrida envía 1, 2.ª corrida 0 (`alreadySent` 1), envío fallido → día
  liberado, reintento → envía 1; datos temporales borrados. El cron real se verifica al publicar (paso 16.5).

**Resultado de 13.1 (2026-12-15).** `GET /api/cron/daily` (`src/app/api/cron/daily/route.ts`):
- Autorización `Authorization: Bearer CRON_SECRET` comparada en tiempo constante (`modules/cron/auth.ts`, 3 pruebas);
  sin `CRON_SECRET` responde 503 y nunca corre. Ruta ya pública en el proxy; `maxDuration` 60 s.
- `modules/cron/daily.ts` → `runDailyJobs(today)`: (1) `runDueRecurring` para todos los usuarios, (2) `sendCdtReminders`
  (no hace nada sin bot), (3) limpieza: `cleanupTelegramData` (códigos y borradores vencidos) y el nuevo
  `auth/cleanup.ts` (sesiones vencidas e intentos de inicio de sesión de más de 90 días; los recientes siguen como
  auditoría en Seguridad). Cada tarea aislada: si una falla se registra en el log y las demás corren; la respuesta es
  un JSON por tarea y 500 si alguna falló (visible en los logs de Vercel).
- Los recordatorios de CDT no guardan estado: si Vercel llamara dos veces el mismo día, llegarían dos veces (aceptado).
- Verificación: tipos, lint, 250 pruebas, build; con `next start`: sin encabezado / secreto malo → 401, POST → 405,
  correcto → 200; con datos vencidos sembrados la limpieza borró exactamente 1 código, 1 borrador, 1 sesión y 1 intento
  de hace 100 días (el de hace 10 días se conservó); segunda corrida → todo en 0. `DEPLOYMENT.md` sección 4.4 (cómo
  llamarlo en local) y paso 9 de Vercel.

### Fase 14 — Pulido UX y PWA ⬜

| Paso | Descripción | Estado |
|---|---|---|
| 14.1 | `loading.tsx`, `error.tsx` y `not-found.tsx` en la zona privada | ✅ (ver detalle abajo) |
| 14.2 | Manifest PWA (`app/manifest.ts`), íconos con la marca, `apple-icon` | ✅ (ver detalle abajo) |
| 14.3 | Revisión responsive en celular de todas las pantallas y en modo oscuro | ⬜ |
| 14.4 | Accesibilidad: foco, etiquetas, contraste; tabla alternativa en gráficas clave | ✅ (ver detalle abajo) |

**Resultado de 14.2 (2026-12-15).** PWA instalable con los íconos de la marca (billetera blanca sobre `#8847BA`, el mismo
glifo del logo de la barra lateral):
- `components/brand/brand-icon.tsx`: un solo dibujo para todos los íconos (`ImageResponse` de `next/og`, sin archivos de
  imagen que mantener).
- `app/icon.tsx` (`generateImageMetadata`: 32, 192 y 512 px, esquinas redondeadas), `app/apple-icon.tsx` (180 px,
  cuadrado: iOS redondea solo) y `app/icons/maskable/route.tsx` (512 px a sangre, billetera dentro de la zona segura del
  80 %; aparte para que el navegador no lo tome como favicon). Todos se generan en el build (estáticos).
- `app/favicon.ico`: era el logo por defecto de Next; ahora es la marca (16/32/48 px), generado con
  `npm run icons:favicon` (`scripts/generate-favicon.tsx`: PNG dentro de un contenedor ICO). Solo se vuelve a correr si
  cambia el ícono.
- `app/manifest.ts`: "Mis Finanzas" / "Finanzas", `lang` es-CO, inicia en `/resumen`, `display: standalone`, colores
  del fondo claro, íconos `any` + `maskable` y atajos a Movimientos y Cajitas. **Sin service worker** a propósito (no
  hace falta para instalar y no se guardan datos financieros sin conexión). El proxy ya dejaba públicos el manifest y
  `/icon…`; la CSP (`'self'`) los permite.
- Verificación: tipos, lint, build; con `next start` y sin sesión: manifest 200 (`application/manifest+json`), los 6
  íconos 200 `image/png`/`image/x-icon`, y el `<head>` incluye `manifest`, 4 `icon` y `apple-touch-icon`; revisados a
  ojo 32, 512 y maskable. La instalación real necesita HTTPS: se prueba en el celular al publicar (Fase 16).

**Resultado de 14.1 (2026-12-15).** Estados de carga, error y 404 (según la guía de Next 16: `error.tsx` recibe
`retry()` y `error: unknown`):
- `(app)/loading.tsx`: esqueleto (título, 4 tarjetas, 2 paneles) con `role="status"` y "Cargando…" para lectores de
  pantalla; la barra lateral y el encabezado siguen visibles mientras la página consulta la BD.
- `(app)/error.tsx` → `components/error-fallback.tsx`: "Algo salió mal", **Reintentar** (`retry`), "Ir al resumen" y el
  **código del error** (`digest`, para buscarlo en los logs de Vercel; en producción Next no envía el mensaje real).
- `app/error.tsx`: `(app)/error.tsx` no atrapa errores de su propio layout (p. ej. la BD caída al validar la sesión);
  este sí, con la misma pantalla. `app/global-error.tsx`: último recurso (errores del layout raíz), mínimo y en español.
- `(app)/not-found.tsx` → `components/not-found-state.tsx`: "No encontramos esta página" (cajita o fondo inexistente).
  **`(app)/[...ruta]/page.tsx`** llama `notFound()` para que una URL desconocida muestre el 404 dentro de la app, con la
  navegación (sin ella caía en el 404 raíz, sin barra lateral); las rutas concretas tienen prioridad. `app/not-found.tsx`
  queda como respaldo. Sin sesión, una URL desconocida redirige al login (proxy), como antes.
- Nota: con `loading.tsx` la respuesta empieza a enviarse antes de saber si la página existe, así que un 404 responde con
  estado HTTP 200 (Next lo documenta así); no importa aquí porque la app es privada y ya lleva `noindex`.
- Verificación: tipos, lint, 253 pruebas, build; con `next start` y una página temporal que fallaba a propósito (ya
  borrada): se ve "Cargando…", luego "Algo salió mal" con el código y **sin** el mensaje interno; `/cajitas/no-existe`,
  `/esto-no-existe` y `/a/b/c` muestran el 404 con la barra lateral. Los avisos "Minified React error #441" de la consola
  en ese caso son el error genérico que React crea en producción en lugar del mensaje del servidor (esperado).

**Resultado de 14.4 (2026-12-15).** Revisión de accesibilidad:
- **Contraste** (medido con la fórmula WCAG sobre los tokens de `globals.css`, claro y oscuro): todo el texto pasa 4,5:1
  salvo `--primary` en oscuro sobre las tarjetas (4,36:1) → pasa de `#a374d6` a `#ae84dd` (5,2:1; también `--ring` y
  `--sidebar-primary`; la serie 1 de las gráficas no cambia). El ítem activo del menú "Más" del celular usa
  `text-accent-foreground` (el morado sobre `bg-accent` no llegaba en oscuro).
- **Foco**: el anillo de los componentes shadcn pasa de `ring-ring/50` (2,1–2,5:1) a `ring-ring/80` (≥ 3:1). *(Corrección del 2026-12-15, al escribir DESIGN_SYSTEM.md: el reemplazo no había alcanzado `money-input`, `rate-input`, `input-otp` ni `calendar`, que siguieron al 50 %, ni el "Close" de `DialogFooter`; ya corregidos.)* Enlaces y
  botones propios (navegación, selector de íconos, `<summary>`, gráficas) tienen contorno sólido de 2 px; en la barra
  lateral oscura usa `--sidebar-ring` (#9bb1ff, 9:1). Enlace **"Saltar al contenido"** (primer Tab) hacia
  `<main id="contenido">` y `scroll-padding` para que el header fijo y la barra inferior no tapen el elemento con foco.
- **Etiquetas**: buscador, "Entidad" y "Origen" de Movimientos con nombre accesible; los atajos de fecha indican cuál está
  activo (`aria-pressed`); el selector de íconos de categoría dice el nombre en español ("Comida", "Mercado"…) en vez de
  la clave en inglés; botón de cerrar de diálogos y paneles: "Cerrar" (decía "Close"); `aria-current` también en el menú
  "Más". Revisados: todos los botones de solo ícono ya tenían `aria-label` y todos los `<Field>` asocian su etiqueta.
- **Gráficas**: `MonthlyTable` pasó a `components/charts/monthly-table.tsx` (admite % y valores vacíos) y ahora también
  acompaña las gráficas de saldo y tasa de **Cajitas** y **Fondos** ("Ver como tabla"); Resumen y Tableros ya la tenían, y
  la dona muestra sus valores en la lista. De paso, esas gráficas de saldo ahora usan la moneda de la cuenta (antes
  siempre pesos).
- Verificación: tipos, lint, 247 pruebas, build; render de Resumen, Cajita, Fondo, Movimientos y Configuración (200, tablas
  con `<caption>`, etiquetas presentes); en el navegador, el primer Tab muestra "Saltar al contenido" y tras él la
  gráfica recibe el foco con contorno visible y su tooltip.

### Fase 15 — Calidad y CI ✅

| Paso | Descripción | Estado |
|---|---|---|
| 15.1 | `npm run build` limpio | ✅ (ver detalle abajo) |
| 15.2 | Pruebas de integración de servicios contra BD local (liquidación de CDT, snapshots de fondo, trades) | ✅ (ver detalle abajo) |
| 15.3 | Playwright: humo (login → registrar gasto → aparece en Movimientos y Resumen) | ✅ (ver detalle abajo) |
| 15.4 | GitHub Actions: typecheck, lint, test, build | ✅ (ver detalle abajo) |
| 15.5 | Configuración de Prettier y formateo inicial | ✅ (ver detalle abajo) |

**Resultado de 15.5 (2026-12-15).** Prettier configurado y todo el código formateado:
- `.prettierrc.json`: `printWidth` **120** (se midió el cambio con 80, 100 y 120: con 120 cambian menos archivos, 161 frente
  a 201 y 223, porque es el ancho con el que ya estaba escrita la mayoría), comillas dobles y punto y coma (los valores
  por defecto) y `prettier-plugin-tailwindcss` (ya estaba instalado pero sin activar) con `globals.css` y ordenando
  también las clases dentro de `cn()` y `cva()`.
- `.prettierignore`: `docs/` (Markdown escrito a mano; Prettier realinearía cada tabla del plan de pruebas que se marca a
  mano), `AGENTS.md` (lo regenera `next dev`) y `package-lock.json`; lo de `.gitignore` ya se ignora solo.
- **Dos commits**: `f3362e5` solo con el formateo (183 archivos, sin cambios de lógica) y este con la configuración de uso.
  `.git-blame-ignore-revs` lista el primero para que `git blame` (y GitHub) muestre quién escribió cada línea y no el
  formateo; en local: `git config blame.ignoreRevsFile .git-blame-ignore-revs`.
- Riesgo revisado: el plugin reordena clases, y dentro de `cn()` la última de dos clases en conflicto gana. Se comparó
  con `cn` el resultado de las **1.094 cadenas de clases** antes y después: idéntico (la comparación sí detecta un caso
  como `px-2 px-4` → `px-4 px-2`).
- Uso: `npm run format` / `npm run format:check`; `npm run check` y la CI (trabajo de calidad) ahora también fallan si
  algo no está formateado.
- Verificación: `npm run check` desde cero (tipos, lint, formato, 253 pruebas, build), 22 de integración y la E2E pasan.

**Resultado de 15.4 (2026-12-15).** `.github/workflows/ci.yml` (push a `main`, pull requests y manual; cancela corridas
viejas de la misma rama; permisos de solo lectura; acciones `checkout`/`setup-node`/`upload-artifact` @v7, Node 24 con
caché de npm):
- **calidad** (sin BD): `npm ci` → `typecheck` → `lint` → `npm test` → `build` (= `npm run check`).
- **base-de-datos**: servicio `postgres:17` vacío, secretos de prueba generados con `openssl` en la corrida,
  `db:deploy` (las 3 migraciones desde cero), `test:integration` (22) y `test:e2e` (instala Chromium con sus
  dependencias; con `CI` Playwright compila y levanta la app y reintenta 1 vez); si falla, sube `playwright-report/` y
  `test-results/` como artefacto (7 días). La guardia de "solo base local" deja pasar `localhost` del servicio.
- Verificación (no se puede correr GitHub Actions desde aquí): `actionlint` 1.7.12 (binario oficial, SHA-256
  verificado) sin hallazgos; y **simulación local de los dos trabajos** en un clon nuevo **sin `.env`** con `CI=true`:
  calidad (tipos, lint, 253 pruebas, build) sin variables de BD; base-de-datos contra una instancia nueva y vacía de
  `prisma dev` con las mismas variables del workflow: 3 migraciones aplicadas, 22 de integración y la E2E pasan. La
  primera corrida real se verá al hacer push (pestaña *Actions*).

**Resultado de 15.3 (2026-12-15).** Prueba de humo en el navegador con **Playwright 1.66** (`npm run test:e2e`):
- `playwright.config.ts`: Chromium de escritorio, `es-CO` y hora de Bogotá; por defecto **compila y levanta la app con
  `next start`** en el puerto 3210 (lo mismo que corre en Vercel) contra la base de `.env`; con `E2E_BASE_URL` usa un
  servidor ya levantado. Traza y captura solo si falla. Salidas (`test-results/`, `playwright-report/`) en `.gitignore`.
- `e2e/global-setup.ts` + `scripts/e2e-user.ts`: crea con el código de la app un usuario `e2e-…` con contraseña aleatoria,
  entidades y categorías por defecto y "Ahorros E2E" (1.000.000) como cuenta predeterminada; al terminar lo borra con
  todo lo registrado. Solo contra una base local (guardia compartida con la integración en `src/test/local-db.ts`).
- `e2e/smoke.spec.ts` (por pasos): abrir `/movimientos` sin sesión → redirige al login → entrar → "Hola, Prueba E2E";
  "Registrar" → Gasto por defecto, monto 25.000, cuenta predeterminada, categoría Restaurantes y una nota única →
  guardar; **Movimientos** tiene la fila (categoría, cuenta, monto); **Resumen**: "Gastos del mes" $ 25.000 y la nota en
  "Últimos movimientos"; **Cuentas**: Ahorros E2E en 975.000. Navegación con la barra lateral (como un usuario).
- **Bug encontrado**: la limpieza fallaba siempre con *Server has closed the connection*. La base local de `prisma dev`
  acepta **10 conexiones en total** y el pool de `pg` abre hasta 10 por proceso: tras la navegación la app las tenía
  todas. Ahora `db.ts` usa máximo **5 por proceso** (`DATABASE_POOL_MAX`), lo que también evita agotarla con
  `npm run dev` + `npm run bot:dev` + Prisma Studio, y es más prudente con Neon en Vercel. Documentado en
  `.env.example` y `DEPLOYMENT.md` § 6.
- Verificación: 3 corridas seguidas desde un build limpio pasan (~4 s la prueba, ~27 s con el build) y no quedan
  usuarios `e2e-`; tipos, lint, 253 unitarias y 22 de integración. En esta red hubo que bajar Chromium con
  `NODE_OPTIONS=--use-system-ca` y borrar `.next` antes de cada build (OneDrive).

**Resultado de 15.2 (2026-12-15).** Pruebas de integración de los servicios contra la BD local
(`npm run test:integration`, 3 archivos, **22 pruebas**, ~2 s cada archivo):
- Infraestructura: `vitest.integration.config.mts` (solo `*.int.test.ts`, archivos en serie, una sola BD);
  `vitest.config.mts` las excluye, así `npm test` y la CI siguen sin necesitar BD. `src/test/integration/setup.ts` usa
  `TEST_DATABASE_URL` o `DATABASE_URL` y **se niega a correr si el host no es local** (evita tocar Neon; se puede forzar
  con `INTEGRATION_ALLOW_REMOTE=1`, p. ej. en una CI con su propia base). `fixtures.ts`: `setupTestUser()` crea un
  usuario `itest-…` con su entidad en `beforeAll` y lo borra en `afterAll` (todo cuelga del usuario con
  `onDelete: Cascade`; verificado: 0 usuarios de prueba quedan en la BD), `createBankAccount` y `balanceOf` (la misma
  consulta de saldos que la app). Las entradas pasan por los esquemas Zod, como en las acciones.
- **CDTs** (`cdts/cdt-liquidation.int.test.ts`, 6): apertura fondeada (banco −10 M, CDT 10 M, vencimiento calculado);
  liquidación (YIELD 450.000, TAX 18.000, TRANSFER del neto 10.432.000, CDT en 0, archivado y LIQUIDATED); no se liquida
  dos veces ni se elimina liquidado; revertir devuelve todo; renovar crea el nuevo fondeado, enlaza `renewedToId` y
  bloquea revertir el anterior hasta eliminar el renovado; fechas anteriores/futuras y destino en USD rechazados sin dejar
  movimientos a medias.
- **Fondos** (`funds/fund-snapshots.int.test.ts`, 8): rendimiento por extracto (incluido uno negativo), sin duplicar
  al guardar dos veces, editar un extracto intermedio reajusta el siguiente, cambiar la fecha mueve el rendimiento,
  borrar recalcula, un retiro con fecha anterior descuadra (`outOfSyncDates`) y `resyncFund` lo corrige; validaciones y
  apertura por transferencia.
- **Inversiones** (`investments/trades.int.test.ts`, 8): compras/ventas/dividendos mueven el efectivo exacto (con
  comisiones y retención), costo promedio y ganancia realizada (496.000), valoración con el último precio; no se vende
  de más ni al editar o borrar una compra (y nada cambia: atómico); editar un dividendo ajusta su movimiento; borrar una
  venta devuelve unidades; moneda distinta, fecha futura y ticker duplicado rechazados.
- Prueba de que detectan errores: con la línea que archiva el CDT al liquidar comentada, falla justo la prueba de
  liquidación (se restauró). La guardia se probó con una URL de Neon de ejemplo.
- Verificación: tipos, lint (el ayudante se llamaba `useTestUser` y la regla de hooks de React lo marcaba: ahora
  `setupTestUser`), 253 unitarias, 22 de integración.

**Resultado de 15.1 (2026-12-15).** Build limpio, sin cambios de código necesarios:
- `npm run build` en el repo: termina bien y sin advertencias (ni avisos de actualización de Next). `npm run check` desde
  cero (sin `.next` ni `next-env.d.ts`): todo pasa y sin advertencias.
- **Copia nueva del repo** (`git clone` en una carpeta temporal, `npm ci`, **sin `.env`**): `npm run build` también pasa;
  confirma que el build no depende de archivos locales sin versionar (`src/generated/prisma` sale del `postinstall`) ni
  de la base de datos o las variables de entorno (`env()` solo se valida al usarse). En esa copia, `npm run vercel-build`
  (lo que corre Vercel: `prisma generate` + `migrate deploy` + build) contra la BD local: 3 migraciones, ninguna
  pendiente, build OK; y las 253 pruebas y `tsc` pasan.
- `npm ci` en la red corporativa falla al bajar el motor de Prisma (*self-signed certificate*): es la inspección TLS de
  la red, no el proyecto; con `NODE_OPTIONS=--use-system-ca` pasa. Documentado en `DEPLOYMENT.md` § 6.
- `npm ci` avisa *peer dependency* de ESLint: los plugins que trae `eslint-config-next` 16.5.1 (react, import,
  jsx-a11y) declaran ESLint ≤ 9 y el proyecto usa 10. Se comprobó con un archivo de prueba que sus reglas sí corren
  (`react/jsx-key`, `react/no-unescaped-entities`, `jsx-a11y/alt-text`, `import/no-anonymous-default-export`,
  `@next/next/no-img-element`); se deja ESLint 10 y se anota en § 6.
- **`npm run typecheck` fallaba en una copia nueva** (sin `.next`): `PageProps`/`LayoutProps` son tipos que genera Next y
  solo existían tras un build o `next dev`. Ahora es `next typegen && tsc --noEmit` (importante para la CI, 15.4).
- Advertencia de Vite en las pruebas (*ESM syntax in a file loaded as CommonJS*): `vitest.config.ts` → `vitest.config.mts`.
- Para mantenerlo limpio: `npm run lint` ahora es `eslint --max-warnings 0` (cualquier advertencia falla) y nuevo
  `npm run check` = typecheck + lint + test + build (base de la CI del paso 15.4).

### Fase 16 — Despliegue (Vercel + Neon) ⬜

| Paso | Descripción | Estado |
|---|---|---|
| 16.1 | Subir el repo a GitHub (privado) | ⬜ |
| 16.2 | Crear proyecto en Vercel, Node 24, conectar **Neon** desde el Marketplace (crea `DATABASE_URL`) | ⬜ |
| 16.3 | Variables: `SESSION_SECRET`, `ENCRYPTION_KEY`, `APP_URL`, `CRON_SECRET`, `TELEGRAM_*`, `ANTHROPIC_API_KEY` (opcional) | ⬜ |
| 16.4 | Primer deploy (`vercel-build` aplica migraciones); crear usuario de producción ejecutando `user:create` con la `DATABASE_URL` de Neon desde tu máquina | ⬜ |
| 16.5 | Activar 2FA en producción; registrar webhook de Telegram; verificar el cron | ⬜ |

### Fase 17 — Documentación ⬜

| Paso | Descripción | Estado |
|---|---|---|
| 17.1 | `docs/DEVELOPMENT_PLAN.md` (este documento) | ✅ |
| 17.2 | `docs/ARCHITECTURE.md` (capas, módulos, flujo de una request, diagramas Mermaid, ER) — puede partir de las secciones 6–10 | ✅ (ver detalle abajo) |
| 17.3 | `docs/DEPLOYMENT.md` (local paso a paso y Vercel + Neon) — puede partir de la sección 5 y la Fase 16 | 🟡 parte local ✅ (macOS); la parte de Vercel + Neon se valida en la Fase 16 |
| 17.3b | `docs/PLAN_DE_PRUEBAS.md`: 146 casos manuales en navegador de las Fases 0–6 (bloqueados: 2FA/Configuración → Fase 8, operaciones de inversión → Fase 7) | ✅ |
| 17.4 | `docs/DATA_MODEL.md`, `docs/FINANCIAL_CALCULATIONS.md` (con ejemplos numéricos), `docs/SECURITY.md` (amenazas, 2FA, recuperación si pierdes el celular), `docs/TELEGRAM_BOT.md`, `docs/USER_GUIDE.md`, `docs/DESIGN_SYSTEM.md` (paleta y reglas de gráficas) | ✅ (ver detalle abajo) |
| 17.5 | `docs/adr/` (una ADR por decisión clave de la sección 6) y `README.md` raíz (hoy es el de la plantilla de Next) | ✅ (ver detalle abajo) |

**Resultado de 17.4 (2026-12-15).** Seis documentos nuevos, escritos en paralelo (uno por agente) y revisados contra el
código; los números de los ejemplos salen de ejecutar las funciones reales:
- `DATA_MODEL.md`: las 21 tablas y 12 enums por grupo (para qué existe cada tabla, campos, índices, `onDelete`, quién la
  escribe), reglas de integridad que cumple el código, migraciones, datos iniciales y la cascada al borrar un usuario.
- `FINANCIAL_CALCULATIONS.md`: tasas, saldos, cajitas (con cambio de tasa), CDTs (incluido el caso del plan: bruto
  $ 283.381,57), fondos (Dietz, E.A. implícita, mes negativo, descuadre), inversiones, TRM, tableros y recurrentes
  (días 29–31, febrero bisiesto); un mismo escenario encadenado entre secciones.
- `SECURITY.md`: modelo de amenazas (15 con su mitigación), autenticación, 2FA paso a paso, **recuperación si pierdes el
  celular**, secretos (qué pasa si se filtra cada uno y cómo rotarlo), entradas externas, encabezados, respaldos,
  checklist y limitaciones conocidas.
- `TELEGRAM_BOT.md`: puesta en marcha, vincular, sintaxis con 28 ejemplos pasados por el parser real, comandos, IA,
  recordatorios, 24 problemas frecuentes y sección técnica.
- `USER_GUIDE.md`: primeros pasos, navegación y cada pantalla en el orden del menú con los nombres reales de botones y
  campos, glosario (23 términos) y preguntas frecuentes (16).
- `DESIGN_SYSTEM.md`: tokens claro/oscuro, contrastes medidos (28 pares), formatos reales, componentes, reglas de
  gráficas, navegación, accesibilidad, marca e íconos.
- Verificación: 252 enlaces relativos y anclas entre todos los documentos comprobados con un script (slug de GitHub).
- **Correcciones que salieron de la revisión** (el código manda): en `ARCHITECTURE.md` y la ADR 0006, la sesión dura 14
  días desde el login (la BD extiende `expiresAt`, pero la cookie no se re-emite); la CSP no es "solo `'self'`"; el
  webhook responde 200 solo con el secreto válido; `requireUser()` está en las acciones y rutas privadas (webhook y cron
  usan su secreto). En el plan de pruebas: REG-04 (el diálogo se cierra), TG-09 (respuesta distinta con IA) y TG-12 (falta
  de `TELEGRAM_WEBHOOK_SECRET`). `DEPLOYMENT.md` paso 7 y la lista de migraciones de la sección 8 actualizados; comentario
  de `schema.prisma` que apuntaba a una carpeta inexistente. Y en código (commit aparte `094aee9`): el anillo de foco al
  80 % que el paso 14.4 no había aplicado en 4 componentes.
- **Hallazgos que quedan pendientes de decisión** (no se cambiaron en este paso): ver la sección 12 (riesgos).

**Resultado de 17.2 (2026-12-15).** `docs/ARCHITECTURE.md`, escrito a partir del código actual (no solo del plan):
visión general y principios; **diagrama de contexto** (navegador, Telegram, Vercel Cron, Neon, Claude); **capas** y la regla
de qué va en `domain`/`schemas`/`queries`/`service`/`actions`; estructura de carpetas actualizada; tabla de módulos y
**grafo de dependencias real** (sacado de los `import` entre módulos); **5 diagramas de secuencia** (ver una página,
registrar un movimiento, login con 2FA, mensaje al bot, cron diario); **modelo de datos** en 3 diagramas ER (libro
contable, productos, el resto) con la tabla de efectos por tipo de movimiento; dinero/fechas/monedas; seguridad;
pirámide de pruebas y CI; receta para agregar una sección.
- Los nombres usados (acciones, funciones, tablas, cookies, límites) se revisaron contra el código; una afirmación que no
  era cierta ("valida que las cuentas estén activas" al crear un movimiento) se corrigió antes de guardar.
- Los **12 diagramas Mermaid** se validaron con `mermaid` 11 en Chromium (*parse* + *render*): 2 fallaban por un `;` dentro
  del texto de un mensaje de secuencia (Mermaid lo toma como fin de instrucción) y se corrigieron; se revisaron a ojo el
  grafo de módulos y el ER del libro.
- La sección 7 de este plan tenía un árbol de carpetas desactualizado: ahora remite a `ARCHITECTURE.md`.

**Resultado de 17.5 (2026-12-15).** `docs/adr/` con **15 ADR** (contexto, decisión, consecuencias, alternativas y
referencias al código) para las decisiones clave de la sección 6 y las de las Fases 14–15: monolito Next.js, Postgres +
Prisma + `adapter-pg`, libro contable unificado, saldos calculados en SQL, dinero/tasas/fechas, autenticación propia con
2FA, Server Actions con `authedAction`, liquidación manual de CDT, cuadre de fondos por extracto, inversiones con precios
manuales, bot con parser determinista + IA con confirmación, cron diario idempotente, sistema visual accesible, pruebas
en tres niveles y PWA sin service worker. `docs/adr/README.md` (índice con el mapa a D-n, decisiones menores que siguen en
el plan y cómo agregar una ADR) y `plantilla.md`. Fechas tomadas del historial de git.
- `README.md` raíz reescrito (era el de la plantilla de Next): qué hace la app, tecnología, arranque rápido, comandos,
  índice de toda la documentación, estado y la insignia de la CI.
- Verificación: cada afirmación de las ADR revisada contra el código (índices, sesión, respaldo del precio de la última
  operación, interés causado, etc.); enlaces y anclas comprobados (0 rotos); README formateado con Prettier.

### Fase 18 — Tarjetas de crédito y débito ⬜

**Objetivo:** registrar tarjetas de crédito y débito, los gastos hechos con cada una, los extractos (fecha de corte,
saldo facturado, pago mínimo, fecha límite) y los pagos de las de crédito (**pago mínimo, pago total o abono**), con
fechas de corte editables en cualquier momento, e integrarlo con Movimientos, Cuentas, Recurrentes, Resumen, Tableros,
el cron y el bot de Telegram.

**Diseño** (confirmado en 18.0: D-27 a D-30 y [ADR 0016](adr/0016-tarjetas-en-el-libro-contable.md)):
- **Tarjeta de crédito = una cuenta nueva de tipo `CREDIT_CARD`** dentro del libro contable (D-5): su saldo es **negativo
  cuando hay deuda**. Así funcionan sin casos especiales el historial, los filtros, el CSV y el patrimonio (que ya resta
  los saldos negativos).
- **Tarjeta de débito = medio de pago de una cuenta existente** (banco o billetera): el gasto sale de esa cuenta y el
  movimiento guarda qué tarjeta se usó (`Transaction.cardId`), para filtrar y comparar por tarjeta.
- **Compra con tarjeta de crédito = `EXPENSE` sobre la cuenta de la tarjeta, en la fecha de la compra** (cuenta como
  gasto ese mes). **Pagar la tarjeta = `TRANSFER`** de la cuenta de origen a la tarjeta: no es un gasto, así no se cuenta
  dos veces. Intereses y cuota de manejo = `FEE`; devoluciones = `INCOME` (categoría "Reembolsos"); avances en
  efectivo = `TRANSFER` de la tarjeta a la cuenta o al efectivo.
- **Ciclo de facturación con historial** (como las tasas de las cajitas): día de corte y día límite de pago (fijo en el
  mes o "N días después del corte") con "aplica desde"; editar las fechas no reescribe extractos ya cerrados.
- **Extracto por periodo**: la app calcula el saldo facturado al corte; el **pago mínimo se toma del extracto del banco**
  (la app no puede calcularlo exacto: depende de cuotas e intereses del banco) y se puede editar el saldo para cuadrar.
- **Pagos con tipo**: *Pago mínimo* (el mínimo pendiente del extracto), *Pago total* (saldo facturado pendiente, o la
  deuda total incluida la del periodo en curso) y *Abono* (monto libre); quedan enlazados al extracto que pagan y el
  estado del extracto (pendiente, mínimo cubierto, parcial, pagado, vencido) se deriva de esos pagos.
- **Seguridad**: de la tarjeta solo se guardan nombre, franquicia, entidad y **últimos 4 dígitos (opcional)**. Nunca el
  número completo, la fecha de vencimiento del plástico ni el CVV.

**Decisiones confirmadas con el usuario el 2026-12-15** (paso 18.0; todas coinciden con la recomendación):

| # | Pregunta | Respuesta |
|---|---|---|
| 1 | ¿El gasto con tarjeta de crédito cuenta el día de la compra o cuando se paga la tarjeta? | El día de la compra (el pago es una transferencia) |
| 2 | ¿El pago mínimo lo calcula la app o se copia del extracto del banco? | Del extracto (la app sugiere "saldo facturado" como total) |
| 3 | ¿Intereses y cuota de manejo cuentan en "Gastos del mes"? | Aparte, como gasto financiero (D-9), y visibles en Tableros |
| 4 | ¿Compras diferidas a cuotas desde el inicio? | No: queda el paso opcional 18.13 para después de usar lo básico |
| 5 | ¿Fecha límite de pago como día fijo del mes o N días después del corte? | Permitir las dos (el banco define cuál) |
| 6 | ¿Compras en dólares (cupo internacional)? | Registrar el valor en pesos que cobra el banco; cupo en USD al backlog |
| 7 | ¿Generar el extracto automáticamente el día de corte (cron) o solo a mano? | Automático e idempotente, editable a mano |
| 8 | ¿Pagar la tarjeta desde Telegram? | Sí, siempre con borrador y confirmación (como la IA) |

| Paso | Descripción | Estado |
|---|---|---|
| 18.0 | **Decisiones y ADR**: confirmar con el usuario la tabla de arriba; `docs/adr/0016-tarjetas-en-el-libro-contable.md` (contexto, decisión, alternativas: cuenta aparte vs. "medio de pago" puro, gasto al comprar vs. al pagar); D-27 a D-30 en la sección 6; requisito 13 cerrado en la sección 3; índice de `docs/adr/README.md` | ✅ (ver detalle abajo) |
| 18.1 | **Modelo de datos y migración**: `AccountType.CREDIT_CARD`; enums `CardKind` (`CREDIT`, `DEBIT`), `CardNetwork` (`VISA`, `MASTERCARD`, `AMEX`, `OTHER`), `CardPaymentKind` (`MINIMUM`, `STATEMENT_TOTAL`, `FULL_BALANCE`, `PARTIAL`); tablas `Card` (userId, kind, name, network, last4?, institutionId?, accountId: la cuenta `CREDIT_CARD` propia o la cuenta de banco/billetera que debita, creditLimit?, archived), `CardCycle` (cardId, effectiveFrom, closingDay 1–31, dueDay? o dueDaysAfterClosing?), `CardStatement` (cardId, periodStart, closingDate, dueDate, statementBalance, minimumPayment?, source `SYSTEM`/`WEB`), `CardPayment` (transactionId único, statementId?, kind); `Transaction.cardId` (`SetNull`); índices y `onDelete: Cascade` desde `User`. `ledger.ts`: etiqueta y ruta del tipo nuevo (no entra en `BASIC_ACCOUNT_TYPES`). Verificación: `npm run db:migrate`, `prisma validate`, tipos y pruebas existentes | ✅ (ver detalle abajo) |
| 18.2 | **Dominio puro con pruebas** (`modules/cards/domain/`): fecha de corte de un mes (días 29–31 en meses cortos → último día), ciclo vigente según historial, a qué periodo pertenece una compra, fecha límite (día fijo o N días después del corte, cruce de mes y año), saldo facturado y deuda del periodo en curso, cupo disponible, montos de cada tipo de pago, estado del extracto a partir de los pagos (incluido "vencido" y "mínimo no cubierto") y validaciones (abono > 0 y ≤ deuda; aviso si es menor al mínimo). Meta: ≥ 30 pruebas | ✅ (ver detalle abajo) |
| 18.3 | **Servicio de tarjetas y ciclos**: crear tarjeta (crédito: crea su cuenta `CREDIT_CARD`, el ciclo inicial y la deuda inicial opcional como saldo de apertura; débito: valida que la cuenta sea banco o billetera), editar, archivar y borrar (solo sin movimientos); **cambiar fechas de corte** con "aplica desde" (recalcula solo el extracto abierto); cargos del banco (intereses y cuota de manejo como `FEE`) y devoluciones. Queries `listCards`, `getCardDetail`. `schemas.ts` + `actions.ts` con `authedAction`. Pruebas de integración (`cards/cards.int.test.ts`) | ✅ |
| 18.4 | **Extractos y pagos**: `closeStatement` (crea o actualiza el extracto de un periodo con el saldo al corte; idempotente), registrar los datos del extracto del banco (saldo y pago mínimo), **`payCard`** (*Pago mínimo*, *Pago total* del extracto, *Pago total* de la deuda o *Abono*, desde una cuenta y en una fecha → `TRANSFER` + `CardPayment` en una sola transacción de BD), deshacer un pago; una transferencia normal hacia la tarjeta hecha desde Movimientos se toma como abono al extracto abierto. Contrato `getCardsOverview(userId)` para Resumen. Pruebas de integración: compra → corte → mínimo → abono → total; cambio de fecha de corte; tarjeta de débito sin pasivo; nada a medias si algo falla | ✅ |
| 18.5 | **Pantalla Tarjetas** (`/tarjetas`, en `NAV_ITEMS` después de Cuentas): tarjetas de crédito con deuda, cupo disponible (barra), próximo corte, fecha límite, pago mínimo y estado (texto + ícono, no solo color); tarjetas de débito con su cuenta y el gasto del mes. Diálogos: *Nueva tarjeta*, *Editar*, *Fechas de corte* (con "aplica desde" y el historial), *Registrar extracto*, **Pagar tarjeta** (opciones *Pago mínimo* / *Pago total* / *Abono* con montos prellenados, cuenta de origen y fecha), *Cargo del banco*. Detalle `/tarjetas/[id]`: extractos con su estado, movimientos del periodo y gráfica de la deuda por mes con "Ver como tabla" | ✅ |
| 18.6 | **Integración con lo existente**: formulario *Registrar* con "Pagar con" (cuenta o tarjeta: la de débito usa su cuenta y guarda `cardId`; la de crédito usa su cuenta `CREDIT_CARD`); Movimientos (filtro "Tarjeta", insignia en la fila, columna "Tarjeta" en el CSV); Cuentas (las tarjetas de crédito como deudas, enlazadas a su pantalla); Recurrentes (suscripciones cargadas a una tarjeta de crédito); validaciones del servicio de movimientos para el tipo nuevo; cuadrar saldo de una tarjeta | ✅ |
| 18.7 | **Resumen y Tableros**: widget "Tarjetas" en Resumen (deuda total, próximo pago y mínimo, alertas de vencidas); patrimonio con la deuda de tarjetas como pasivo (comprobar total, distribución por tipo y por entidad, e historial); flujo de caja sin doble conteo (verificado con una prueba); Tableros: gasto por tarjeta y mes, intereses y cuotas de manejo pagados, evolución de la deuda; tablas alternativas en cada gráfica nueva | ✅ |
| 18.8 | **Telegram**: `@tarjeta` por nombre, últimos 4 dígitos (`@4321`) o franquicia (`@visa`) en la coincidencia difusa (la de débito registra en su cuenta con `cardId`; `CREDIT_CARD` entra en las cuentas del chat); comando `/tarjetas` (deuda, cupo, corte, fecha límite, mínimo y estado); **pagar desde el chat** (`pago tarjeta visa minimo` / `total` / `200k` + `@cuenta de origen`) siempre como borrador con botones de confirmación, y "↩️ Deshacer"; tarjetas en el contexto de la IA; `BOT_COMMANDS`, `HELP_TEXT` y pruebas del parser y los mensajes | ✅ |
| 18.9 | **Cron y recordatorios**: en `runDailyJobs`, cerrar los extractos cuyo corte ya pasó (idempotente y recupera cortes perdidos); recordatorio por Telegram N días antes de la fecha límite (por defecto 3, configurable en Preferencias) y el mismo día, y aviso de pago vencido o mínimo no cubierto; marcado por extracto antes de enviar (como `lastCdtReminderOn`) para no duplicar; pruebas | ✅ |
| 18.10 | **Pruebas E2E y plan de pruebas**: nueva prueba de humo (crear tarjeta de crédito → gasto con la tarjeta → pago mínimo → ver deuda en Tarjetas y Resumen); `docs/PLAN_DE_PRUEBAS.md`: sección "Fase 18 — Tarjetas" (TAR-01…: crear, fechas de corte, registrar con tarjeta, extracto, los tres pagos, deshacer, Telegram, recordatorios, Resumen/Tableros, celular y modo oscuro) y tabla resumen recalculada | ✅ |
| 18.11 | **Documentación técnica**: `DATA_MODEL.md` (tablas, enums, campos, reglas de integridad y migración nuevas), `ARCHITECTURE.md` (módulo `cards` en la tabla y el grafo de dependencias, ER de §7.2, cron de §6.5), `FINANCIAL_CALCULATIONS.md` (ciclo de facturación, extracto, cupo, los tres tipos de pago y estados, con ejemplos calculados con las funciones reales), `SECURITY.md` (qué datos de tarjeta se guardan y cuáles nunca; montos en los recordatorios de Telegram), `DESIGN_SYSTEM.md` (estados de pago, cómo se muestra una deuda, gráficas nuevas), `DEPLOYMENT.md` (migración nueva y `db:deploy`), y este plan (secciones 3, 6, 8, 9 y 10: contratos de `cards`) | ✅ |
| 18.12 | **Documentación de usuario**: `USER_GUIDE.md` (pantalla Tarjetas, registrar con tarjeta, fechas de corte, registrar extracto, pagar con mínimo/total/abono, glosario: fecha de corte, fecha límite, pago mínimo, cupo, avance, cuota de manejo; preguntas frecuentes como "¿por qué pagar la tarjeta no es un gasto?"), `TELEGRAM_BOT.md` (`@tarjeta`, `/tarjetas`, pagos con confirmación, recordatorios, con ejemplos pasados por el parser real) y `README.md` (funcionalidades). Comprobar enlaces y anclas de todos los documentos | ✅ |
| 18.13 | *(Opcional, decidir después de usar 18.1–18.12)* **Compras diferidas a cuotas**: número de cuotas y tasa por compra, tabla de amortización, cuota del mes dentro del extracto e intereses causados; si no se hace, pasa al backlog | ✅ |

**Resultado de 18.0 (2026-12-15).** El usuario respondió las 8 preguntas (tabla de arriba; todas como la recomendación):
- `docs/adr/0016-tarjetas-en-el-libro-contable.md`: contexto con las respuestas, la decisión (tabla de qué movimiento
  genera cada operación de una tarjeta), consecuencias a vigilar (el tipo nuevo debe entrar explícitamente en cada lista
  de tipos; mostrar la deuda como "Debes $ X"; enlazar la `TRANSFER` de pago al extracto correcto) y alternativas
  descartadas (tarjeta solo como medio de pago, gasto al pagar, mínimo calculado por la app, tabla aparte).
- Sección 6: **D-27** (tarjetas en el libro), **D-28** (ciclo con historial), **D-29** (extractos y pagos), **D-30**
  (intereses y cuota de manejo como gasto financiero). Sección 3: decisión cerrada. Índice de `docs/adr/README.md`.
- Sin cambios de código. Siguiente: 18.1 (modelo de datos y migración).

**Resultado de 18.1 (2026-12-15).** Migración `20261215213507_cards` (**solo agrega**: tablas, enums, un valor de enum y
una columna opcional; no toca datos existentes):
- `AccountType.CREDIT_CARD` (etiqueta "Tarjeta de crédito", ruta `/tarjetas` en `ledger.ts`; **no** entra en
  `BASIC_ACCOUNT_TYPES`). Enums `CardKind`, `CardNetwork` y `CardPaymentKind`.
- `Card` (ficha: kind, name, network, `last4` VARCHAR(4) opcional, entidad, `accountId` = su cuenta `CREDIT_CARD` o la
  cuenta que debita, `creditLimit`, archived); `CardCycle` (historial con `@@unique([cardId, effectiveFrom])`, día de corte,
  `dueDay` **o** `dueDaysAfterClosing`); `CardStatement` (`@@unique([cardId, closingDate])`, saldo facturado, pago mínimo
  del banco, `source` SYSTEM/WEB para que el cron no pise lo editado y `lastReminderOn` para los recordatorios de 18.9,
  incluido ya para no hacer otra migración); `CardPayment` (`transactionId` único, `statementId` opcional, kind);
  `Transaction.cardId` con índice `(cardId, date)`.
- Al borrar: el usuario borra todo en cascada; la ficha de una tarjeta borra ciclos y extractos y deja sus movimientos
  con `cardId = null`; borrar la cuenta de una tarjeta de débito borra la ficha; borrar un extracto deja los pagos sin
  extracto. Rangos (día 1–31, exactamente uno de `dueDay`/`dueDaysAfterClosing`, `last4` de 4 dígitos) se validan en el
  código (18.2–18.3), como el resto de reglas del proyecto.
- Lugares que listan tipos de cuenta sin ser exhaustivos (formularios y bot con `BASIC_ACCOUNT_TYPES`/`CHAT_ACCOUNT_TYPES`,
  inversiones, patrimonio): no cambian aquí porque aún no puede existir una tarjeta; se integran en 18.6–18.8.
- Verificación: `prisma validate`, migración aplicada en la BD local, tipos, lint, formato, 272 unitarias, build, E2E y
  `cards/cards-schema.int.test.ts` (4 pruebas contra la BD: la deuda sale del libro —saldo inicial −500.000, compra
  120.000, abono 200.000 → −420.000—, restricciones únicas, borrado de la ficha y de la cuenta de débito).

**Resultado de 18.2 (2026-12-15).** Dominio puro de tarjetas en `src/modules/cards/domain/` (**44 pruebas**):
- `cycle.ts`: `validateCycleRule` (corte 1–31; exactamente uno de día fijo 1–31 o 1–60 días después del corte),
  `dayInMonth` (corte 31 → último día; 29/02 en bisiesto), `cycleOn` (regla vigente), `closingDatesBetween` (cada regla
  del historial genera los cortes desde su "aplica desde" hasta la siguiente: en el mes del cambio puede haber dos cortes,
  y un cambio a un día ya pasado ese mes empieza el mes siguiente), `nextClosingOnOrAfter`/`previousClosingBefore`,
  `dueDateFor` (N días después, o el primer día fijo después del corte, cruzando mes y año), `periodEndingOn` y
  `statementPeriodFor` (del día siguiente al corte anterior hasta el corte inclusive: una compra del día de corte entra en
  ese extracto), `closedPeriodsBetween` (cortes anteriores a hoy, para que el cron recupere los perdidos; el día de corte
  el periodo sigue abierto).
- `statement.ts`: `debtFromBalance`/`creditInFavor` (deuda = −saldo de la cuenta `CREDIT_CARD`), `availableCredit` y
  `creditUsedPct` (negativo/>100 % sobre el cupo), `statementState` (estado **derivado** de los pagos: sin saldo,
  pendiente, parcial, mínimo cubierto —también después de la fecha límite—, pagado o vencido; sin mínimo conocido solo
  el pago total lo deja al día; el mínimo nunca supera el saldo), `paymentOptions` (montos de mínimo, total del
  extracto y deuda total, nunca más que la deuda; el abono lo escribe la persona), `checkPayment` (> 0, ≤ deuda; aviso
  si un abono queda por debajo del mínimo) e `isValidLast4`.
- `labels.ts`: etiquetas en español de tipo de tarjeta, franquicia, tipo de pago y estado del extracto.
- Las pruebas detectan errores: con "vencido el mismo día límite" o sin cortar por el historial fallan 4 (se restauró).
- Verificación: tipos, lint, formato y 316 pruebas unitarias.

**Resultado de 18.3 (2026-12-15).** Servicio de tarjetas en `src/modules/cards/` (`schemas.ts`, `service.ts`,
`queries.ts`, `actions.ts`):
- **Crear**: crédito → en una transacción crea la cuenta `CREDIT_CARD` (saldo de apertura = −deuda inicial, fecha de
  apertura = "registrada desde", COP), la ficha y la primera regla del ciclo; débito → solo la ficha, ligada a una cuenta
  de banco o billetera activa. El nombre no se repite entre tarjetas activas (sin mayúsculas ni tildes:
  `normalizeText` pasó a `src/lib/text.ts` y `telegram/matching.ts` la re-exporta).
- **Ciclo**: en el formulario, día de corte + "día fijo" o "N días después" (`dueMode`/`dueValue`, validado con
  `validateCycleRule`). `setCardCycle` agrega o reemplaza la regla de una fecha "aplica desde"; no puede aplicar antes
  del inicio de la tarjeta ni en o antes del último extracto cerrado (los extractos cerrados no se recalculan; el
  periodo abierto se deriva del historial). `deleteCardCycle` no borra la única ni la primera regla, ni una que ya
  cerró extractos.
- **Cargos del banco** (`recordCardCharge`, solo crédito, no archivada, sin fecha futura): intereses, cuota de manejo y
  otros cargos → `FEE` sin categoría; devolución o reverso → `INCOME` en "Reembolsos". Todos llevan `cardId` y una nota
  por defecto ("Intereses · Visa Oro").
- **Editar** (crédito: renombra su cuenta y cambia la entidad; débito: puede cambiar de cuenta), **archivar** (la de
  crédito archiva su cuenta; reactivar revisa el nombre) y **borrar** solo sin movimientos (la de crédito con su cuenta;
  la de débito deja la cuenta).
- Queries: `listCards` (deuda, saldo a favor, cupo disponible y % usado, regla vigente, periodo abierto y último extracto
  con su estado; débito: gasto del mes hecho con ella) y `getCardDetail` (más historial del ciclo, extractos y
  movimientos: los de la cuenta para crédito, los de `cardId` para débito con `listCardTransactions`).
- `cards/cards.int.test.ts`: **13 pruebas** contra la BD. Detectan errores: sin archivar la cuenta o permitiendo una
  regla el mismo día de un corte cerrado fallan 3 (se restauró).
- Verificación: `npm run check` (tipos, lint, formato, unitarias, build) y `npm run test:integration` (45 pruebas).

**Resultado de 18.4 (2026-12-15).** Extractos y pagos en `src/modules/cards/statements.ts`:
- `closeStatement(userId, cardId, closingDate)`: solo en una fecha de corte del historial y ya llegada; saldo
  facturado = deuda de la cuenta de la tarjeta al corte (incluido ese día; es toda la deuda, también la no pagada del
  extracto anterior), con periodo y fecha límite del dominio. Idempotente: un extracto automático (`SYSTEM`) se
  recalcula al cerrarlo de nuevo (compras registradas tarde); uno con datos del banco (`WEB`) no se toca. Para leer el
  saldo dentro de la transacción de BD se agregó `accountBalanceAsOf(client, accountId, asOf)` en `accounts/queries`.
- `recordStatement`: datos del extracto del banco (saldo opcional —sin él queda el calculado— y pago mínimo ≤ saldo);
  lo crea si faltaba y queda `WEB`.
- `payCard` (*Pago mínimo*, *Pago total del extracto*, *Pago total de la deuda*, *Abono*; desde banco, billetera,
  efectivo o cajita activos en la moneda de la tarjeta; sin fecha futura) → `TRANSFER` con `cardId` + `CardPayment`
  en una sola transacción de BD. El extracto que paga es el último corte antes de la fecha del pago (si aún no estaba
  cerrado, se cierra ahí mismo); el pago se enlaza mientras a ese extracto le falte algo, si no queda para el periodo
  abierto. Sin monto, mínimo y totales usan lo que falta (`paymentOptions`); errores claros si no hay extracto, no hay
  mínimo registrado, el mínimo ya está cubierto o el extracto ya está pagado; devuelve el aviso de `checkPayment` si un
  abono queda por debajo del mínimo. `undoCardPayment` borra la transferencia y su enlace.
- **Transferencias desde Movimientos** (y bot y recurrentes): `createTransaction`/`updateTransaction` llaman
  `syncCardPayment` en la misma transacción: una transferencia hacia una tarjeta de crédito es un *Abono* enlazado con
  la misma regla (con su `cardId`); si se edita para otro destino, pierde el enlace. Un avance (desde la tarjeta) no es
  pago. En pagos entre monedas el extracto cuenta lo que llega a la tarjeta.
- Contrato `getCardsOverview(userId)` (sección 10) para Resumen. Acciones `recordStatementAction`, `payCardAction`,
  `undoCardPaymentAction`.
- `cards/statements.int.test.ts`: **10 pruebas** (compra → corte → mínimo → abono → total del extracto → total de la
  deuda → deshacer; recalcular y datos del banco; nada a medias —ni el extracto que el pago habría cerrado—; cambio de
  fecha de corte; débito sin pasivo; resumen). Detectan errores: enlazando pagos a extractos ya pagados o sin
  sincronizar al editar fallan 5 (se restauró).
- Pendiente para 18.9: el cron cierra los cortes que falten; mientras, se cierran al pagar o al registrar el extracto.
- Verificación: `npm run check` (316 unitarias, build), `npm run test:integration` (55) y `npm run test:e2e`.

**Resultado de 18.5 (2026-12-15).** Pantalla `/tarjetas` (en el menú después de Cuentas) y detalle `/tarjetas/[id]`:
- **Lista**: deuda total, cupo disponible y próximo pago (el mínimo pendiente, o el total si no hay mínimo, con la
  fecha límite más cercana); una tarjeta por cada crédito con deuda (o saldo a favor), barra del cupo usado (con el %
  en texto; en rojo y "sobre el cupo" si se pasa), próximo corte, fecha límite, saldo del extracto, pago mínimo y estado
  con texto + ícono; tarjetas de débito con su cuenta y el gasto del mes; archivadas aparte.
- **Diálogos** (`modules/cards/components/`): *Nueva tarjeta* (crédito o débito; solo últimos 4 dígitos, nunca el número
  completo), *Editar*, *Fechas de corte* ("aplica desde"; el detalle muestra el historial con vigente/programada y
  permite borrar reglas), *Registrar extracto* (cortes ya pasados con su saldo calculado o estimado), **Pagar tarjeta**
  (*Pago mínimo* / *Pago total del extracto* / *Pago total de la deuda* / *Abono* con montos prellenados, los no
  disponibles deshabilitados con el motivo; aviso en vivo si un abono queda bajo el mínimo; "Deshacer" en el aviso) y
  *Cargo del banco*.
- **Detalle**: deuda, cupo, próximo corte; gráfica de la deuda al cierre de cada mes con "Ver como tabla"; extractos con
  su estado (cada corte enlaza a Movimientos filtrado por su periodo); historial de fechas de corte; movimientos del
  periodo abierto. Débito: gasto del mes y movimientos hechos con la tarjeta.
- Mientras no exista el cron (18.9), el último corte pasado sin extracto se muestra **estimado** (`unclosed` en
  `listCards`, con la deuda a esa fecha) para prellenar el pago; se cierra al pagar o al registrar el extracto.
- Corrección de 18.4 encontrada al probar: el día de corte el periodo sigue abierto, así que `closeStatement` ahora exige
  que el corte ya haya pasado (antes aceptaba el mismo día y el diálogo lo ofrecía). Prueba nueva en
  `statements.int.test.ts`.
- Probado en el navegador con un usuario temporal (ya borrado): crear, registrar extracto, pagar total y abono bajo el
  mínimo, cambiar fechas de corte, cargo del banco, editar, archivar/restaurar y el detalle de débito. No revisé con
  capturas el celular ni el modo oscuro.
- Verificación: `npm run check` (316 unitarias, build), `npm run test:integration` (55) y `npm run test:e2e`.

**Resultado de 18.6 (2026-12-16).** Las tarjetas entran en el resto de la app:
- **Movimientos (servicio)**: ingresos y gastos aceptan `cardId`; la tarjeta debe ser propia, activa y de esa cuenta
  (débito: su cuenta; crédito: su cuenta `CREDIT_CARD`). Si no se elige y la cuenta es la de una tarjeta de crédito, la
  tarjeta se deduce (así quedan marcados lo del bot y los recurrentes); en una transferencia desde la tarjeta (avance)
  queda la de origen y el pago lo sigue marcando `syncCardPayment`. Editar puede cambiar o quitar la tarjeta.
- **Registrar**: en un gasto, "Cuenta" pasa a **"Pagar con"** (`PaymentMethodSelect`): tarjetas de crédito, de débito
  (con su cuenta) y cuentas; las cuentas de tarjetas de crédito no se repiten como cuentas. Ingresos y transferencias
  siguen con el selector de cuentas (incluye las de tarjetas, para devoluciones y avances).
- **Movimientos (pantalla)**: filtro "Tarjeta" (crédito/débito, también archivadas), insignia "•••• 4321" (o el nombre)
  en la fila y columna "Tarjeta" en el CSV.
- **Cuentas**: sección "Tarjetas de crédito (deudas)" con lo que se debe (o el saldo a favor), enlazada a cada tarjeta, y
  el total de deuda en el encabezado; no se suma al disponible.
- **Recurrentes**: un gasto recurrente se puede cargar a una tarjeta de crédito (suscripciones) y cada movimiento creado
  lleva la tarjeta; un ingreso recurrente a una tarjeta de crédito no se permite (ni se ofrece en el formulario).
- **Cuadrar deuda** (menú de la tarjeta): "el banco dice que debo X" → `adjustCardDebt` crea el `ADJUSTMENT` por la
  diferencia en la cuenta de la tarjeta (reutiliza `adjustBalance`); el diálogo recomienda "Cargo del banco" si la
  diferencia son intereses o cuota de manejo.
- El bot pasa `cardId: null` (la tarjeta se deduce de la cuenta); `@tarjeta` llega en 18.8. El patrimonio y los
  tableros con tarjetas se revisan en 18.7.
- `cards/cards-ledger.int.test.ts`: **7 pruebas**. Detectan errores: sin deducir la tarjeta o sin validar su cuenta
  fallan 4 (se restauró). Se actualizaron la prueba unitaria de filtros (campo `cards`) y la E2E (el campo se llama
  "Pagar con").
- Probado en el navegador con un usuario temporal (ya borrado): "Pagar con", insignia, filtro y edición en Movimientos,
  la sección de Cuentas, cuadrar deuda y el formulario de recurrentes.
- Verificación: `npm run check` (316 unitarias, build), `npm run test:integration` (62) y `npm run test:e2e`.

**Resultado de 18.7 (2026-12-16).** Tarjetas en Resumen y Tableros:
- **Patrimonio con pasivos** (`dashboard/domain/net-worth.ts`, `LIABILITY_TYPES`): las tarjetas de crédito restan del
  total y se reportan en `liabilities`; **no entran en la distribución por entidad** (antes la deuda de una tarjeta
  "achicaba" el saldo del banco de la misma entidad); por tipo quedan con valor negativo para que el historial cuadre
  con el total. Resumen: "Patrimonio hoy" muestra "Activos − deudas", la dona reparte los **activos** y debajo dice la
  deuda de tarjetas y el patrimonio neto.
- **Widget "Tarjetas" en Resumen** (solo con tarjetas de crédito): lo que se debe (cuenta solo las tarjetas con deuda),
  próximo pago (mínimo o total, y "vencido el …" si pasó la fecha) y aviso de extractos vencidos con ícono y texto.
- **Un solo "próximo pago"** (`cards/preview.ts`: `paymentPreview`, `nextCardPayment`) para la pantalla Tarjetas, sus
  diálogos y `getCardsOverview`: el extracto del último corte, estimado si aún no se cierra. `pendingStatement` pasa a
  ese extracto (cerrado o estimado) y `nextPayment` dice si el monto es el mínimo (`isMinimum`).
- **Tableros → "Tarjetas"** (`getCardsReport`, mismo rango de meses que el flujo de caja): gastado con tarjetas,
  intereses y cuotas de manejo (los `FEE` con tarjeta; la app no separa intereses de cuota de manejo en el reporte) y
  deuda al final del rango; gráficas de gasto por tarjeta y mes (barras), cargos por mes y deuda de cada tarjeta de
  crédito por mes, cada una con "Ver como tabla". Color fijo por tarjeta (orden de creación: el color sigue a la
  tarjeta aunque cambie el rango); de la sexta en adelante van en "Otras" (nunca se repite un color).
- **Flujo de caja sin doble conteo**, verificado con una prueba: compra con tarjeta + pago de la tarjeta = un solo
  gasto; intereses y cuota de manejo no son gasto del mes (D-9); la devolución es ingreso.
- Correcciones encontradas al probar: (1) *Pago total de la deuda* con fecha pasada usaba la deuda de hoy (cobraba
  compras posteriores): ahora usa la deuda a la fecha del pago (prueba nueva en `statements.int.test.ts`); (2) los ejes
  mezclaban "$8 K" y "$16 k" (datos de `Intl` es-CO): `formatMoneyCompact` deja siempre "k" (prueba en
  `money.test.ts`).
- Pruebas: `dashboard/domain/card-report.test.ts` (8) y 4 nuevas en `net-worth.test.ts`; integración
  `cards/cards-dashboard.int.test.ts` (3) y `cards/cards-overview.int.test.ts` (1, con fechas relativas a hoy: reemplaza
  la prueba de resumen de 18.4, que dependía del día). Detectan errores: con la deuda restando de la entidad o sin los
  extractos estimados fallan 3 (se restauró).
- Probado en el navegador con un usuario temporal (ya borrado): Resumen (patrimonio, distribución, widget) y la sección
  de Tableros con sus tablas. No revisé el celular ni el modo oscuro.
- Verificación: `npm run check` (329 unitarias, build), `npm run test:integration` (66) y `npm run test:e2e`.

**Resultado de 18.8 (2026-12-16).** Tarjetas en el bot de Telegram:
- **`@tarjeta`** (`matching.ts`: `scoreCard`, `matchCard`): por últimos 4 dígitos exactos (`@4321`), nombre o franquicia
  (`@visa`, `@master`, `@amex`); gana si coincide al menos igual que la mejor cuenta (así `@nomina` sigue siendo la
  cuenta y no "Débito Nómina"); en empate, la de crédito. Débito → gasto en su cuenta con `cardId`; crédito → en su
  cuenta de deuda. Un ingreso con `@tarjeta` de crédito es una devolución (entra a su cuenta). Las cuentas
  `CREDIT_CARD` entran en las cuentas del chat, pero sin pista se usa la predeterminada (nunca una tarjeta). La
  confirmación muestra "💳 Visa Oro •••• 4321" en lugar de la cuenta.
- **`/tarjetas`** (`cardsText`, `getChatCards`): deuda (o saldo a favor), cupo disponible, próximo corte, extracto que
  se paga hoy (estimado si aún no se cierra, igual que la app: `paymentPreview`), fecha límite, mínimo (y lo que falta)
  y estado con emoji y texto; las de débito con su cuenta y el gasto del mes.
- **Pagar desde el chat** (`parseCardPayment`, `draftCardPaymentFromText`): `pago tarjeta visa minimo @nomina`,
  `total` (extracto), `deuda`/`todo` (toda la deuda), un monto (abono) y fecha; también `/pagar visa min`. Se detecta
  **antes** que los gastos ("pagué la tarjeta…" ya no es un gasto). Siempre como **borrador** con ✅ Pagar / ❌
  Cancelar (`TelegramDraft` con `action: "CARD_PAYMENT"`); al confirmar, `payCard` recalcula el monto (por si algo
  cambió) y la respuesta trae "↩️ Deshacer"; `/deshacer` también deshace pagos. Errores claros (sin extracto, sin
  mínimo registrado, supera la deuda, cuenta no encontrada) y, si hay varias tarjetas y no se dice cuál, las lista.
  Un número de 4 cifras sin marca de dinero se toma como los últimos 4 dígitos, no como monto.
- Los montos sugeridos y sus errores salen de una sola función (`suggestedPaymentAmount` en `cards/domain/statement.ts`),
  que ahora usan `payCard` y el chat.
- **IA**: recibe las tarjetas (nombre, tipo, franquicia, últimos 4) y puede devolver `card` (se descarta si no existe);
  el borrador guarda `cardId`. Pagar una tarjeta no lo interpreta la IA (solo la sintaxis de arriba).
- `BOT_COMMANDS` (`/tarjetas`, `/pagar`) y `HELP_TEXT` (sección "Tarjetas").
- Pruebas: `parser-card-payment.test.ts` (7), `matching-cards.test.ts` (6), `messages-cards.test.ts` (8),
  `cards/domain/payment-amount.test.ts` (2), `ai.test.ts` (+1) e integración `telegram/telegram-cards.int.test.ts` (5:
  @tarjeta, cuenta vs tarjeta, /tarjetas, borrador → confirmar → deshacer, abono y errores). Detectan errores: sin
  tarjetas en `@…` fallan 5; sin detectar el pago, 1 (se restauró). Una prueba encontró que "toda la deuda" dejaba
  "deuda" como nombre de la tarjeta (corregido).
- No se probó contra Telegram real (bloqueado en esta red); se cubre con las pruebas del servicio contra la BD local.
- Verificación: `npm run check` (353 unitarias, build), `npm run test:integration` (71) y `npm run test:e2e`.

**Resultado de 18.9 (2026-12-16).** Cron de tarjetas y recordatorios:
- **Cierre automático** (`closeDueStatements` en `cards/statements.ts`, paso 2 de `runDailyJobs`, después de los
  recurrentes para que una suscripción cargada a la tarjeta entre en su extracto): cierra los cortes ya pasados de las
  tarjetas de crédito activas mirando `AUTO_CLOSE_LOOKBACK_DAYS` = 93 días atrás (recupera los cortes de días en que
  el cron no corrió, sin llenar de extractos viejos una tarjeta registrada con historia ni bloquear el cambio de fechas
  de corte). Idempotente: no duplica, recalcula los automáticos (compras registradas tarde) y no toca los copiados del
  banco; una tarjeta con error no frena a las demás (`errors` en el resultado).
- **Recordatorios por Telegram** (`sendCardReminders` en `telegram/notifications.ts`, después de los de CDT) sobre el
  último extracto cerrado de cada tarjeta, solo si falta cubrir el mínimo (o el total, sin mínimo): **N días antes**
  de la fecha límite, **el mismo día** y **uno al vencer** sin cubrir el mínimo (`cardReminderKind` en
  `cards/domain/reminders.ts`: como mucho tres por extracto; si el cron no corrió un día, el aviso sale al siguiente).
  Un mensaje por usuario (`cardReminderText`) con lo que vence hoy, pronto y lo vencido, montos, ejemplo
  `pago tarjeta … minimo` y enlace a la app. Cada extracto se marca (`CardStatement.lastReminderOn`) **antes** de
  enviar con una actualización condicional (dos corridas simultáneas no repiten avisos); si ningún chat lo recibió, se
  libera para reintentar.
- **Preferencias → "Recordatorios de tarjetas"**: 1, 2, 3 (por defecto), 5 o 7 días antes, o no enviar
  (`User.cardReminderDays`, null = apagado; migración `20261216202951_card_reminder_days`, solo agrega una columna).
- Pruebas: `cards/domain/reminders.test.ts` (5), `telegram/card-reminders.test.ts` (2) e integración
  `cards/cron.int.test.ts` (3, con el bot simulado: ventana de cierre, idempotencia, datos del banco, archivadas,
  pronto/hoy/vencido, pagada sin aviso, repetición, fallo de envío, dos corridas a la vez y recordatorios apagados).
  Detectan errores: sin la marca condicional, sin liberar la marca al fallar o sin la ventana de 93 días falla 1
  prueba en cada caso (se restauró). La de dos corridas a la vez se agregó porque la primera versión de las pruebas no
  detectaba la falta de marca condicional.
- No se probó contra Telegram real (bloqueado en esta red) ni la pantalla de Preferencias en el navegador.
- Verificación: `npm run check` (360 unitarias, build), `npm run test:integration` (74) y `npm run test:e2e`.

**Resultado de 18.10 (2026-12-16).** Pruebas E2E y plan de pruebas de tarjetas:
- **`e2e/cards.spec.ts`** (por pasos): entrar → crear una tarjeta de crédito ("registrada desde" hace dos meses, corte
  el 28, así siempre hay un corte ya pasado) → gasto con la tarjeta en "Pagar con" (fecha del mes anterior) →
  "Registrar extracto" con el mínimo → "Pagar tarjeta" con *Pago mínimo* desde "Nómina E2E" → la tarjeta dice
  "Debes $ 270.000" y "Mínimo cubierto" → Resumen: widget "Tarjetas" y "deudas" en el patrimonio → Movimientos: el
  pago es una transferencia con la insignia de la tarjeta.
- Comparte el usuario con la prueba de humo general sin afectarla: la compra va en el mes anterior (no cambia "Gastos
  del mes") y el pago sale de una segunda cuenta, "Nómina E2E", que ahora crea `scripts/e2e-user.ts` (no cambia el
  saldo de "Ahorros E2E"). Las dos pasan en cualquier orden (la de tarjetas corre primero).
- La prueba detecta errores: si el pago no se enlaza al extracto falla en "Mínimo cubierto" (se restauró).
- **`docs/PLAN_DE_PRUEBAS.md`**: sección **18. Fase 18 — Tarjetas** con 36 casos (TAR-01 a TAR-36: pantalla y
  detalle, fechas de corte, archivar/eliminar, "Pagar con", Movimientos y CSV, transferencias como abono, Cuentas,
  recurrentes, extracto estimado y del banco, los tres pagos, abono bajo el mínimo, deshacer, cargos del banco,
  cuadrar deuda, Resumen, flujo de caja sin doble conteo, Tableros, Telegram, cron y recordatorios, celular, modo
  oscuro y datos que nunca se piden), verificados contra el código. Se renumeraron las secciones siguientes (19 a 21)
  y el índice (sin anclas rotas), se actualizaron BASE-01 (menú con Tarjetas), REG-02 ("Pagar con"), MOV-22 (columna
  Tarjeta) y TG-09 (texto del bot), y la tabla resumen: **283 casos** (65 pasan); en la fila de la Fase 18 se pide
  repetir BASE-01, REG-02 y MOV-22.
- `ARCHITECTURE.md` (estructura y diagrama de pruebas: 360 unitarias, 74 de integración, 2 E2E) y `DEPLOYMENT.md`
  (`test:e2e`) mencionan la prueba nueva.
- Verificación: `npm run check` (360 unitarias, build), `npm run test:integration` (74) y `npm run test:e2e` (2).

**Resultado de 18.11 (2026-12-16).** Documentación técnica de tarjetas, verificada contra el código:
- `DATA_MODEL.md`: sección nueva **11. Tarjetas** (tabla del modelo D-27 por operación; `Card`, `CardCycle`,
  `CardStatement` con sus estados derivados, `CardPayment` y sus enums); `CREDIT_CARD` en §1.1/§1.3 (deuda = saldo
  negativo, pasivo del patrimonio; el párrafo de `FEE` se actualizó: ya lo crea "Cargo del banco"); `User.cardReminderDays`,
  `Account.cards`, `Transaction.cardId`/`cardPayment`, recurrentes a tarjeta y borradores de pago en sus tablas; mapa con
  25 tablas y diagrama de las nuevas; regla 14 de integridad (tarjetas) y ampliación de las demás; migraciones
  `20261215213507_cards` y `20261216202951_card_reminder_days`; cascadas al borrar un usuario. Se renumeraron 12–15.
- `ARCHITECTURE.md`: módulo `cards` en la tabla y en el grafo de dependencias (con el ciclo controlado
  `transactions → syncCardPayment`), `tarjetas/` en la estructura, pago de tarjeta en el flujo del bot (§6.4), cierre de
  extractos y recordatorios en el cron (§6.5), `CREDIT_CARD` y `cardId` en el ER del libro (§7.1), ER de tarjetas y cómo
  mueve dinero una tarjeta (§7.2), datos de tarjeta en Seguridad (§9).
- `FINANCIAL_CALCULATIONS.md`: sección nueva **8. Tarjetas de crédito** (cómo se registra cada operación; reglas del
  ciclo, deuda/cupo/extracto, los tipos de pago, estados y recordatorios) con ejemplos **calculados ejecutando las
  funciones reales**: una Visa de punta a punta (extracto con la compra del día de corte, abono con aviso, mínimo, total
  del extracto, total de la deuda, pago con fecha pasada, extracto estimado, estados alternativos, sobre el cupo y saldo
  a favor), cambios de fecha de corte (dos cortes en un mes), corte 31 y día fijo en el mes siguiente, recordatorios y
  tarjetas en Resumen/Tableros. Se renumeraron 9–11 y el mapa fórmula → archivo.
- `SECURITY.md`: qué datos de tarjeta se guardan y cuáles nunca (número completo, vencimiento, CVV, PIN) y por qué;
  amenazas nuevas; aislamiento por `userId` en tarjetas; §7.5 nueva (el chat solo usa nombre/franquicia/últimos 4,
  pagos siempre con borrador y "Deshacer", recordatorios con montos solo a chats privados vinculados, cómo apagarlos y
  sin duplicados); qué recibe la IA de las tarjetas; CSV y checklist.
- `DESIGN_SYSTEM.md`: estados del extracto (texto + ícono + variante), insignias "Estimado" y de tarjeta, patrón del
  diálogo "Pagar tarjeta", §5.9 nueva "Deudas" (Debes / Saldo a favor, barra del cupo, Cuentas, patrimonio, widget),
  gráficas nuevas con color fijo por tarjeta, y `formatMoneyCompact` siempre con "k".
- `DEPLOYMENT.md`: el cron cierra extractos y envía recordatorios; migraciones de la Fase 18 tras `git pull` y al
  desplegar (`vercel-build` ya corre `prisma migrate deploy`; `npm run db:deploy` como confirmación).
- Este plan: requisito 13 construido (§3); lo que se precisó al implementar D-28, D-29 y D-30 (§6); `User` y
  `Transaction` y migraciones (§8); reglas de tarjetas (§9); contratos de `accounts`, `cards` y `telegram` (§10).
- Lo escribieron tres sub-agentes en paralelo (modelo de datos y despliegue; cálculos; seguridad y diseño) y se revisó.
  Encontraron detalles que se corrigieron aquí: el `aria-label` de la barra del cupo ahora usa coma decimal ("45,5 %");
  el comentario de `syncCardPayment` (y el texto de la arquitectura y de D-29) decía que el bot y los recurrentes crean
  pagos, pero solo crean ingresos y gastos; el encabezado de `FINANCIAL_CALCULATIONS.md` citaba la sección 9 del plan
  para las decisiones (son la 6). Y otros que quedan en la §12 (riesgos): el estado "Vencido" que se queda en
  extractos viejos ya saldados, y que las acciones de Cuentas aceptan una cuenta `CREDIT_CARD` si se llaman a mano (la
  UI no lo permite). Menores, sin cambio: en Tableros, con una sola tarjeta de crédito, la gráfica de deuda no la nombra
  (sí el tooltip y la tabla); el detalle de una tarjeta usa el primer color y Tableros su color fijo.
- Verificación: sin enlaces ni anclas rotas en `docs/` (entre documentos y dentro de cada uno); `npm run check` (360
  unitarias, build).

**Resultado de 18.12 (2026-12-16).** Documentación de usuario de tarjetas:
- `USER_GUIDE.md`: sección nueva **6. Tarjetas** (qué muestra; crear una de crédito o débito; registrar compras con
  "Pagar con"; fechas de corte con "aplica desde"; registrar el extracto del banco; pagar con mínimo, total del
  extracto, total de la deuda o abono, y deshacer; cargos del banco y devoluciones; cuadrar la deuda; detalle;
  editar/archivar/eliminar; recordatorios). Además: orden recomendado para configurar, menú, Resumen (widget, patrimonio
  con las deudas restadas), Movimientos ("Pagar con", insignia, filtro "Tarjeta", columna del CSV, transferencia hacia
  la tarjeta = pago), Cuentas (deudas), Tableros (11.4 Tarjetas), Recurrentes (suscripción a la tarjeta), Telegram y
  Preferencias (recordatorios). **Glosario** con abono, avance, cuota de manejo, cupo, extracto de la tarjeta, fecha de
  corte, fecha límite, pago mínimo, pago total, saldo a favor, tarjeta de crédito y de débito, y patrimonio menos
  deudas. **Preguntas frecuentes**: por qué pagar la tarjeta no es un gasto, "Estimado", por qué no se puede elegir
  "Pago mínimo", la deuda no coincide con el banco y el extracto viejo que sigue "Vencido". Se renumeraron las secciones
  7–14 con un mapa de anclas viejas → nuevas (43 enlaces internos, ninguno roto) y se corrigió una numeración repetida
  en CDTs (dos "7.4").
- `TELEGRAM_BOT.md` (lo escribió un sub-agente y se revisó): `@tarjeta` (§4.6 "Cuenta o tarjeta con `@`" con puntajes),
  sección nueva **5. Pagar una tarjeta** (sintaxis, tipos, ejemplos válidos y rechazados, errores reales, borrador,
  deshacer), `/tarjetas` y `/pagar`, la línea 💳, la IA con tarjetas, **9. Recordatorios (CDTs y tarjetas)**, solución de
  problemas y sección técnica; ejemplos **pasados por el parser real**. El documento estaba **dañado** desde el commit
  `fece2ee` (una copia parcial pegada delante de la completa y una viñeta cortada por la terminal): se reparó antes de
  editarlo.
- `README.md`: tarjetas en la descripción y en "Qué hace" (Resumen, Movimientos, Tarjetas, Tableros, Recurrentes y bot).
- Errores encontrados al documentar y **corregidos** (con pruebas): `pago tarjeta deuda` sin deuda decía "El pago debe
  ser mayor a 0" (ahora "La tarjeta no tiene deuda por pagar": `checkPayment` revisa la deuda primero); "pago tarjeta
  **de crédito** minimo" tomaba "crédito" como el nombre de la tarjeta; el ejemplo del recordatorio sugería `minimo`
  aunque la tarjeta no tuviera mínimo registrado (ahora `total`). Queda en la §12: el borrador de un pago por chat con
  fecha pasada calcula con la deuda de hoy.
- Verificación: 283 enlaces y anclas de todos los documentos sin rotos; `npm run check` (361 unitarias, build),
  `npm run test:integration` (74) y `npm run test:e2e` (2).

**Resultado de 18.13 (2026-12-16).** Se hizo (no pasa al backlog): **compras diferidas a cuotas** sin cambiar cómo
entra la compra al libro.
- Modelo (migración aditiva `20261216214952_card_installments`): `CardInstallmentPlan` (la compra —un `EXPENSE` con
  tarjeta de crédito, única—, cuotas 2–48, tasa E.A. `Decimal(9,4)`, forma `InstallmentMethod` = abono fijo a capital o
  cuota fija, y `settledOn` para el pago anticipado) y `CardInstallmentCharge` (único `(planId, number)`: marca que los
  intereses de una cuota ya se causaron y apunta a su `FEE`, `SetNull` si se borra a mano).
- Reglas puras en `cards/domain/installments.ts` (14 pruebas): `amortizationSchedule` (los dos sistemas; la última
  cuota absorbe el redondeo), `installmentSchedule` (la cuota k en el k-ésimo corte desde la compra, incluido el del
  mismo día), `installmentStatusAt` (capital por facturar y próxima cuota), `dueInterestCharges` (cortes ya cerrados,
  no cancelados, con intereses) y `billedBalance`; `monthlyRateFromEa` en `lib/finance.ts`.
- En el libro: la compra sigue completa en la deuda y en el gasto del mes; el **saldo facturado** del extracto = deuda
  al corte − capital aún sin facturar (también en el extracto estimado); los **intereses causados** de cada cuota son un
  `FEE` `SYSTEM` el día del corte ("Intereses cuota k/n · compra"), creados una sola vez por `syncInstallmentCharges`
  (`installment-ledger.ts`) al cerrar extractos, en el cron —también si los extractos son del banco— y al diferir.
  Casos de uso en `cards/installments.ts`: diferir, cambiar cuotas/tasa/forma (borra y vuelve a causar intereses),
  "Ya la pagué completa" (y deshacerlo) y dejar de diferir; cada uno recalcula los extractos `SYSTEM` desde la compra
  (`recalculateStatementsFrom`). Editar la compra en Movimientos la mantiene (`syncInstallmentPurchase`: si cambia monto
  o fecha recalcula; si deja de ser con esa tarjeta, deja de estar diferida) y borrarla —también con `/deshacer`—
  borra sus intereses.
- UI: en el detalle de la tarjeta, sección **Compras a cuotas** ("Diferir una compra" con vista previa de la primera
  y última cuota, los intereses totales y la tasa M.V.; tabla con cuotas facturadas, tasa, próxima cuota y por
  facturar; menú con tabla de amortización, cambiar, pagada por anticipado y dejar de diferir). **Debes** y la tarjeta
  de `/tarjetas` avisan lo "diferido a cuotas, aún sin facturar"; cada extracto dice "Incluye cuotas: $ …"; *Pago total
  de la deuda* aclara que incluye lo diferido. En el bot, `/tarjetas` agrega "Diferido a cuotas: $ … (aún sin
  facturar)".
- Pruebas: `installments.int.test.ts` (11: extracto con la cuota, pagar el total del extracto, cambiar condiciones,
  interés borrado a mano que no vuelve, cron que causa lo que falta, pago anticipado y deshacer, editar y borrar la
  compra, dejar de diferir, datos del banco, otro usuario, validaciones) y una de `/tarjetas`. Mutaciones: 8 de 9
  detectadas; la que sobrevive es la guarda de carrera (`if (!count) continue`): la BD local de `prisma dev` ejecuta
  las transacciones interactivas **de una en una** (comprobado), así que dos cierres a la vez no compiten en local
  (ver §12).
- Navegador (usuario temporal, sin capturas): con Televisor de $ 1.200.000 a 6 cuotas al 26,8242 % E.A. los extractos
  del 15/10, 15/11 y 15/12 quedaron en $ 374.000, $ 594.000 y $ 1.710.000 (compras + cuota, sin pagos) y la deuda en
  $ 2.310.000 con $ 600.000 por facturar; diferir el celular desde el diálogo recalculó el del 15/12; la tabla de
  amortización y "Ya la pagué completa" (borró el interés del 15/12) funcionaron; en Movimientos los intereses salen
  como Comisión automática.
- Documentos: DATA_MODEL (§11.6–11.7 y relaciones), FINANCIAL_CALCULATIONS (reglas y ejemplo), USER_GUIDE (§6.11),
  TELEGRAM_BOT (`/tarjetas`), PLAN_DE_PRUEBAS (TAR-37 a TAR-41: **288 casos**) y ADR 0016.
- Verificación: `npm run check` (376 unitarias, build), `npm run test:integration` (85) y `npm run test:e2e` (2).

*Aceptación de la fase:* se puede crear una tarjeta de crédito y una de débito, registrar compras con cada una (web y
Telegram), cambiar las fechas de corte, ver el extracto del periodo y pagar con mínimo, total o abono; la deuda aparece
en Cuentas, Tarjetas y el patrimonio, sin contar dos veces el gasto; llegan los recordatorios de pago.
*Verificación por paso:* `npm run check` + `npm run test:integration` (desde 18.3) + `npm run test:e2e` (desde 18.10)
+ prueba en el navegador; documentos actualizados en 18.10–18.12.

### Fase 19 — Préstamos entre personas ✅

**Objetivo:** llevar el dinero que **le presto a otras personas** (me deben) y el que **me prestan** (debo), con o
sin **interés mensual**, pagado **cuando se pueda** o en **cuotas fijas**: cuánto se debe hoy (capital e intereses),
los intereses causados cada mes sin registrarlos a mano, los abonos con su reparto entre interés y capital, y
recordatorios de cobro y de pago; integrado con Movimientos, Cuentas, el patrimonio, Resumen, Tableros, el cron y el
bot de Telegram.

**Diseño** (confirmado en 19.0: D-31 a D-34 y [ADR 0017](adr/0017-prestamos-en-el-libro-contable.md); sigue el
patrón de las tarjetas, D-27):
- **Cada préstamo es una cuenta del libro contable** (D-5) con un tipo nuevo: `LOAN_RECEIVABLE` (*me deben*: activo,
  saldo positivo) o `LOAN_PAYABLE` (*debo*: pasivo, saldo **negativo**, entra en `LIABILITY_TYPES` como las tarjetas).
  Así el historial, los filtros, el CSV, los saldos y el patrimonio funcionan sin casos especiales, y una ficha
  `LoanDetails` (1:1 con la cuenta, como `CdtDetails`) guarda la persona y las condiciones.
- **Prestar y recibir dinero prestado son `TRANSFER`** (cuenta de origen → préstamo, o préstamo → cuenta de destino):
  no son gasto ni ingreso y el patrimonio no cambia. **Los abonos también son `TRANSFER`** en sentido contrario. Un
  préstamo que ya existía entra con su saldo inicial (como la deuda inicial de una tarjeta).
- **Intereses**: tasa **mensual** en porcentaje (0 = sin interés), calculada **por defecto sobre el capital que
  queda** o, si se elige, **sobre el monto prestado**. Se causan solos cada mes en el día pactado: `YIELD` en un
  préstamo que me deben (rendimiento, aparte de "Ingresos del mes", D-9) y `FEE` en uno que debo (gasto financiero,
  como D-30). Un registro por mes y préstamo (`LoanInterestCharge`, como `CardInstallmentCharge`) evita duplicarlos.
  Ejemplo: $ 1.000.000 al 2 % mensual; si abonan $ 400.000 de capital, sobre el saldo el mes siguiente se causan
  $ 12.000 y sobre el monto prestado siguen siendo $ 20.000 hasta que se pague todo.
- **Sin intereses sobre intereses**: la base es el capital, no los intereses atrasados (en Colombia el anatocismo
  está restringido). **Cada abono paga primero los intereses pendientes y luego el capital** (art. 1653 del Código
  Civil); el reparto se deriva de los movimientos, no se guarda.
- **Forma de pago**: **cuando se pueda** (por defecto; sin calendario, con una fecha esperada opcional) o **cuotas
  fijas** (número de cuotas y día de pago; la cuota sale de la tasa y la base elegidas, reutilizando la tabla de
  amortización de 18.13). El estado de cada cuota (pendiente, pagada, parcial, vencida) y del préstamo (al día,
  atrasado, saldado) se deriva de los abonos.
- **Telegram**: consultar (`/prestamos`) y registrar abonos o préstamos nuevos **siempre con borrador y
  confirmación** (como los pagos de tarjeta, D-29); recordatorios de cobro y de pago con el esquema idempotente de
  los de CDT y tarjetas (D-25).

**Decisiones confirmadas con el usuario el 2026-12-23** (las dos primeras al pedir la fase; el resto en el paso 19.0,
todas como la recomendación):

| # | Pregunta | Respuesta |
|---|---|---|
| 1 | ¿El interés se calcula sobre el saldo que queda o sobre el monto inicial? | **Las dos opciones**; por defecto sobre el saldo que queda (el capital pendiente) |
| 2 | ¿Cuotas fijas o se paga cuando se puede? | **Las dos opciones**; por defecto cuando se puede |
| 3 | ¿Los intereses que me pagan cuentan en "Ingresos del mes"? | No: aparte, como rendimiento (`YIELD`, D-9); los que pago, como gasto financiero (`FEE`); se ven en Tableros |
| 4 | ¿Cómo se calcula el interés de un mes en que cambió el capital (abono o nuevo desembolso)? | Sobre el capital al inicio del periodo; el cambio cuenta desde el mes siguiente |
| 5 | ¿Un abono paga primero intereses o capital? | Primero los intereses pendientes, luego el capital (art. 1653 del Código Civil) |
| 6 | ¿Se pueden tener intereses sobre intereses atrasados? | No |
| 7 | ¿Qué pasa si un préstamo no se va a pagar (o perdono una deuda)? | "Dar por perdido" (me deben) → gasto en "Préstamos incobrables"; "Me la perdonaron" (debo) → ingreso en "Deudas perdonadas"; el saldo queda en 0 |
| 8 | ¿Préstamos en dólares? | Solo pesos; dólares al backlog |
| 9 | ¿Registrar abonos y préstamos nuevos desde Telegram? | Sí: consultar y registrar, siempre con borrador y confirmación |
| 10 | ¿Recordatorios de cobro (me deben) además de los de pago (debo)? | Sí, los dos, configurables o apagados en Preferencias |

| Paso | Descripción | Estado |
|---|---|---|
| 19.0 | **Decisiones y ADR**: confirmar con el usuario la tabla de arriba; `docs/adr/0017-prestamos-en-el-libro-contable.md` (contexto, decisión, alternativas: cuenta por préstamo vs. tabla aparte, intereses causados vs. calculados al vuelo, tipo de cuenta único vs. dos tipos); D-31 a D-34 en la sección 6; requisito 14 en la sección 3; índice de `docs/adr/README.md` | ✅ (ver detalle abajo) |
| 19.1 | **Modelo de datos y migración**: `AccountType.LOAN_RECEIVABLE` y `LOAN_PAYABLE` (el segundo en `LIABILITY_TYPES`); enums `LoanInterestBase` (`OUTSTANDING`, `ORIGINAL`) y `LoanRepayment` (`FLEXIBLE`, `INSTALLMENTS`); tabla `LoanDetails` (accountId PK, counterparty, startDate, monthlyRate `Decimal(9,4)`, interestBase, interestDay 1–31, repayment, installments?, firstDueDate?, expectedPayoffDate?, settledAt?, writtenOffAt?, lastReminderOn?) y `LoanInterestCharge` (accountId, periodEnd, transactionId? `SetNull`, único `(accountId, periodEnd)`); `onDelete: Cascade` desde la cuenta. `ledger.ts`: etiquetas y rutas de los tipos nuevos (no entran en `BASIC_ACCOUNT_TYPES`). Verificación: `npm run db:migrate` (ya corre `prisma generate`), `prisma validate`, tipos y pruebas existentes | ✅ (ver detalle abajo) |
| 19.2 | **Dominio puro con pruebas** (`modules/loans/domain/`): periodos de interés (día 29–31 en meses cortos → último día), interés del mes según la base (capital pendiente o monto prestado) y la tasa, reparto de cada abono (primero intereses pendientes, luego capital) sobre la línea de tiempo de desembolsos, intereses y abonos, estado del préstamo (capital, intereses pendientes, total pagado, al día / atrasado / saldado), calendario de cuotas fijas (reutilizar `amortizationSchedule` de 18.13, moviéndolo a un lugar compartido; con base "monto prestado", cuota = capital / n + tasa × monto) y estado de cada cuota; validaciones (tasa ≥ 0, abono > 0 y ≤ lo que se debe). Meta: ≥ 30 pruebas con ejemplos calculados a mano | ✅ (ver detalle abajo) |
| 19.3 | **Servicio de préstamos**: crear (persona, tipo, monto, fecha, cuenta de origen o de destino → `TRANSFER`, o saldo inicial si ya existía; condiciones), editar condiciones, prestar más / recibir más, **registrar abono** (`TRANSFER` con su reparto en la respuesta), causar intereses (`accrueLoanInterest`, idempotente, recupera meses atrasados) y **recalcular** los causados desde la fecha de un abono, desembolso o cambio con fecha anterior (como `clearInstallmentCharges`); una transferencia hecha desde Movimientos hacia o desde un préstamo también recalcula; saldar, dar por perdido / me la perdonaron (según 19.0), archivar y borrar (solo sin movimientos). Queries `listLoans`, `getLoanDetail` y contrato `getLoansOverview(userId)` para Resumen. `schemas.ts` + `actions.ts` con `authedAction`. Pruebas de integración (`loans/loans.int.test.ts`): con y sin interés, las dos bases, abono parcial que no cubre los intereses, abono con fecha pasada, cuotas fijas y atrasos, nada a medias si algo falla, otro usuario | ✅ (ver detalle abajo) |
| 19.4 | **Pantalla Préstamos** (`/prestamos`, en `NAV_ITEMS` después de Tarjetas): arriba **Me deben**, **Debo** y **Próximo cobro / pago**; dos listas (me deben / debo) con persona, saldo (capital + intereses pendientes), tasa y base, forma de pago, próxima cuota o fecha esperada y estado (texto + ícono, no solo color). Diálogos: *Nuevo préstamo* (presté / me prestaron, con vista previa de la cuota o del interés del primer mes), *Registrar abono* (con el reparto interés/capital antes de guardar), *Prestar más*, *Editar condiciones*, *Saldar / dar por perdido*. Detalle `/prestamos/[id]`: condiciones, saldo y su evolución mes a mes (gráfica con "Ver como tabla"), calendario de cuotas (si aplica), intereses causados y movimientos | ✅ (ver detalle abajo) |
| 19.5 | **Integración con lo existente**: Cuentas (préstamos que debo junto a las deudas de tarjetas, y lo que me deben como activo, enlazados a su pantalla); Movimientos (los tipos nuevos en filtros, rutas y CSV; prestar o abonar desde una transferencia normal); patrimonio (me deben = activo, debo = pasivo, distribución por tipo y por entidad sin descuadres, historial); Recurrentes (abono mensual fijo a un préstamo como transferencia programada, si el modelo lo permite, o queda anotado en §12) | ✅ (ver detalle abajo) |
| 19.6 | **Resumen y Tableros**: widget "Préstamos" en Resumen (me deben, debo, próximo cobro y pago, atrasados); Tableros: intereses cobrados vs. pagados por mes, evolución de lo que me deben y de lo que debo, y los préstamos que me deben con interés en "Rendimiento por producto"; flujo de caja sin contar préstamos como ingreso o gasto (verificado con una prueba); tablas alternativas en cada gráfica nueva | ✅ (ver detalle abajo) |
| 19.7 | **Telegram**: persona del préstamo en la coincidencia difusa (como `@tarjeta`); `/prestamos` (me deben / debo, saldos, próximo cobro o pago); registrar con **borrador y confirmación**: `juan me pagó 200k @nequi`, `le pagué a mamá 300k @nomina`, `le presté 500k a juan @nequi`; "↩️ Deshacer"; préstamos en el contexto de la IA; `BOT_COMMANDS`, `HELP_TEXT` y pruebas del parser y los mensajes | ✅ |
| 19.8 | **Cron y recordatorios**: en `runDailyJobs`, causar los intereses del día (idempotente, recupera días perdidos); recordatorio por Telegram N días antes de una cuota o fecha esperada (de cobro y de pago, configurable en Preferencias) y aviso de atraso, marcado antes de enviar (`LoanDetails.lastReminderOn`) para no duplicar; pruebas (incluida la de corridas repetidas) | ✅ |
| 19.9 | **Pruebas E2E y plan de pruebas**: prueba de humo (prestar con interés → ver el saldo en Préstamos y el patrimonio sin cambiar → registrar un abono y ver el reparto); `docs/PLAN_DE_PRUEBAS.md`: sección "Fase 19 — Préstamos" (PRE-01…: crear los dos tipos, las dos bases, las dos formas de pago, abonos, intereses causados, atrasos, saldar y dar por perdido, Telegram, recordatorios, Resumen/Tableros, celular y modo oscuro) y tabla resumen recalculada | ✅ |
| 19.10 | **Documentación**: `DATA_MODEL.md`, `ARCHITECTURE.md` (módulo `loans`, ER, cron), `FINANCIAL_CALCULATIONS.md` (interés mensual con las dos bases, reparto de abonos, cuotas fijas, ejemplos calculados con las funciones reales), `USER_GUIDE.md` (pantalla Préstamos, glosario, preguntas frecuentes como "¿por qué prestar no es un gasto?"), `TELEGRAM_BOT.md`, `DESIGN_SYSTEM.md`, `README.md` y este plan (secciones 3, 6, 8, 9 y 10). Comprobar enlaces y anclas | ✅ |

**Resultado de 19.0 (2026-12-23).** El usuario respondió las 10 preguntas (tabla de arriba; las dos primeras al pedir
la fase y las demás como la recomendación):
- `docs/adr/0017-prestamos-en-el-libro-contable.md`: contexto con las respuestas, la decisión (tabla de qué movimiento
  genera cada operación de un préstamo, intereses, reparto de abonos, formas de pago, Telegram), consecuencias a
  vigilar (los tipos nuevos en cada lista de tipos; recalcular intereses ante movimientos con fecha anterior; el
  interés no es exacto por días) y alternativas descartadas (cuenta de efectivo, tabla aparte, un solo tipo `LOAN`,
  intereses calculados al vuelo, interés proporcional por días).
- Sección 6: **D-31** (préstamos en el libro), **D-32** (intereses), **D-33** (abonos y forma de pago), **D-34**
  (Telegram y recordatorios). Sección 3: requisito 14 y decisión cerrada. Índice de `docs/adr/README.md`.
- Sin cambios de código. Siguiente: 19.1 (modelo de datos y migración).

**Resultado de 19.1 (2026-12-23).** Migración `20261223201904_loans` (**solo agrega**: dos enums, dos valores de
`AccountType`, una columna opcional y dos tablas; no toca datos existentes):
- `AccountType.LOAN_RECEIVABLE` (me deben) y `LOAN_PAYABLE` (debo), con etiquetas "Préstamo que me deben" / "Préstamo
  que debo" y ruta `/prestamos` en `ledger.ts` (la página llega en 19.4; mientras tanto no puede existir un préstamo);
  `LOAN_ACCOUNT_TYPES` en `ledger.ts`; **no** entran en `BASIC_ACCOUNT_TYPES`. `LOAN_PAYABLE` entra en `LIABILITY_TYPES`:
  resta del patrimonio, se reporta en `liabilities` y no achica ninguna entidad; lo que me deben es un activo más (en la
  distribución por entidad, "Sin entidad").
- Enums `LoanInterestBase` (`OUTSTANDING` por defecto, `ORIGINAL`) y `LoanRepayment` (`FLEXIBLE` por defecto,
  `INSTALLMENTS`). `LoanDetails` (1:1 con la cuenta, `Cascade`): persona, `startDate`, `monthlyRate` `Decimal(9,4)` (0
  por defecto), base, `interestDay` (1–31), forma de pago, `installments`/`firstDueDate` (cuotas fijas),
  `expectedPayoffDate` (cuando se pueda), `writtenOffAt` + `writeOffTransactionId` (dar por perdido / me la perdonaron;
  `SetNull` si se borra ese movimiento) y `lastReminderOn`. `LoanInterestCharge` (único `(accountId, periodEnd)`,
  `transactionId` único con `SetNull`, como `CardInstallmentCharge`). `User.loanReminderDays` (3 por defecto) incluido ya
  para no hacer otra migración en 19.8.
- **Desvío del plan:** no se guarda `settledAt`: "saldado" se deriva del saldo (D-33), como el estado de un extracto.
  Rangos y combinaciones (día 1–31, cuotas solo con `INSTALLMENTS`, tasa ≥ 0) se validan en el código (19.2–19.3).
- `npm run db:migrate` se quedó esperando una confirmación interactiva (Prisma advierte al agregar dos valores a un
  enum en una migración, algo que solo falla en Postgres ≤ 11; local y CI usan 17): se creó con
  `prisma migrate dev --create-only` y se aplicó con `npm run db:deploy`.
- Pruebas: `loans/loans-schema.int.test.ts` (7, contra la BD: prestar, interés y abono sobre el libro —saldo 720.000—,
  deuda negativa con interés y abono —−1.540.000—, patrimonio con activo y pasivo, unicidad del interés por periodo y
  marca que queda al borrar su movimiento, enlace del "dar por perdido", borrado en cascada, preferencia de
  recordatorios) y 2 unitarias del patrimonio con préstamos. Mutación: sacar `LOAN_PAYABLE` de los pasivos rompe 3
  pruebas.
- De paso: `cards-ledger.int.test.ts` (cuadrar deuda) dependía de la fecha (desde el 20/12 el recurrente de prueba
  genera un cargo más y el ajuste del 10/12 no lo incluía); ahora cuadra a la fecha de hoy. El build necesitó
  `NODE_OPTIONS=--use-system-ca` para descargar la fuente (riesgo 3 de la §12).
- Verificación: `npm run check` (378 unitarias, build), `npm run test:integration` (92) y `npm run test:e2e` (2).

**Resultado de 19.2 (2026-12-23).** Dominio puro de préstamos en `src/modules/loans/domain/` (**44 pruebas**, más 4 de
la tabla compartida):
- `loan.ts`: condiciones (`LoanTerms`) y `validateLoanTerms` (tasa mensual 0–50 %, día de pago 1–31, cuotas 1–120 con
  primera cuota después del préstamo y en el día de pago, fecha esperada después del préstamo); línea de tiempo de
  eventos (`DISBURSEMENT`, `INTEREST`, `PAYMENT`, `WRITE_OFF`; el mismo día: desembolso → interés → abono → cierre);
  `loanState` (capital, intereses pendientes, lo que se debe, prestado, causado, abonado y su reparto, cerrado sin
  pagar, pagado de más) con **cada abono primero a intereses y luego a capital**; `splitPayment` (vista previa del
  reparto), `checkLoanPayment` (> 0 y ≤ lo que se debe) y `loanStatus` (al día, atrasado, saldado, cerrado sin pagar).
- `interest.ts`: días de causación (`interestDates`; día 29–31 → último día del mes) con la primera fecha **al menos
  15 días** después del préstamo (con cuotas fijas, la primera cuota); `monthlyInterest` (base: capital pendiente o
  monto prestado, nunca intereses) y `accrueInterest`: cada periodo se cobra como un mes completo con la base **al
  cierre del día en que empieza el periodo**, y respeta los intereses ya registrados (uno borrado cuenta como 0).
- `installments.ts`: `loanInstallmentSchedule` (sobre el saldo: cuota fija por el sistema francés; sobre el monto:
  capital / n + tasa × monto) e `installmentStates` (lo abonado cubre las cuotas en orden; vencida desde el día
  siguiente), `nextInstallment`.
- Reutilización: la tabla de amortización de 18.13 pasó a `src/lib/amortization.ts` (`amortize`, tasa mensual, con el
  método nuevo `FLAT`) y `dayInMonth` a `src/lib/dates.ts`; tarjetas las usa igual (sus 65 pruebas sin cambios).
- Ejemplos verificados: $ 1.000.000 al 2 % con un abono de $ 420.000 el 10/11 → $ 20.000 a intereses y $ 400.000 a
  capital; intereses 20.000 / 20.000 / 12.000 sobre el saldo y 20.000 cada mes sobre el monto; con cuotas fijas
  pagadas a tiempo, los intereses causados coinciden con la tabla (20.000 / 13.464,91 / 6.799,11).
- **Precisión del diseño:** si el día de pago es distinto al del préstamo, el primer periodo puede ser más corto o más
  largo que un mes (mínimo 15 días) y se cobra como un mes completo. Un cierre ("dar por perdido") a mitad de periodo
  no quita los intereses de ese periodo (empezó con capital); desde el siguiente ya no hay.
- Mutaciones: 12 de 12 detectadas (orden del reparto, base al final del periodo, base y anatocismo, vencimiento el
  mismo día, mínimo de 15 días, orden del mismo día, método de las cuotas, saldo a favor, intereses registrados, cierre
  como pago).
- Verificación: `npm run check` (426 unitarias, build) y `npm run test:integration` (92).

**Resultado de 19.3 (2026-12-23).** Servicio de préstamos en `src/modules/loans/`:
- `ledger.ts`: `loadLoans` arma cada préstamo con su línea de tiempo a partir de los movimientos de su cuenta
  (`loanEventsFromLedger`, dominio nuevo con 6 pruebas: lo que sube lo que se debe es desembolso y lo que lo baja es
  abono, sea transferencia, ajuste o un movimiento hecho desde Movimientos; los intereses de la app se excluyen y el
  cierre es `WRITE_OFF`); `syncLoanInterest` causa los periodos cerrados no registrados (`YIELD` si me deben, `FEE` si
  debo, `source = SYSTEM`, "Intereses al dd/mm/aaaa · persona"), con la marca única antes del movimiento como en 18.13;
  `recalculateLoanInterest` borra y vuelve a causar los periodos que terminan **después** de una fecha (y quita la
  fecha del cierre si se borró su movimiento); `syncLoansAfterMovement` lo llama `createTransaction`,
  `updateTransaction` y `deleteTransaction` cuando tocan la cuenta de un préstamo.
- `service.ts`: `createLoan` (con cuenta → `TRANSFER`; sin cuenta → saldo inicial; nombre por defecto "Préstamo a …" /
  "Deuda con …"; causa de una vez los meses ya cerrados), `updateLoan` (persona, nombre, notas y condiciones; si
  cambian, recalcula desde el inicio), `lendMore`, `recordLoanPayment` (no más de lo que se debía ese día; devuelve el
  reparto), `writeOffLoan` / `undoLoanWriteOff` ("Préstamos incobrables" como gasto o "Deudas perdonadas" como ingreso,
  creadas si no existen), `setLoanArchived` (solo sin saldo) y `deleteLoan` (solo sin abonos ni más movimientos; se
  lleva la transferencia inicial y sus intereses). Cuentas de origen/destino: banco, billetera, efectivo o cajita,
  activas y en pesos; fechas no futuras ni antes del préstamo.
- `queries.ts`: `listLoans`, `getLoanDetail` (periodos de interés, cuotas con su estado, reparto de cada abono y
  movimientos) y `getLoansOverview` (me deben, debo, próximo cobro y pago, atrasados). El estado se **proyecta a hoy**
  (`projectLoan`, dominio): incluye los intereses de periodos cerrados aún no registrados (`unrecordedInterest`).
- `schemas.ts` (Zod con el campo de cada error de condiciones: `validateLoanTerms` ahora devuelve `{ field, message }`;
  `defaultInterestDay`: el día del préstamo o el de la primera cuota) y `actions.ts` con `authedAction`.
- Pruebas: `loans/loans.int.test.ts` (**17** contra la BD): prestar con intereses causados una vez y saldo = lo que se
  debe; abono con fecha pasada (20.000 a intereses + 400.000 a capital, y el interés del 5/12 baja a 12.000); borrar el
  abono desde Movimientos recalcula y un interés borrado a mano no vuelve; abono menor que los intereses; base "monto
  prestado"; sin interés con fecha esperada vencida (atrasado) y prestar más; debo con `FEE`, abono y pasivo en el
  patrimonio; préstamo que ya existía; cuotas fijas atrasadas y al día; dar por perdido (416.000 con intereses),
  deshacerlo y borrar su movimiento desde Movimientos; me la perdonaron; editar condiciones; prestar más desde
  Movimientos; archivar y borrar; validaciones; nada a medias; otro usuario; resumen. Mutaciones: 14 de 14 detectadas
  (una sobrevivía —borrar el cierre desde Movimientos— y se agregó su prueba; otra mostró que causar antes de cerrar
  sobraba y se quitó).
- Verificación: `npm run check` (436 unitarias, build), `npm run test:integration` (109) y `npm run test:e2e` (2).

**Resultado de 19.4 (2026-12-23).** Pantalla de préstamos:
- `/prestamos` ("Préstamos" en `NAV_ITEMS` después de Tarjetas, ícono `HandCoins`): tarjetas **Me deben**, **Debo** y
  **Próximo cobro / pago** (el más cercano de los dos, con "Cobrar"/"Pagar", persona y fecha) más el aviso de
  atrasados; tablas "Me deben" y "Debo" (préstamo con persona y fecha, saldo con los intereses pendientes, tasa y base,
  forma de pago, próxima cuota o fecha esperada, estado con ícono y texto, menú); "Archivados"; estado vacío.
- Detalle `/prestamos/[id]`: estado y menú; botones **Registrar abono** y **Prestar más / Recibir más**; tarjetas de
  saldo (capital + intereses), prestado (abonado e intereses causados) y condiciones (con el próximo cobro o pago);
  aviso de intereses causados aún sin registrar; gráfica "lo que te debía / debías al cierre de cada mes" con "Ver como
  tabla" (`owedByMonth`, dominio nuevo con su prueba); tabla de cuotas con su estado; intereses causados por periodo
  (base e interés, "Por registrar"); abonos con su reparto (y el cierre); movimientos de la cuenta.
- Diálogos (`components/`): *Nuevo préstamo* (Presté / Me prestaron, persona, monto, fecha, cuenta de donde sale o a
  donde llega —o "Ya existía"—, condiciones y vista previa: interés del primer mes y su fecha, o las cuotas y los
  intereses en total), *Editar condiciones* (aviso de que se recalculan los intereses), *Registrar abono* (reparto
  interés/capital antes de guardar, "Saldar todo", aviso con el reparto real y "Deshacer"), *Prestar más*, *Dar por
  perdido* / *Me la perdonaron* y *Deshacer cierre*; archivar (solo sin saldo) y eliminar en el menú.
- Dominio: `labels.ts` (estado según quién debía: "Dado por perdido" / "Perdonada"; cuotas; "2 % mensual sobre el
  saldo"; "4 cuotas fijas, el día 1") con 3 pruebas; `summarizeLoans` (el resumen de `getLoansOverview` sin volver a
  cargar).
- Navegador (usuario temporal, sin capturas): crear a Juan ($ 1.000.000 al 2 % desde el 5/09) mostró $ 1.060.000 con
  $ 60.000 de intereses; el abono de $ 420.000 del 20/10 se repartió 20.000 / 400.000 y dejó $ 632.000 (intereses
  20.000 / 20.000 / 12.000); una deuda en 4 cuotas sin interés quedó "Atrasado" con la cuota 1 como próximo pago; dar
  por perdido y deshacer funcionaron; a 390 px sin scroll horizontal. La vista previa del abono usa lo que se debe hoy
  (con una fecha pasada el reparto real puede variar; el formulario lo dice y el aviso muestra el real). Como en
  Tarjetas, el menú queda abierto al cerrar un diálogo abierto desde él.
- Verificación: `npm run check` (440 unitarias, build), `npm run test:integration` (109) y `npm run test:e2e` (2).

**Resultado de 19.5 (2026-12-23).** Los préstamos entran en el resto de la app:
- **Selectores de cuentas**: `listAccountOptions` ya no ofrece préstamos (se manejan desde Préstamos, D-31) salvo con
  `includeLoans`, que usan Movimientos y Registrar. Así no se puede fondear un CDT, aportar a un fondo o pagar una
  tarjeta "desde Préstamo a Juan".
- **Movimientos**: los préstamos aparecen en el filtro de cuentas, en el CSV (nombre de la cuenta) y como origen o
  destino de una **transferencia** (prestar o abonar; recalcula los intereses, 19.3). Un ingreso o gasto sobre un
  préstamo se rechaza ("Un préstamo no lleva ingresos ni gastos…") y el formulario no los ofrece en "Pagar con" ni en
  "Cuenta" (sus intereses y su cierre los registra Préstamos). Las rutas por tipo apuntan a `/prestamos` (19.1).
- **Cuentas**: el encabezado suma "Debes $ X en préstamos" y "Te deben $ Y"; secciones **Préstamos que debo (deudas)**
  y **Préstamos que me deben**, enlazadas a cada préstamo. No suman al disponible.
- **Patrimonio**: lo que me deben es un activo con su propio grupo **"Préstamos que me deben"** en la distribución por
  entidad (antes caía en "Sin entidad", mezclado con el efectivo); lo que debo es pasivo (19.1). Por tipo e historial
  cuadran con el total (probado).
- **Recurrentes**: el modelo solo tiene ingresos y gastos (sin cuenta destino), así que un abono mensual fijo a un
  préstamo **no** se puede programar; los préstamos tampoco se ofrecen como cuenta de una regla (queda en §12).
- Pruebas: `loans/loans-integration.int.test.ts` (4: selectores, Movimientos —transferencias sí, ingresos y gastos
  no—, patrimonio e historial, recurrentes) y la unitaria del patrimonio con el grupo nuevo. Mutaciones: 3 de 3
  detectadas.
- Navegador (usuario temporal): Cuentas con las dos secciones y el encabezado; en Registrar, "Pagar con" sin préstamos
  y "Hacia" de una transferencia con "Préstamo a Juan" y "Deuda con Mamá".
- El texto "Deudas de tarjetas de crédito" de Resumen (que ya incluye lo que debo en préstamos) se corrige en 19.6.
- Verificación: `npm run check` (440 unitarias, build), `npm run test:integration` (113) y `npm run test:e2e` (2).

**Resultado de 19.6 (2026-12-23).** Préstamos en Resumen y Tableros:
- **Resumen**: widget **"Préstamos"** (solo si hay préstamos con saldo): te deben, debes, aviso de atrasados y el
  **próximo cobro** y **próximo pago** (cuota o fecha esperada, "vencida el …" si pasó), enlazados al préstamo. La
  rejilla de widgets se adapta a 3, 4 o 5. La línea bajo la distribución pasa de "Deudas de tarjetas de crédito" a
  nombrar lo que hay: "Deudas de tarjetas de crédito", "de préstamos" o "de tarjetas de crédito y préstamos".
- **Tableros → "Préstamos"** (`getLoansReport`, mismo rango que el flujo de caja; en la navegación interna solo si
  hay préstamos): intereses a tu favor y a tu cargo en el rango, lo que te deben y lo que debes al final; gráficas de
  **intereses por mes** (a favor / a cargo, barras) y **saldo al cierre de cada mes** (te deben / debes), cada una con
  "Ver como tabla" (`dashboard/domain/loan-report.ts`, 3 pruebas).
- **Rentabilidad de tus productos**: los préstamos que me deben **con interés** son un tipo más ("Préstamos", con su
  tasa mensual llevada a E.A. —`eaFromMonthlyPct` en `lib/finance.ts`—, saldo, intereses causados como rendimientos y
  los aún sin registrar); el tipo solo aparece si hay alguno (prueba nueva en `product-yields.test.ts`). Color fijo
  `CHART_COLORS[3]` en la gráfica de E.A.
- **Flujo de caja**: prestar, abonar y los intereses no son ingreso ni gasto; "dar por perdido" sí es gasto
  (verificado). Los tableros aparecen aunque solo haya préstamos (`hasDashboardData`).
- Pruebas: `loans/loans-dashboard.int.test.ts` (5: tableros con solo préstamos, flujo de caja, reporte con intereses y
  saldos por mes calculados a mano, rentabilidad sin los préstamos sin interés, resumen). Mutaciones: 7 de 7
  detectadas (la primera versión mutaba `CASHFLOW_TYPES`, que la consulta no usa: se repitió sobre el filtro real).
- Navegador (usuario temporal, sin capturas): Resumen con ingresos y gastos en $ 0, "Deudas de préstamos", la
  distribución con "Préstamo que me deben" y el widget con el próximo cobro; Tableros con la sección y sus tablas
  (intereses 20.000 por mes, saldos 1.000.000 → 1.060.000 y 2.000.000 → 2.040.000) y "Préstamos (1 activos) 26,82 %".
- Verificación: `npm run check` (445 unitarias, build), `npm run test:integration` (118) y `npm run test:e2e` (2).

**Resultado de 19.7 (2026-12-23).** Préstamos en el bot de Telegram:
- **Registrar** (`parseLoanMessage` en `telegram/parser.ts`): `juan me pagó 200k @nequi` (abono que recibo),
  `le pagué a mamá 300k @nomina` (abono que hago), `le presté 500k a juan @nequi` (presto) y
  `mamá me prestó 1M al 2%` (me prestan); también "abonó", "devolvió", fecha y tasa ("2 %", "1,5%"). Sin persona,
  prestar pide los datos (ayuda); un abono sin persona o a alguien sin préstamo sigue siendo un movimiento normal
  ("me pagaron 500k", "le pagué a la señora 20k").
- **Persona** con coincidencia difusa (`matchLoan` en `matching.ts`, solo sobre la persona y dentro del lado: me
  deben / debo; los cerrados no cuentan). Una pista con más palabras es otra persona ("Juan Pablo" no es "Juan"); si
  empatan dos préstamos, el bot los lista y pide el nombre completo. Cuenta `@…` entre las de banco, billetera, efectivo y
  cajitas en pesos (o la predeterminada).
- **Borrador y confirmación** (`loanDraftSchema`, 🤝 "¿Lo registro?"): monto, de qué cuenta sale o a cuál llega, el
  reparto **intereses / capital** del abono y lo que **quedaría debiendo**; para un préstamo nuevo, sus condiciones
  ("Sin interés" o "2 % mensual sobre el saldo", cuando se pueda). Prestar más a alguien con préstamo usa el mismo (la
  tasa no cambia, con aviso). Abonos que superan lo debido, cuentas no encontradas y fechas futuras dan error claro.
- Al confirmar: `createLoan`, `lendMore` o `recordLoanPayment` con origen **TELEGRAM** (nuevo `meta.source` en el
  servicio; `createLoan` devuelve también el id de la transferencia). **"↩️ Deshacer"** (`undoloan:<id>`) y
  `/deshacer` borran el movimiento, o el préstamo entero si era nuevo.
- **`/prestamos`**: "Te deben" y "Debes" con totales, saldo por persona (intereses incluidos), tasa, próximo cobro o
  pago y "⚠️ Atrasado"; ejemplo con la primera persona. `BOT_COMMANDS` y `HELP_TEXT` (sección "Préstamos").
- **IA**: el contexto lleva las personas con préstamos y el prompt indica que prestar, recibir prestado o abonar a un
  préstamo personal no es un movimiento (lo atiende el parser).
- Pruebas: `parser-loans.test.ts` (6), `matching-loans.test.ts` (4), `messages-loans.test.ts` (7), `ai.test.ts`
  ajustada y `telegram-loans.int.test.ts` (6: préstamo nuevo, prestar más y abono con deshacer, me prestan al 2 % con
  `/deshacer`, abono sin préstamo y errores, persona ambigua, `/prestamos`). Mutaciones: 8 de 8 detectadas. Sin
  prueba con Telegram real (la red lo bloquea): el servicio se prueba contra la BD.
- Verificación: `npm run check` (462 unitarias, build), `npm run test:integration` (124) y `npm run test:e2e` (2).

**Resultado de 19.8 (2026-12-23).** Cron de préstamos y recordatorios:
- **Intereses en el cron** (`accrueDueLoanInterest` en `loans/service.ts`, paso 3 de `runDailyJobs`, después de los
  extractos de tarjetas): causa los intereses de los periodos ya cerrados de todos los préstamos activos con
  `syncLoanInterest` (idempotente; recupera los días en que el cron no corrió). Cada préstamo va en su propia
  transacción: uno con error no frena a los demás (`errors` en el resultado).
- **Cuándo avisar** (`loans/domain/reminders.ts`, puro): `loanDueDates` da la próxima fecha que aún no pasa (la cuota
  siguiente o, si se paga cuando se pueda, la fecha acordada por todo lo que se debe) y lo vencido (la fecha más
  reciente, cuánto y cuántas cuotas); `loanReminderKind` decide el aviso: **N días antes**, **el mismo día** y **uno
  por cada fecha vencida nueva** al día siguiente. Si el cron no corrió un día, el aviso sale al siguiente. La próxima
  fecha manda; si además hay atraso, el aviso lo menciona.
- **Envío** (`sendLoanReminders` en `telegram/notifications.ts`, después de los de tarjetas; candidatos con
  `listLoanReminderCandidates`): un mensaje por usuario (`loanReminderText`) con "Hoy", "Pronto" y "⚠️ Atrasados",
  "Cobrar a …" (me deben) o "Pagar a …" (debo), monto, cuota o "fecha acordada", el ejemplo para registrar el abono
  desde el chat (`juan me pagó 300000` o `le pagué a mama …`) y el enlace a Préstamos. Cada préstamo se marca
  (`LoanDetails.lastReminderOn`) **antes** de enviar con una actualización condicional; si ningún chat lo recibió, se
  libera para reintentar. Los préstamos saldados, cerrados o archivados no avisan.
- **Preferencias → "Recordatorios de préstamos"** (`LoanReminderForm`): 1, 2, 3 (por defecto), 5 o 7 días antes de
  cada cobro o pago, o no enviar (`User.loanReminderDays`, ya existía desde 19.1; sin migración nueva).
- Pruebas: `loans/domain/reminders.test.ts` (5), `telegram/loan-reminders.test.ts` (2) e integración
  `loans/loans-cron.int.test.ts` (3, con el bot simulado: intereses recuperados sin duplicar, hoy/pronto/atrasado de
  cobro y de pago, saldado y lejano sin aviso, corrida repetida, fallo de envío, dos corridas a la vez y apagados).
  Mutaciones: 8 de 8 detectadas (marca sin condición, sin liberar al fallar, aviso de hoy repetido, sin aviso de
  atraso, la cuota de hoy fuera de la próxima, ventana sin inicio, el cron sin causar y apagados que igual se envían).
  Comprobado aparte que el ejemplo con alias (`le pagué a tio_luis …`, `juan_pablo me pagó …`) lo entiende el bot.
- Navegador (usuario temporal, sin capturas): la tarjeta nueva en Preferencias con sus 6 opciones; guardar "5 días
  antes" persiste al recargar y no toca la de tarjetas. Sin prueba con Telegram real (la red lo bloquea).
- Verificación: `npm run check` (469 unitarias, build), `npm run test:integration` (127) y `npm run test:e2e` (2).

**Resultado de 19.9 (2026-12-23).** Prueba E2E y plan de pruebas de préstamos:
- **`e2e/loans.spec.ts`** (humo, mismo usuario temporal que las otras dos): prestar $ 1.000.000 al 2 % mensual
  desde "Nómina E2E" con fecha del día 1 de hace dos meses (vista previa "Interés del primer mes: $ 20.000") → en
  Préstamos se deben **$ 1.040.000** ("incluye $ 40.000 de intereses", "Al día") → **"Patrimonio hoy"** sube solo los
  $ 40.000 de intereses (prestar es una transferencia: no lo baja) → abono de $ 100.000 con la vista previa y el aviso
  "$ 40.000 a intereses y $ 60.000 a capital" → el detalle queda en $ 940.000 con el abono en "Abonos" → el patrimonio
  no cambia con el abono. El plan decía "el patrimonio sin cambiar": con intereses ya causados sube por ellos, así que
  la prueba compara contra el valor de antes más los intereses. No toca "Ahorros E2E" ni los gastos del mes (lo que
  revisa la prueba general). Detecta un error: si el patrimonio no sumara lo que me deben, falla (3.040.000 esperado,
  2.000.000 recibido; se restauró).
- **`docs/PLAN_DE_PRUEBAS.md`**: sección **19. Fase 19 — Préstamos** con **33 casos** (PRE-01 a PRE-33) y datos de
  prueba con montos esperados calculados con las funciones reales (Juan $ 1.040.000; Ana con las dos bases: $ 530.000
  sobre el saldo y $ 540.000 sobre el monto prestado tras un abono pasado; Mamá en 3 cuotas atrasadas; Pedro "ya
  existía" y vencido; cuotas con interés: 4 de $ 262.624 y $ 50.495 de intereses, o 4 de $ 270.000 y $ 80.000): pantalla
  y validaciones, los dos tipos, las dos bases, las dos formas de pago, abonos (reparto, deshacer, saldar todo, fechas),
  prestar más, editar condiciones, dar por perdido / me la perdonaron y deshacer, saldar, archivar y eliminar, Cuentas,
  Movimientos, Resumen, Tableros, Telegram, cron (intereses por registrar) y recordatorios, celular y modo oscuro.
  Transversales, Resumen por fase y Registro pasan a ser las secciones 20 a 22 (índice y referencia actualizados);
  BASE-01 incluye "Préstamos" en el menú. Tabla resumen: **321 casos** (19 — Préstamos: 33, por probar).
- **Corrección** encontrada al escribir PRE-06: la vista previa de cuotas fijas decía "4 cuotas de $ 262.624 (la
  última, $ 262.624)", porque la última cuota difiere en centavos; ahora compara los montos en pesos
  (`loan-form-dialog.tsx`). Comprobado en el navegador (usuario temporal, sin capturas).
- Verificación: `npm run check` (469 unitarias, build), `npm run test:integration` (127) y `npm run test:e2e` (3).

**Resultado de 19.10 (2026-12-23).** Documentación de préstamos, verificada contra el código:
- `DATA_MODEL.md`: sección nueva **12. Préstamos** (cómo se registra cada operación, `LoanDetails` y
  `LoanInterestCharge` con todos sus campos, estados derivados, restricciones y quién escribe cada uno); tipos de cuenta,
  `User.loanReminderDays`, relaciones, cascadas, borradores del bot, regla de integridad 15, migración
  `20261223201904_loans` y mapa con 29 tablas y 18 enums. Se renumeraron 13–16 y se corrigieron restos de la Fase 18
  (la migración `card_installments`, los conteos de tablas, `FEE` de las cuotas y `CardInstallmentPlan` al borrar).
- `ARCHITECTURE.md`: módulo `loans` en la tabla y el grafo (con el enlace controlado `transactions → syncLoansAfterMovement`),
  `prestamos/`, la rama de préstamos del bot (§6.4), el cron en el orden real (§6.5: intereses y recordatorios), tipos de
  cuenta en el ER (§7.1–7.2) y Seguridad; conteos de pruebas al día.
- `FINANCIAL_CALCULATIONS.md`: sección nueva **9. Préstamos entre personas** (registro de cada operación; reglas de
  condiciones, intereses —con las dos bases—, abonos, cuotas fijas, cierre y recordatorios) con ejemplos **calculados
  ejecutando las funciones reales**: Juan, Ana con las dos bases, fechas de causación, cuotas francés / monto prestado
  y meses cortos, dar por perdido, línea de tiempo de recordatorios, Resumen/Tableros y patrimonio. Se renumeraron
  10–12.
- `USER_GUIDE.md`: sección nueva **7. Préstamos** (7.1–7.11) y préstamos en el orden de configuración, menú, Resumen,
  Movimientos, Cuentas, Tableros (12.5), Recurrentes, Telegram y Preferencias; glosario (12 términos nuevos) y preguntas
  frecuentes ("¿Por qué prestar no es un gasto?", abono casi todo a intereses, intereses "Por registrar", abono
  mensual fijo, gasto o ingreso en un préstamo, "Atrasado"). Se renumeraron 8–15 con sus anclas.
- `TELEGRAM_BOT.md`: sección nueva **6. Préstamos** (sintaxis, ejemplos y rechazos **pasados por el parser real**, a
  qué préstamo va, cuenta, errores, borrador y deshacer, `/prestamos`, trampas), la IA con `loanPeople`, **10.
  Recordatorios (CDTs, tarjetas y préstamos)**, 9 filas de solución de problemas y la sección técnica. Se renumeraron
  7–12.
- `DESIGN_SYSTEM.md` (estados del préstamo y de las cuotas, "Por registrar", el diálogo del abono con su reparto, el
  formulario de condiciones, §5.9 "Deudas y préstamos", gráficas y colores), `SECURITY.md` (qué datos se guardan, la
  IA solo recibe los nombres, §7.6 préstamos en Telegram y recordatorios), `DEPLOYMENT.md` (cron, migración de la Fase
  19 tras `git pull` y al desplegar, el aviso de `migrate dev` con enums) y `README.md`.
- Este plan: requisito 14 construido (§3); lo que se precisó al implementar D-31 a D-34 (§6); `User`, tablas y
  migraciones (§8, que además no listaba `card_installments` de la Fase 18); reglas de préstamos (§9); contratos de
  `accounts`, `telegram`, `dashboard` y `loans` (§10); riesgos (§12).
- Lo escribieron cuatro sub-agentes en paralelo (modelo de datos, arquitectura, despliegue y seguridad; cálculos; guía
  de usuario, README y diseño; bot) y se revisó. **Errores encontrados al documentar y corregidos** (con pruebas):
  - Un préstamo **saldado o dado por perdido a mitad de un periodo** volvía a causar el interés de ese periodo al
    cerrarlo (la base es el capital al inicio): quedaba otra vez "Al día" con $ 20.000, contra lo que promete el
    diálogo ("Desde esa fecha no se cobran más intereses"), y una prueba de integración con fechas fijas iba a fallar
    desde el 01/01/2027. Ahora `accrueInterest` no causa un periodo si el capital quedó en 0 antes del día de
    causación (saldar ese mismo día sí paga el interés del día). 2 pruebas unitarias nuevas, la del cierre ajustada y
    una de integración que causa con una fecha futura.
  - En el chat, una sola palabra en común bastaba para emparejar a la persona (`juan carlos me pagó 50k` abonaba al
    préstamo de **Juan Pablo**) y las palabras sueltas se sumaban al nombre (`juan me pagó 200k de la deuda` → "juan
    deuda"; `le presté 500k a juan para el arriendo` creaba "Juan para arriendo"). Ahora la persona es el primer grupo
    de palabras (lo cierran el verbo, el monto, la cuenta, la fecha, la tasa o `para`/`por`/`porque`/`que`/`pues`) y
    cada palabra escrita debe estar en el nombre.
  - `juan me pagó 200k` sin un préstamo con Juan se guardaba como **gasto** (el tipo por defecto). Ahora responde
    "😕 No encontré un préstamo de “juan” que te deba…" y sugiere `i …` si era un ingreso; un tipo explícito al inicio
    (`i`, `g`, `ingreso`, `gasto`, `/i`, `/g`) hace que no se lea como préstamo. Los préstamos nuevos con el alias
    `juan_pablo` se llaman "Juan pablo" (sin `_`).
  - Menores: la gráfica de préstamos de Tableros usaba verde para "a tu cargo / debes" (ahora naranja, la regla de
    ingreso vs gasto del sistema de diseño); la pista de "Patrimonio hoy" sin deudas ahora nombra los préstamos; dos
    comentarios desactualizados (`net-worth.ts` y el de borrar intereses en `transactions/service.ts`).
  - Pruebas nuevas: 3 del dominio de intereses, 2 del parser, 1 del emparejamiento y 2 casos de integración (bot y
    servicio). Mutaciones: 6 de 6 detectadas (persona sin cortar, sin tipo explícito, sin `para`, una palabra basta,
    dinero recibido sin préstamo como gasto, cierre a mitad de periodo que causa).
  - Quedan en la §12 (f a k) los que no se corrigieron.
- También se cerró un `npm run db:migrate` de 19.1 que seguía colgado en segundo plano esperando una respuesta (la
  migración ya estaba aplicada con `--create-only` + `db:deploy`).
- Verificación: `npm run check` limpio (lint, tipos, 474 pruebas unitarias en 52 archivos y build), 127 pruebas de
  integración en 19 archivos, 3 E2E (tarjetas, préstamos y smoke) y 325 enlaces y anclas sin rotos.

*Aceptación de la fase:* se puede registrar un préstamo que hice y uno que me hicieron, con y sin interés, con
interés sobre el saldo o sobre el monto prestado, pagado cuando se pueda o en cuotas fijas; los intereses se causan
solos cada mes sin duplicarse; cada abono muestra cuánto fue a intereses y cuánto a capital; "me deben" y "debo"
aparecen en Préstamos, Cuentas, Resumen y el patrimonio, sin contar el préstamo como gasto ni como ingreso; desde
Telegram se consulta y se registra con confirmación, y llegan los recordatorios.
*Verificación por paso:* `npm run check` + `npm run test:integration` (desde 19.3) + `npm run test:e2e` (desde 19.9)
+ prueba en el navegador; documentos actualizados en 19.9–19.10.

**Orden recomendado:** 0.5 → 8 → 9 → 5 → 7 → 11 → 12 → 13 → 10 → 14 → 15 → 16 → 17 → **18** → **19** (tarjetas: si
quieres publicar ya con tarjetas, haz la Fase 18 antes de la 16; dentro de cada fase, en orden y empezando por el
paso .0; préstamos: la Fase 19 reutiliza la tabla de amortización de 18.13) (la documentación de despliegue puede
adelantarse si quieres publicar antes).

---

## 12. Riesgos, deudas técnicas y cosas a vigilar

1. **Pruebas en navegador parciales.** El primer recorrido (0.5.5) cubrió login, cuentas, movimientos, cajitas y
   fondos; lo construido después (desde 5.4) solo tiene tipos, lint y pruebas unitarias hasta la ronda final.
2. **`npm run build`** pasó en 0.5.5; correrlo de nuevo antes de cada ronda de pruebas (detecta errores de límites
   cliente/servidor que el typecheck no ve).
3. `next/font/google` descarga Geist en build; detrás del proxy corporativo podría fallar en local
   (en Vercel no). Si pasa, usar `NODE_OPTIONS=--use-system-ca`.
4. HSTS se envía también en desarrollo (localhost); inofensivo pero se puede limitar a producción.
5. CSP usa `'unsafe-inline'` para scripts (next-themes); mejora futura: nonces.
6. `ENCRYPTION_KEY` **no debe cambiar** después de activar 2FA (los secretos quedarían ilegibles; habría que
   usar `--disable-2fa` y reactivar).
7. Monedas: solo COP y USD (enum). Agregar otra requiere migración.
8. Un instrumento solo se puede operar desde una cuenta de broker de su misma moneda (simplificación,
   validada en `modules/investments/service.ts`).
9. Saldos históricos se recalculan en cada carga; con muchos años de datos podría requerir snapshots
   mensuales precalculados (optimización futura).
10. `date-fns` está instalado pero casi no se usa (todo está en `lib/dates.ts`); se puede quitar.
11. `RateInput` (cajitas) y `DecimalInput` (compartido) hacen casi lo mismo; se puede reemplazar el primero por
    el segundo con `suffix="% E.A."`.
12. Fondos: el descuadre por aportes con fecha anterior a un extracto se detecta y se corrige con un botón
    (no automáticamente). Si molesta, se puede llamar `resyncFund` desde el servicio de movimientos.
13. **Bugs encontrados al escribir `docs/PLAN_DE_PRUEBAS.md` (D-1 a D-4) — todos corregidos el 2026-12-14:**
    (D-1) selectores obligatorios sin elegir mostraban el error genérico de Zod en inglés → helper
    `requiredId(mensaje)` en `lib/validation.ts` (usarlo para todo id obligatorio); (D-2) transferencias entre
    monedas sin "Monto recibido" → el servidor lo exige (`UserError` acepta el campo); (D-3) totales de Movimientos
    sumaban COP y USD → `totalsInCop` (`transactions/domain/totals.ts`) con la TRM al cierre de cada mes
    (`conversionDate`, ahora en `fx/domain/convert.ts`, la misma regla del tablero), con aviso si falta TRM;
    (D-4) "Origen" del CSV → `TRANSACTION_SOURCE_LABELS` en `ledger.ts`.

**Encontrados al escribir la documentación (17.4, 2026-12-15) — pendientes de decidir:**
- ~~*Sesión*: la cookie no se re-emite al extender la sesión; dura 14 días desde el login aunque se use a diario.~~
  **Corregido el 2026-12-15** (`proxy.ts` renueva la cookie en cada navegación `GET`; `session-cookie.ts`).
- *Seguridad*: ~~`user:create --disable-2fa`/`--reset-password` con un usuario inexistente sigue al flujo de creación;
  activar 2FA no pide la contraseña; cambiar `ENCRYPTION_KEY` con 2FA activo da una pantalla de error al iniciar sesión
  (no un mensaje)~~ **corregidos el 2026-12-15** (el script exige que el usuario exista y `--disable-2fa` cierra
  sesiones; activar pide la contraseña; `TotpSecretUnreadableError` con mensaje y salida por código de recuperación).
  Siguen pendientes: anti-replay y consumo de códigos de recuperación sin actualización condicional (carrera teórica);
  desde la app no se puede pasar el 2FA a un celular nuevo con un código de recuperación. Detalle en SECURITY.md.
- *Bot*: ~~`venta 50000` cae en Impuestos; el primer número es el monto (`taxi 2 personas 20000` registra $ 2)~~
  **corregidos el 2026-12-15** (tipeo con la misma primera letra, "venta/vendí" al inicio = ingreso, monto = el número
  con marca de dinero o el mayor). Pendiente: `me pagaron …` no llega a Reembolsos.
- ~~*CDT con pago periódico*: la app no registra los pagos mensuales/trimestrales y al liquidar sugiere el total de
  intereses: si el banco ya los pagó, se contarían dos veces.~~ **Corregido el 2026-12-15**: "Registrar intereses"
  (`payCdtInterest`, deshacer con `revertCdtInterestPayment`) y la liquidación sugerida descuenta lo ya pagado.
- *Origen de movimientos*: operaciones de inversión y "Cuadrar saldo" quedan con `source = WEB` (D-9 dice `SYSTEM` para
  lo automático; discutible porque las inicia el usuario).
- *UI*: no hay botón para borrar precios registrados ni TRM antiguas (las acciones existen); los movimientos automáticos
  (apertura/liquidación de CDT, aperturas) se pueden editar desde Movimientos y descuadrar el producto.
- *Tarjetas* (encontrado al documentar, 18.11): en el historial de extractos, uno viejo que no se pagó queda "Vencido"
  para siempre aunque su deuda se haya pagado después (el saldo del extracto siguiente la incluye y los pagos nuevos se
  enlazan a ese). La deuda y el extracto actual están bien; solo el estado del histórico confunde. Opción: marcar como
  "Saldado en el extracto del …" un extracto anterior cuando el siguiente queda pagado.
- *Tarjetas: cuentas `CREDIT_CARD` por las acciones de Cuentas* (18.11): `updateAccount`, `setAccountArchived`,
  `deleteAccount` y `adjustBalance` aceptan cualquier cuenta propia; la UI no las ofrece para tarjetas (Cuentas solo
  lista banco, billetera y efectivo), pero una llamada armada a mano podría archivar la cuenta sin la ficha `Card` o
  cambiar su saldo inicial. Mismo patrón que CDTs y cajitas. Tampoco hay índice único en `Card.accountId` (una ficha por
  cuenta de crédito lo garantiza el código). Con un monto escrito, *Pago mínimo* / *Pago total del extracto* no exigen
  extracto (la UI y el bot no lo permiten así).
- *Tarjetas: pago por chat con fecha pasada* (18.12): el borrador calcula el monto con la deuda y el extracto de **hoy**
  y `payCard`, al confirmar, con los de la fecha del pago; con una fecha pasada el monto confirmado puede diferir del
  mostrado (o un abono puede fallar al confirmar). Raro en la práctica (se paga con fecha de hoy); está documentado en
  TELEGRAM_BOT.md. Opción: calcular el borrador con la deuda a la fecha del pago.
- *Préstamos* (19.3): (a) los intereses de un mes cerrado se registran con la siguiente operación del préstamo o con
  el cron diario (19.8); entre el cierre del periodo y la corrida del cron, las pantallas los muestran ("Por
  registrar") pero el saldo contable —y el patrimonio— todavía no. (b) Un movimiento con fecha anterior (o cambiar las condiciones) vuelve a causar
  los intereses de los periodos siguientes, también los que se habían borrado a mano. (c) Un `YIELD`/`FEE` puesto a
  mano en la cuenta de un préstamo (no causado por la app) cuenta como desembolso. (d) La tasa no tiene historial:
  cambiarla recalcula desde el inicio. (e) Recurrentes no programa transferencias: un abono mensual fijo a un préstamo
  se registra a mano (o con el bot, 19.7); opción futura: reglas recurrentes de tipo transferencia. Encontrados al
  documentar (19.10), sin corregir: (f) en el chat, un préstamo **saldado** que no se ha archivado sigue contando:
  `le presté …` a esa persona le presta más (lo reabre) en vez de crear uno nuevo. (g) "↩️ Deshacer" sobre la
  confirmación de un préstamo **nuevo** después de que ya tiene otro movimiento borra solo la transferencia inicial (como
  borrarla en Movimientos), no el préstamo; el saldo puede quedar raro hasta corregirlo en la app. (h) Los préstamos
  creados desde el chat quedan "cuando se pueda" sin fecha esperada: no envían recordatorios hasta ponerla en la app.
  (i) `writeOffLoan` busca la categoría por nombre exacto: reutiliza una "Préstamos incobrables" archivada y puede
  crear una casi duplicada si la del usuario difiere en mayúsculas. (j) `adjustBalance` (Cuentas → "Cuadrar saldo") no
  llama a `syncLoansAfterMovement`; hoy la UI no lo ofrece para préstamos. (k) El ejemplo al final del recordatorio
  usa el primer préstamo por nombre y, si además tiene atraso, el monto de la próxima cuota.
- *Tarjetas: compras a cuotas* (18.13): (a) la cuota 1 se causa por un mes completo y el banco puede cobrarla por
  días desde la compra; se corrige borrando el interés en Movimientos (los `FEE` no se editan) y usando "Cargo del
  banco". (b) La guarda contra dos cierres a la vez (`skipDuplicates` + `if (!count) continue`) no se puede probar en
  local porque `prisma dev` serializa las transacciones; en Neon sí compiten. (c) Borrar la compra no recalcula al
  instante los extractos ya cerrados (como cualquier movimiento: el cron los recalcula dentro de los 93 días);
  diferir, cambiar o dejar de diferir sí. (d) Editar la compra (monto o fecha) vuelve a causar todos sus intereses,
  también los que se habían borrado a mano.

---


## 13. Backlog futuro (ideas)

- Tarjetas (fuera de la Fase 18): cupo internacional en USD, importar el extracto de la tarjeta desde un PDF o CSV del
  banco, diferir a cuotas desde Registrar o desde el bot (hoy solo en el detalle de la tarjeta).
- Préstamos (fuera de la Fase 19, según 19.0): préstamos en dólares, tasa con historial ("aplica desde"), compartir
  con la otra persona un resumen de lo que debe.
- Migrar el cron de `vercel.json` (Cron Jobs, ahora "legado") a Vercel *Schedules* (permite zona horaria de Bogotá).
- API de precios (Alpha Vantage/Yahoo) vía `PriceProvider` + cron; TRM automática (datos abiertos del Banco de la República).
- Presupuestos por categoría con alertas (y aviso por Telegram).
- Importar extractos bancarios (CSV/PDF) y conciliación.
- Adjuntar comprobantes (Vercel Blob).
- Metas de ahorro independientes de cajitas.
- Multiusuario real (registro por invitación, ya soportado por el modelo con `userId`).
- Reporte anual para declaración de renta (rendimientos, retenciones, saldos a 31 de diciembre).
- Notas de voz en Telegram (transcripción) para registrar gastos.

---

## 14. Plantilla para pedirle un paso a un agente de IA

```text
Lee docs/DEVELOPMENT_PLAN.md (secciones 5 a 10) y AGENTS.md.
Ejecuta SOLO el paso <N.M> de la sección 11. No hagas otros pasos.
Sigue las convenciones de la sección 7 y las decisiones de la sección 6.
No cambies prisma/schema.prisma salvo que el paso lo pida.
Antes de terminar: npx next typegen && npm run typecheck && npm run lint && npm test
(Node: export PATH="/c/Users/epedrazasolano/AppData/Roaming/fnm/node-versions/v24.24.0/installation:$PATH").
Al final: marca el paso como ✅ en este documento, resume qué cambiaste y propón el mensaje de commit.
```
