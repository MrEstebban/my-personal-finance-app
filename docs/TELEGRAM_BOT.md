# Bot de Telegram — Mis Finanzas

> Cómo crear, conectar y usar el bot para registrar gastos e ingresos desde el chat.
> Última revisión: 2026-12-15, escrita a partir del código de `src/modules/telegram/`.
> Ver también: [despliegue](DEPLOYMENT.md), [arquitectura](ARCHITECTURE.md),
> [plan de pruebas](PLAN_DE_PRUEBAS.md#16-fase-12--telegram) y [plan de desarrollo](DEVELOPMENT_PLAN.md) (D-24, Fase 12).

## Índice

1. [Qué hace el bot (y qué no)](#1-qué-hace-el-bot-y-qué-no)
2. [Puesta en marcha](#2-puesta-en-marcha)
3. [Vincular tu chat](#3-vincular-tu-chat)
4. [Sintaxis de mensajes](#4-sintaxis-de-mensajes)
5. [Respuestas y botones](#5-respuestas-y-botones)
6. [Comandos](#6-comandos)
7. [IA opcional (Claude)](#7-ia-opcional-claude)
8. [Recordatorios de CDT](#8-recordatorios-de-cdt)
9. [Solución de problemas](#9-solución-de-problemas)
10. [Sección técnica](#10-sección-técnica)

---

## 1. Qué hace el bot (y qué no)

**Sí hace:**

- **Registra gastos e ingresos** con un mensaje corto como `g 25k almuerzo @nequi`. Usa las mismas reglas que la web
  (el mismo `createTransaction`) y el movimiento queda con origen **Telegram**.
- **Adivina la categoría** por las palabras de la descripción (las *palabras clave* de cada categoría) y usa tu
  **cuenta predeterminada** si no indicas otra.
- Cada movimiento llega con botones para **deshacerlo** o **cambiarle la categoría**.
- **Consultas**: saldos (`/saldo`), resumen del mes (`/resumen`), últimos movimientos (`/ultimos`) y los alias que
  puedes usar con `@` y `#` (`/cuentas`, `/categorias`).
- **Recordatorios de CDT** cada mañana (cron diario) si un CDT vence hoy, en 3 días o ya venció y sigue activo.
- **IA opcional**: si configuras `ANTHROPIC_API_KEY` y el mensaje no trae un monto reconocible ("ayer me gasté veinte
  lucas en el cine"), Claude lo interpreta y el bot te muestra un **borrador** que debes confirmar.

**No hace:**

- Transferencias, aportes a cajitas, CDTs, fondos ni inversiones: solo **gastos e ingresos**.
- Registrar en cuentas de tipo CDT, fondo o inversión: con `@` solo se eligen cuentas bancarias, billeteras,
  efectivo y cajitas (no archivadas).
- Editar el monto, la fecha o la cuenta de un movimiento ya registrado (solo la categoría). Para eso, deshazlo y
  envíalo de nuevo, o edítalo en la web.
- Notas de voz, fotos ni stickers: "Por ahora solo entiendo mensajes de texto 📝."
- Funcionar en grupos o canales: solo en **chats privados vinculados**.
- Guardar nada interpretado por la IA sin que toques **"✅ Guardar"**.

---

## 2. Puesta en marcha

### 2.1 Crear el bot con @BotFather

1. En Telegram, abre **@BotFather** y envía `/newbot`.
2. Escribe el **nombre** que verás en el chat (p. ej. `Mis Finanzas`).
3. Escribe el **usuario** del bot: debe terminar en `bot` (p. ej. `mis_finanzas_bot`, o `mis_finanzas_dev_bot` para
   pruebas).
4. BotFather responde con el **token** (`123456789:AA…`). Es una contraseña: quien lo tenga controla el bot. Si se
   filtra, genera otro con `/revoke` en BotFather y actualiza la variable.
5. Opcional: `/setjoingroups` → *Disable* para que nadie pueda agregarlo a grupos (igual no funcionaría en ellos),
   y `/setuserpic` o `/setdescription` para darle foto y descripción.

No hace falta configurar los comandos en BotFather: `npm run bot:dev` y `npm run telegram:set-webhook` publican la
lista (`BOT_COMMANDS`) con `setMyCommands` y aparece en el menú "/" del chat.

### 2.2 Variables de entorno

| Variable | Para qué | ¿Obligatoria? |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | Token de @BotFather. Sin él, el bot está apagado y la pestaña de Configuración explica cómo activarlo | Para usar el bot |
| `TELEGRAM_WEBHOOK_SECRET` | Secreto que Telegram envía en cada llamada al webhook. Solo letras, números, `_` y `-` (máx. 256): genéralo con `openssl rand -hex 32` | Solo en producción (webhook) |
| `APP_URL` | URL pública de la app: de ella sale la URL del webhook (`APP_URL/api/telegram/webhook`) y el enlace de los recordatorios de CDT | Ya la usa la app |
| `ANTHROPIC_API_KEY` | Activa la IA opcional (sección 7) | No |
| `ANTHROPIC_MODEL` | Modelo de Claude. Por defecto `claude-haiku-5-5` | No |

En local basta `TELEGRAM_BOT_TOKEN` en `.env` (ver `.env.example`). En producción van en las variables de Vercel.

### 2.3 En local: `npm run bot:dev` (long polling)

Con la base de datos corriendo (`npm run db:dev`), en otra terminal:

```bash
npm run bot:dev                     # arranca el bot; Ctrl+C lo detiene
npm run bot:dev -- --drop-pending   # descarta los mensajes que llegaron mientras estaba apagado
npm run bot:dev -- --force          # quita el webhook si lo hay (¡deja sin bot a producción!)
```

- Usa el **mismo código** que el webhook (`src/modules/telegram/bot.ts`) y la base de datos de `.env`. No necesita
  HTTPS, túneles ni `TELEGRAM_WEBHOOK_SECRET`.
- Al arrancar publica los comandos y muestra `✓ @tu_bot escuchando (long polling). Escríbele en Telegram; Ctrl+C
  para detenerlo.`
- Si el bot tiene un **webhook registrado** se niega a arrancar (`✗ Este bot tiene un webhook registrado (…)`),
  porque Telegram no entrega mensajes por polling mientras exista un webhook. `--force` lo borra y avisa
  `⚠ Webhook eliminado (…)`: ese bot deja de funcionar en producción hasta que vuelvas a correr
  `npm run telegram:set-webhook`.
- Sin token: `✗ Falta TELEGRAM_BOT_TOKEN en .env (el token que te da @BotFather).`

Paso a paso para la primera vez: [DEPLOYMENT.md, sección 4.3](DEPLOYMENT.md#43-bot-de-telegram-en-local-opcional).

### 2.4 En producción: `npm run telegram:set-webhook`

En Vercel el bot no corre como proceso: Telegram llama a `POST /api/telegram/webhook` con cada mensaje. El script
registra esa URL y publica los comandos. No necesita la base de datos, así que se corre desde tu computador con los
valores de producción (ver [DEPLOYMENT.md, paso 8 de Vercel](DEPLOYMENT.md#7-despliegue-en-vercel--neon-pendiente-de-validar)):

```bash
TELEGRAM_BOT_TOKEN="…" TELEGRAM_WEBHOOK_SECRET="…" APP_URL="https://<tu-proyecto>.vercel.app" npm run telegram:set-webhook
```

| Opción | Qué hace |
|---|---|
| *(ninguna)* | Registra `APP_URL/api/telegram/webhook` con el secreto, publica los comandos y muestra el estado |
| `-- --url https://…` | Usa otra URL pública en lugar de `APP_URL` (un *preview* de Vercel o un túnel como ngrok). Se le agrega `/api/telegram/webhook` |
| `-- --drop-pending` | Además descarta los mensajes pendientes (también sirve junto con `--delete`) |
| `-- --info` | Solo muestra el estado: `Webhook actual`, `Mensajes pendientes` y el `Último error` si Telegram no pudo entregar algo. No necesita el secreto |
| `-- --delete` | Quita el webhook (para usar ese bot con `npm run bot:dev`) |

Salida esperada: `Bot: @tu_bot (…)`, `✓ Webhook registrado: https://…/api/telegram/webhook`,
`✓ 11 comandos publicados (el menú "/" del chat).` y el estado. Errores que valida antes de llamar a Telegram:

- `✗ Falta TELEGRAM_WEBHOOK_SECRET. Genera uno con: openssl rand -hex 32`
- `✗ TELEGRAM_WEBHOOK_SECRET solo puede tener letras, números, _ y - (máximo 256)…` (un secreto en base64 con
  `+`, `/` o `=` no sirve).
- `✗ Telegram exige HTTPS y la URL es "http://…"…` (en local usa `npm run bot:dev`).

> El secreto de Vercel y el que usas al correr el script **deben ser el mismo**. Si cambias uno, vuelve a correr el
> script con el nuevo valor (y redespliega si cambiaste la variable en Vercel).

### 2.5 Un bot de pruebas aparte (recomendado)

Un bot solo puede recibir mensajes de **una** forma a la vez: webhook (producción) **o** long polling (local). Crea
dos bots en BotFather, por ejemplo `mis_finanzas_bot` (producción, con webhook) y `mis_finanzas_dev_bot` (local, con
`npm run bot:dev`), y pon cada token en su entorno. Así nunca tendrás que usar `--force` y tus pruebas no tocan los
datos de producción (cada bot escribe en la base de datos de su entorno).

---

## 3. Vincular tu chat

El bot solo atiende chats **privados** que estén **vinculados** a tu usuario de la app. Sin vínculo solo responden
`/start`, `/ayuda` (`/help`) y `/vincular`; todo lo demás contesta:

```text
Este chat no está vinculado 🔒. Genera un código en la app (Configuración → Telegram) y envíame /vincular CODIGO.
```

### 3.1 Desde la app

En **Configuración → Telegram** (`/configuracion?tab=telegram`; la tarjeta dice *"Registra ingresos y gastos
enviándole un mensaje a tu bot. Solo los chats vinculados pueden usarlo."*):

1. Arriba ves **Bot: @tu_bot** con el botón **"Abrir en Telegram"**. Si Telegram no respondió, dice *"Bot
   configurado (no se pudo consultar su nombre a Telegram en este momento)."* (no habrá enlace directo; usa la opción
   B). Si falta `TELEGRAM_WEBHOOK_SECRET` aparece el aviso *"Sin TELEGRAM_WEBHOOK_SECRET: funciona con npm run
   bot:dev, pero en producción el webhook lo necesita."*
2. En **"Vincular un chat"**, toca **"Generar código"**. Aparece un *"Código de un solo uso:"* de 8 caracteres (sin
   0, O, 1, I ni L para no confundirlos) con una cuenta regresiva (*"Vence en 9:59"*).
3. Vincula de una de estas dos formas:
   - **A. Enlace directo:** toca **"Abrir el bot y vincular"** (abre `https://t.me/<bot>?start=CODIGO`) y en Telegram
     toca **Iniciar**. El bot recibe `/start CODIGO` y vincula en un paso.
   - **B. A mano:** toca **"Copiar /vincular CODIGO"** y envíaselo al bot (las minúsculas también sirven).
4. El bot responde `¡Listo, <tu nombre>! ✅ Este chat quedó vinculado.` seguido de la ayuda.
5. En la app toca **"Ya lo vinculé: actualizar"**: el chat aparece en **"Chats vinculados"** como `@usuario · desde
   el dd/mm/aaaa` (o `Chat <id>` si tu cuenta de Telegram no tiene usuario).

### 3.2 Reglas del código

- **Uso único**: se borra al usarlo. **Vence a los 10 minutos** (*"El código sirve una vez y vence en 10 minutos."*);
  al vencer, la app muestra *"El código venció."* y el botón **"Generar otro código"**.
- Generar un código nuevo **invalida** los anteriores de tu usuario.
- Errores al vincular:

| Situación | Respuesta del bot |
|---|---|
| `/vincular` sin código | `Envíame el código así: /vincular ABCD2345. Lo generas en la app (Configuración → Telegram).` |
| Formato inválido (no son 8 caracteres válidos) | `Ese código no es válido. Revisa que tenga 8 caracteres.` |
| Código inexistente o ya usado | `Ese código no existe o ya se usó. Genera uno nuevo en la app.` |
| Código vencido | `Ese código ya venció ⏰. Genera uno nuevo en la app.` |

- Puedes vincular **varios chats** a tu usuario (p. ej. tu Telegram y el de tu pareja); cada chat pertenece a un
  solo usuario. `/vincular CODIGO` en un chat ya vinculado lo pasa al usuario dueño del código; `/start CODIGO` en un
  chat ya vinculado solo saluda (*"¡Hola, <nombre>! 👋 Este chat ya está vinculado."*) y no usa el código.

### 3.3 Desvincular

- **Desde la app:** en "Chats vinculados", **"Desvincular"** → confirma el diálogo (*"Ese chat dejará de poder
  registrar movimientos hasta que lo vuelvas a vincular. Los movimientos ya registrados se conservan."*). Sale el
  aviso *"Chat desvinculado"*.
- **Desde el chat:** `/desvincular` → `Listo, desvinculé este chat 👋. Puedes volver a vincularlo cuando quieras.`

En ambos casos los movimientos ya registrados se conservan.

### 3.4 Solo chats privados

Si agregas el bot a un grupo y le escriben, responde `Solo funciono en chats privados 🔒.` y no hace nada más.

---

## 4. Sintaxis de mensajes

Todos los ejemplos de esta sección se verificaron con el parser real (`parseEntry`) y el emparejamiento
(`matchCategory`/`matchAccount`) usando **hoy = 15/12/2026**, las categorías por defecto de un usuario nuevo y estas
cuentas: *Ahorros* (Bancolombia), *Nómina* (Bancolombia), **Nequi** (Nequi, **predeterminada**) y *Efectivo*.

### 4.1 Forma general

```text
[tipo] monto [descripción] [fecha] [#categoría] [@cuenta]
```

- Solo el **monto** es obligatorio. El **tipo** va de primero; lo demás puede ir en cualquier orden.
- Mayúsculas y tildes no importan (`Gasto`, `gasté`, `#Educación`).
- Lo que no es tipo, monto, fecha, `#` ni `@` queda como **descripción** (la *nota* del movimiento).

### 4.2 Tipo: gasto o ingreso

| Cómo lo escribes | Tipo |
|---|---|
| Nada (`25000 almuerzo`) | **Gasto** (por defecto) |
| `gasto`, `g`, `gaste`/`gasté`, `pague`/`pagué`, `compre`/`compré` como **primera palabra** | Gasto |
| `ingreso`, `i`, `recibi`/`recibí`, `me pagaron` como **primeras palabras** | Ingreso |
| Comandos `/gasto`, `/g`, `/ingreso`, `/i` (también `/gasto@tu_bot`) | Gasto / ingreso |
| Signo pegado al monto: `-8000` / `+50000` (si no hay palabra de tipo) | Gasto / ingreso |

La palabra de tipo **solo cuenta al inicio**: `25000 ingreso extra` es un **gasto** con nota "ingreso extra".

`venta`, `vendí` o `vendimos` **al inicio** también indican **ingreso**, pero la palabra se queda en la nota para que
la categoría sea **Ventas**: `venta 50000` → Ingreso de $ 50.000 en Ventas.

### 4.3 Monto

| Escribes | Monto |
|---|---|
| `25000`, `25.000`, `25,000`, `$ 25.000`, `$25.000` | 25.000 |
| `25k`, `25K`, `25 k`, `25 mil` | 25.000 |
| `20 lucas` (también `luca`) | 20.000 |
| `2.5k` | 2.500 |
| `1,5M`, `1.5M`, `1.5 millones` (también `millón`, `mill`) | 1.500.000 |
| `1 millón` | 1.000.000 |
| `2 palos` (también `palo`) | 2.000.000 |
| `6.667.000` | 6.667.000 |
| `1.234,56` | 1.234,56 |
| `12.50` | 12,5 |
| `0` | No es monto (→ "No entendí el monto 🤔…") |

Reglas que conviene saber:

- Un **solo** punto o coma seguido de **exactamente 3 dígitos** es separador de miles (`25.000`, `25,000`); con otro
  número de dígitos es decimal (`1,5`, `12.50`). Con varios separadores iguales son miles (`6.667.000`); si hay punto
  y coma, el último es el decimal (`1.234,56`).
- Con sufijo (`k`, `mil`, `M`, `millones`, `palos`, `lucas`) el separador siempre es decimal: `2.5k` = 2.500.
- El sufijo puede ir pegado (`25k`) o separado (`25 mil`). El signo `$` puede ir pegado o suelto.
- El monto está en la **moneda de la cuenta** (en una cuenta en USD, `12.50` son US$ 12,50).
- Si hay **varios números**, el monto es el que tiene marca de dinero (`# Bot de Telegram — Mis Finanzas

> Cómo crear, conectar y usar el bot para registrar gastos e ingresos desde el chat.
> Última revisión: 2026-12-15, escrita a partir del código de `src/modules/telegram/`.
> Ver también: [despliegue](DEPLOYMENT.md), [arquitectura](ARCHITECTURE.md),
> [plan de pruebas](PLAN_DE_PRUEBAS.md#16-fase-12--telegram) y [plan de desarrollo](DEVELOPMENT_PLAN.md) (D-24, Fase 12).

## Índice

1. [Qué hace el bot (y qué no)](#1-qué-hace-el-bot-y-qué-no)
2. [Puesta en marcha](#2-puesta-en-marcha)
3. [Vincular tu chat](#3-vincular-tu-chat)
4. [Sintaxis de mensajes](#4-sintaxis-de-mensajes)
5. [Respuestas y botones](#5-respuestas-y-botones)
6. [Comandos](#6-comandos)
7. [IA opcional (Claude)](#7-ia-opcional-claude)
8. [Recordatorios de CDT](#8-recordatorios-de-cdt)
9. [Solución de problemas](#9-solución-de-problemas)
10. [Sección técnica](#10-sección-técnica)

---

## 1. Qué hace el bot (y qué no)

**Sí hace:**

- **Registra gastos e ingresos** con un mensaje corto como `g 25k almuerzo @nequi`. Usa las mismas reglas que la web
  (el mismo `createTransaction`) y el movimiento queda con origen **Telegram**.
- **Adivina la categoría** por las palabras de la descripción (las *palabras clave* de cada categoría) y usa tu
  **cuenta predeterminada** si no indicas otra.
- Cada movimiento llega con botones para **deshacerlo** o **cambiarle la categoría**.
- **Consultas**: saldos (`/saldo`), resumen del mes (`/resumen`), últimos movimientos (`/ultimos`) y los alias que
  puedes usar con `@` y `#` (`/cuentas`, `/categorias`).
- **Recordatorios de CDT** cada mañana (cron diario) si un CDT vence hoy, en 3 días o ya venció y sigue activo.
- **IA opcional**: si configuras `ANTHROPIC_API_KEY` y el mensaje no trae un monto reconocible ("ayer me gasté veinte
  lucas en el cine"), Claude lo interpreta y el bot te muestra un **borrador** que debes confirmar.

**No hace:**

- Transferencias, aportes a cajitas, CDTs, fondos ni inversiones: solo **gastos e ingresos**.
- Registrar en cuentas de tipo CDT, fondo o inversión: con `@` solo se eligen cuentas bancarias, billeteras,
  efectivo y cajitas (no archivadas).
- Editar el monto, la fecha o la cuenta de un movimiento ya registrado (solo la categoría). Para eso, deshazlo y
  envíalo de nuevo, o edítalo en la web.
- Notas de voz, fotos ni stickers: "Por ahora solo entiendo mensajes de texto 📝."
- Funcionar en grupos o canales: solo en **chats privados vinculados**.
- Guardar nada interpretado por la IA sin que toques **"✅ Guardar"**.

---

## 2. Puesta en marcha

### 2.1 Crear el bot con @BotFather

1. En Telegram, abre **@BotFather** y envía `/newbot`.
2. Escribe el **nombre** que verás en el chat (p. ej. `Mis Finanzas`).
3. Escribe el **usuario** del bot: debe terminar en `bot` (p. ej. `mis_finanzas_bot`, o `mis_finanzas_dev_bot` para
   pruebas).
4. BotFather responde con el **token** (`123456789:AA…`). Es una contraseña: quien lo tenga controla el bot. Si se
   filtra, genera otro con `/revoke` en BotFather y actualiza la variable.
5. Opcional: `/setjoingroups` → *Disable* para que nadie pueda agregarlo a grupos (igual no funcionaría en ellos),
   y `/setuserpic` o `/setdescription` para darle foto y descripción.

No hace falta configurar los comandos en BotFather: `npm run bot:dev` y `npm run telegram:set-webhook` publican la
lista (`BOT_COMMANDS`) con `setMyCommands` y aparece en el menú "/" del chat.

### 2.2 Variables de entorno

| Variable | Para qué | ¿Obligatoria? |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | Token de @BotFather. Sin él, el bot está apagado y la pestaña de Configuración explica cómo activarlo | Para usar el bot |
| `TELEGRAM_WEBHOOK_SECRET` | Secreto que Telegram envía en cada llamada al webhook. Solo letras, números, `_` y `-` (máx. 256): genéralo con `openssl rand -hex 32` | Solo en producción (webhook) |
| `APP_URL` | URL pública de la app: de ella sale la URL del webhook (`APP_URL/api/telegram/webhook`) y el enlace de los recordatorios de CDT | Ya la usa la app |
| `ANTHROPIC_API_KEY` | Activa la IA opcional (sección 7) | No |
| `ANTHROPIC_MODEL` | Modelo de Claude. Por defecto `claude-haiku-5-5` | No |

En local basta `TELEGRAM_BOT_TOKEN` en `.env` (ver `.env.example`). En producción van en las variables de Vercel.

### 2.3 En local: `npm run bot:dev` (long polling)

Con la base de datos corriendo (`npm run db:dev`), en otra terminal:

```bash
npm run bot:dev                     # arranca el bot; Ctrl+C lo detiene
npm run bot:dev -- --drop-pending   # descarta los mensajes que llegaron mientras estaba apagado
npm run bot:dev -- --force          # quita el webhook si lo hay (¡deja sin bot a producción!)
```

- Usa el **mismo código** que el webhook (`src/modules/telegram/bot.ts`) y la base de datos de `.env`. No necesita
  HTTPS, túneles ni `TELEGRAM_WEBHOOK_SECRET`.
- Al arrancar publica los comandos y muestra `✓ @tu_bot escuchando (long polling). Escríbele en Telegram; Ctrl+C
  para detenerlo.`
- Si el bot tiene un **webhook registrado** se niega a arrancar (`✗ Este bot tiene un webhook registrado (…)`),
  porque Telegram no entrega mensajes por polling mientras exista un webhook. `--force` lo borra y avisa
  `⚠ Webhook eliminado (…)`: ese bot deja de funcionar en producción hasta que vuelvas a correr
  `npm run telegram:set-webhook`.
- Sin token: `✗ Falta TELEGRAM_BOT_TOKEN en .env (el token que te da @BotFather).`

Paso a paso para la primera vez: [DEPLOYMENT.md, sección 4.3](DEPLOYMENT.md#43-bot-de-telegram-en-local-opcional).

### 2.4 En producción: `npm run telegram:set-webhook`

En Vercel el bot no corre como proceso: Telegram llama a `POST /api/telegram/webhook` con cada mensaje. El script
registra esa URL y publica los comandos. No necesita la base de datos, así que se corre desde tu computador con los
valores de producción (ver [DEPLOYMENT.md, paso 8 de Vercel](DEPLOYMENT.md#7-despliegue-en-vercel--neon-pendiente-de-validar)):

```bash
TELEGRAM_BOT_TOKEN="…" TELEGRAM_WEBHOOK_SECRET="…" APP_URL="https://<tu-proyecto>.vercel.app" npm run telegram:set-webhook
```

| Opción | Qué hace |
|---|---|
| *(ninguna)* | Registra `APP_URL/api/telegram/webhook` con el secreto, publica los comandos y muestra el estado |
| `-- --url https://…` | Usa otra URL pública en lugar de `APP_URL` (un *preview* de Vercel o un túnel como ngrok). Se le agrega `/api/telegram/webhook` |
| `-- --drop-pending` | Además descarta los mensajes pendientes (también sirve junto con `--delete`) |
| `-- --info` | Solo muestra el estado: `Webhook actual`, `Mensajes pendientes` y el `Último error` si Telegram no pudo entregar algo. No necesita el secreto |
| `-- --delete` | Quita el webhook (para usar ese bot con `npm run bot:dev`) |

Salida esperada: `Bot: @tu_bot (…)`, `✓ Webhook registrado: https://…/api/telegram/webhook`,
`✓ 11 comandos publicados (el menú "/" del chat).` y el estado. Errores que valida antes de llamar a Telegram:

- `✗ Falta TELEGRAM_WEBHOOK_SECRET. Genera uno con: openssl rand -hex 32`
- `✗ TELEGRAM_WEBHOOK_SECRET solo puede tener letras, números, _ y - (máximo 256)…` (un secreto en base64 con
  `+`, `/` o `=` no sirve).
- `✗ Telegram exige HTTPS y la URL es "http://…"…` (en local usa `npm run bot:dev`).

> El secreto de Vercel y el que usas al correr el script **deben ser el mismo**. Si cambias uno, vuelve a correr el
> script con el nuevo valor (y redespliega si cambiaste la variable en Vercel).

### 2.5 Un bot de pruebas aparte (recomendado)

Un bot solo puede recibir mensajes de **una** forma a la vez: webhook (producción) **o** long polling (local). Crea
dos bots en BotFather, por ejemplo `mis_finanzas_bot` (producción, con webhook) y `mis_finanzas_dev_bot` (local, con
`npm run bot:dev`), y pon cada token en su entorno. Así nunca tendrás que usar `--force` y tus pruebas no tocan los
datos de producción (cada bot escribe en la base de datos de su entorno).

---

## 3. Vincular tu chat

El bot solo atiende chats **privados** que estén **vinculados** a tu usuario de la app. Sin vínculo solo responden
`/start`, `/ayuda` (`/help`) y `/vincular`; todo lo demás contesta:

```text
Este chat no está vinculado 🔒. Genera un código en la app (Configuración → Telegram) y envíame /vincular CODIGO.
```

### 3.1 Desde la app

En **Configuración → Telegram** (`/configuracion?tab=telegram`; la tarjeta dice *"Registra ingresos y gastos
enviándole un mensaje a tu bot. Solo los chats vinculados pueden usarlo."*):

1. Arriba ves **Bot: @tu_bot** con el botón **"Abrir en Telegram"**. Si Telegram no respondió, dice *"Bot
   configurado (no se pudo consultar su nombre a Telegram en este momento)."* (no habrá enlace directo; usa la opción
   B). Si falta `TELEGRAM_WEBHOOK_SECRET` aparece el aviso *"Sin TELEGRAM_WEBHOOK_SECRET: funciona con npm run
   bot:dev, pero en producción el webhook lo necesita."*
2. En **"Vincular un chat"**, toca **"Generar código"**. Aparece un *"Código de un solo uso:"* de 8 caracteres (sin
   0, O, 1, I ni L para no confundirlos) con una cuenta regresiva (*"Vence en 9:59"*).
3. Vincula de una de estas dos formas:
   - **A. Enlace directo:** toca **"Abrir el bot y vincular"** (abre `https://t.me/<bot>?start=CODIGO`) y en Telegram
     toca **Iniciar**. El bot recibe `/start CODIGO` y vincula en un paso.
   - **B. A mano:** toca **"Copiar /vincular CODIGO"** y envíaselo al bot (las minúsculas también sirven).
4. El bot responde `¡Listo, <tu nombre>! ✅ Este chat quedó vinculado.` seguido de la ayuda.
5. En la app toca **"Ya lo vinculé: actualizar"**: el chat aparece en **"Chats vinculados"** como `@usuario · desde
   el dd/mm/aaaa` (o `Chat <id>` si tu cuenta de Telegram no tiene usuario).

### 3.2 Reglas del código

- **Uso único**: se borra al usarlo. **Vence a los 10 minutos** (*"El código sirve una vez y vence en 10 minutos."*);
  al vencer, la app muestra *"El código venció."* y el botón **"Generar otro código"**.
- Generar un código nuevo **invalida** los anteriores de tu usuario.
- Errores al vincular:

| Situación | Respuesta del bot |
|---|---|
| `/vincular` sin código | `Envíame el código así: /vincular ABCD2345. Lo generas en la app (Configuración → Telegram).` |
| Formato inválido (no son 8 caracteres válidos) | `Ese código no es válido. Revisa que tenga 8 caracteres.` |
| Código inexistente o ya usado | `Ese código no existe o ya se usó. Genera uno nuevo en la app.` |
| Código vencido | `Ese código ya venció ⏰. Genera uno nuevo en la app.` |

- Puedes vincular **varios chats** a tu usuario (p. ej. tu Telegram y el de tu pareja); cada chat pertenece a un
  solo usuario. `/vincular CODIGO` en un chat ya vinculado lo pasa al usuario dueño del código; `/start CODIGO` en un
  chat ya vinculado solo saluda (*"¡Hola, <nombre>! 👋 Este chat ya está vinculado."*) y no usa el código.

### 3.3 Desvincular

- **Desde la app:** en "Chats vinculados", **"Desvincular"** → confirma el diálogo (*"Ese chat dejará de poder
  registrar movimientos hasta que lo vuelvas a vincular. Los movimientos ya registrados se conservan."*). Sale el
  aviso *"Chat desvinculado"*.
- **Desde el chat:** `/desvincular` → `Listo, desvinculé este chat 👋. Puedes volver a vincularlo cuando quieras.`

En ambos casos los movimientos ya registrados se conservan.

### 3.4 Solo chats privados

Si agregas el bot a un grupo y le escriben, responde `Solo funciono en chats privados 🔒.` y no hace nada más.

---

## 4. Sintaxis de mensajes

Todos los ejemplos de esta sección se verificaron con el parser real (`parseEntry`) y el emparejamiento
(`matchCategory`/`matchAccount`) usando **hoy = 15/12/2026**, las categorías por defecto de un usuario nuevo y estas
cuentas: *Ahorros* (Bancolombia), *Nómina* (Bancolombia), **Nequi** (Nequi, **predeterminada**) y *Efectivo*.

### 4.1 Forma general

```text
[tipo] monto [descripción] [fecha] [#categoría] [@cuenta]
```

- Solo el **monto** es obligatorio. El **tipo** va de primero; lo demás puede ir en cualquier orden.
- Mayúsculas y tildes no importan (`Gasto`, `gasté`, `#Educación`).
- Lo que no es tipo, monto, fecha, `#` ni `@` queda como **descripción** (la *nota* del movimiento).

### 4.2 Tipo: gasto o ingreso

| Cómo lo escribes | Tipo |
|---|---|
| Nada (`25000 almuerzo`) | **Gasto** (por defecto) |
| `gasto`, `g`, `gaste`/`gasté`, `pague`/`pagué`, `compre`/`compré` como **primera palabra** | Gasto |
| `ingreso`, `i`, `recibi`/`recibí`, `me pagaron` como **primeras palabras** | Ingreso |
| Comandos `/gasto`, `/g`, `/ingreso`, `/i` (también `/gasto@tu_bot`) | Gasto / ingreso |
| Signo pegado al monto: `-8000` / `+50000` (si no hay palabra de tipo) | Gasto / ingreso |

La palabra de tipo **solo cuenta al inicio**: `25000 ingreso extra` es un **gasto** con nota "ingreso extra".

### 4.3 Monto

| Escribes | Monto |
|---|---|
| `25000`, `25.000`, `25,000`, `$ 25.000`, `$25.000` | 25.000 |
| `25k`, `25K`, `25 k`, `25 mil` | 25.000 |
| `20 lucas` (también `luca`) | 20.000 |
| `2.5k` | 2.500 |
| `1,5M`, `1.5M`, `1.5 millones` (también `millón`, `mill`) | 1.500.000 |
| `1 millón` | 1.000.000 |
| `2 palos` (también `palo`) | 2.000.000 |
| `6.667.000` | 6.667.000 |
| `1.234,56` | 1.234,56 |
| `12.50` | 12,5 |
| `0` | No es monto (→ "No entendí el monto 🤔…") |

Reglas que conviene saber:

- Un **solo** punto o coma seguido de **exactamente 3 dígitos** es separador de miles (`25.000`, `25,000`); con otro
  número de dígitos es decimal (`1,5`, `12.50`). Con varios separadores iguales son miles (`6.667.000`); si hay punto
  y coma, el último es el decimal (`1.234,56`).
- Con sufijo (`k`, `mil`, `M`, `millones`, `palos`, `lucas`) el separador siempre es decimal: `2.5k` = 2.500.
- El sufijo puede ir pegado (`25k`) o separado (`25 mil`). El signo `$` puede ir pegado o suelto.
- El monto está en la **moneda de la cuenta** (en una cuenta en USD, `12.50` son US$ 12,50).
, signo `+`/`-`, sufijo `k`/`mil`/`M`/…
  o separador de miles como `20.000`); si ninguno o varios la tienen, el **mayor**. Los demás números quedan en la
  nota: `taxi 2 personas 20000` → $ 20.000, nota "taxi 2 personas"; `2 almuerzos 15.000` → $ 15.000.

### 4.4 Fecha

| Escribes | Fecha (hoy = 15/12/2026) |
|---|---|
| *(nada)* o `hoy` | 15/12/2026 |
| `ayer` (también `Ayer,`) | 14/12/2026 |
| `antier`, `anteayer`, `antes de ayer` | 13/12/2026 |
| `15/11` | 15/11/2026 |
| `24/12` (sin año y en el futuro) | 24/12/**2025** (se asume el año pasado) |
| `15/11/2026` | 15/11/2026 |
| `5/1/26` (año de 2 dígitos) | 05/01/2026 |
| `2026-11-15` | 15/11/2026 |
| `31/02`, `2026-13-01` | Error: `Esa fecha no existe 📅. Usa hoy, ayer, antier, 15/11 o 2026-11-15.` |

- "Hoy" es la fecha en Bogotá.
- Solo se usa la **primera** fecha; las demás quedan en la descripción (`algo ayer 15/11` → ayer, nota "algo 15/11").
- Con año explícito se aceptan fechas futuras (`15/01/2027`).

### 4.5 Categoría con `#`

- `#palabra` elige la categoría. Para nombres de varias palabras usa `_` o `-`: `#cuidado_personal`,
  `#cuidado-personal`. `/categorias` muestra el alias de cada una.
- La búsqueda es **difusa** y solo entre las categorías del tipo (gasto o ingreso), no archivadas: nombre exacto sin
  tildes (`#educacion` → Educación), inicio del nombre (`#transp` → Transporte, `#restaurante` → Restaurantes) o una
  **palabra clave** de la categoría (`#comida` → Restaurantes, `#gimnasio` → Cuidado personal). Tolera plurales y un
  error de tipeo en palabras largas, siempre que la **primera letra** coincida.
- Si pones dos `#`, se usa el primero.
- **Si no existe**, el movimiento se registra igual: el bot adivina por la descripción (o usa "Otros gastos" /
  "Otros ingresos") y lo avisa con `⚠️ No encontré la categoría “#zzz”; usé Otros gastos.` Una categoría del tipo
  contrario cuenta como inexistente (`i 50000 #restaurantes` → Otros ingresos, con aviso).

**Sin `#`, la categoría se adivina** comparando las palabras de la descripción con las **palabras clave** y el nombre
de cada categoría (las editas en *Configuración → Categorías → Palabras clave*). Tolera plurales (`almuerzos`), tildes
(`cafe`, `peluqueria`) y errores de tipeo que no cambian la primera letra (`almuerso` sí; `venta` ya no se confunde
con `renta`); las palabras clave de varias palabras (`me pagaron`) deben
aparecer completas. Si nada coincide: **Otros gastos** / **Otros ingresos** (o "Sin categoría" si las borraste).

### 4.6 Cuenta con `@`

- `@palabra` elige la cuenta por su **nombre** (`@efectivo`, `@nomina`, `@neq` → Nequi) o por su **entidad**
  (`@bancolombia`). `_` o `-` valen como espacio (`@ahorros_bancolombia` → Ahorros). `/cuentas` muestra los alias.
- El nombre exacto gana a la entidad (`@nequi` → la cuenta Nequi). Si la entidad tiene varias cuentas, se usa la
  **predeterminada** si es una de ellas; si no, la primera de la lista (`@bancolombia` → Ahorros).
- Solo se pueden elegir cuentas bancarias, billeteras, efectivo y cajitas no archivadas.
- **Sin `@`** se usa la **cuenta predeterminada** (*Configuración → Preferencias → Cuenta predeterminada*); si no
  tienes una, la primera de la lista.
- **Si no existe**, se usa la predeterminada y se avisa: `⚠️ No encontré la cuenta “@daviplata”; usé Nequi.`

### 4.7 Descripción

Las palabras restantes, conservando mayúsculas. Se quitan los conectores del inicio (`en`, `de`, `del`, `por`,
`para`, `a`, `al`, `el`, `la`, `los`, `las`, `un`, `una`): `gasté 30000 en almuerzo con Juan` → "almuerzo con Juan".
Máximo 300 caracteres. Un `#` o `@` solos se quedan en la descripción.

### 4.8 Tabla de ejemplos

Hoy = 15/12/2026, cuenta predeterminada Nequi.

| Mensaje | Tipo | Monto | Categoría | Cuenta | Fecha | Nota |
|---|---|---|---|---|---|---|
| `25000 almuerzo` | Gasto | $ 25.000 | Restaurantes | Nequi | 15/12 | almuerzo |
| `g 25k almuerzo` | Gasto | $ 25.000 | Restaurantes | Nequi | 15/12 | almuerzo |
| `almuerzo 18000` | Gasto | $ 18.000 | Restaurantes | Nequi | 15/12 | almuerzo |
| `gasté 30000 en almuerzo con Juan` | Gasto | $ 30.000 | Restaurantes | Nequi | 15/12 | almuerzo con Juan |
| `pagué 120000 internet` | Gasto | $ 120.000 | Servicios | Nequi | 15/12 | internet |
| `compré 80 mil ropa` | Gasto | $ 80.000 | Compras | Nequi | 15/12 | ropa |
| `-8000 tinto` | Gasto | $ 8.000 | Otros gastos | Nequi | 15/12 | tinto |
| `/gasto 12000 pan` | Gasto | $ 12.000 | Otros gastos | Nequi | 15/12 | pan |
| `g 25k almuerzo #comida @nequi` | Gasto | $ 25.000 | Restaurantes | Nequi | 15/12 | almuerzo |
| `gasto 18.500 uber #transporte @nequi` | Gasto | $ 18.500 | Transporte | Nequi | 15/12 | uber |
| `g 50000 #cuidado_personal` | Gasto | $ 50.000 | Cuidado personal | Nequi | 15/12 | — |
| `g 20000 taxi @efectivo` | Gasto | $ 20.000 | Transporte | Efectivo | 15/12 | taxi |
| `g 20000 taxi @bancolombia` | Gasto | $ 20.000 | Transporte | Ahorros | 15/12 | taxi |
| `35000 taxi al aeropuerto` | Gasto | $ 35.000 | Transporte | Nequi | 15/12 | taxi al aeropuerto |
| `250000 mercado d1` | Gasto | $ 250.000 | Mercado | Nequi | 15/12 | mercado d1 |
| `1.800.000 arriendo` | Gasto | $ 1.800.000 | Vivienda | Nequi | 15/12 | arriendo |
| `gasto 1000 regalo 24/12` | Gasto | $ 1.000 | Regalos | Nequi | 24/12/2025 | regalo |
| `gasto 20000 taxi 2 personas ayer` | Gasto | $ 20.000 | Transporte | Nequi | 14/12 | taxi 2 personas |
| `g 50000 uber #zzz` | Gasto | $ 50.000 | Transporte ⚠️ | Nequi | 15/12 | uber |
| `g 20000 taxi @daviplata` | Gasto | $ 20.000 | Transporte | Nequi ⚠️ | 15/12 | taxi |
| `i 1,5M freelance ayer` | Ingreso | $ 1.500.000 | Honorarios | Nequi | 14/12 | freelance |
| `ingreso 6.667.000 salario @bancolombia` | Ingreso | $ 6.667.000 | Salario | Ahorros | 15/12 | salario |
| `i 3.000.000 quincena diciembre` | Ingreso | $ 3.000.000 | Salario | Nequi | 15/12 | quincena diciembre |
| `recibí 200000 venta bicicleta` | Ingreso | $ 200.000 | Ventas | Nequi | 15/12 | venta bicicleta |
| `+50000 venta` | Ingreso | $ 50.000 | Ventas | Nequi | 15/12 | venta |
| `/i 300000 reembolso` | Ingreso | $ 300.000 | Reembolsos | Nequi | 15/12 | reembolso |
| `i 100000 me pagaron lo del viaje` | Ingreso | $ 100.000 | Reembolsos | Nequi | 15/12 | me pagaron lo del viaje |
| `me pagaron 200000 asesoría` | Ingreso | $ 200.000 | Otros ingresos | Nequi | 15/12 | asesoría |

⚠️ = el registro llega con aviso (sección 5.4). En `me pagaron 200000 asesoría`, "me pagaron" se usa como tipo y no
queda en la nota, por eso no cae en Reembolsos.

**Mensajes que no se registran:**

| Mensaje | Respuesta |
|---|---|
| `hola, ¿cómo vas?`, `gasto almuerzo`, `/gasto`, `gasto 0 nada` | Sin monto → "No entendí el monto 🤔…" (o la IA, si está activa: sección 7) |
| `ayer me gasté veinte lucas en el cine` | Sin monto en cifras → igual que arriba; con IA, un borrador para confirmar |
| `gasto 1000 algo 31/02` | "Esa fecha no existe 📅…" (nunca pasa a la IA) |

### 4.9 Trampas comunes

| Escribes | Pasa | Mejor |
|---|---|---|
| `25000 ingreso extra` | **Gasto**: la palabra de tipo solo cuenta al inicio | `ingreso 25000 extra` o `+25000 extra` |
| `pan 3 x 2000` | $ 2.000 (el número mayor), aunque fueran 3 de 2.000 | Escribe el total: `pan 6000` |
| `gasto 1.5` | 1,5 pesos (sin sufijo, `.5` es decimal) | `1.5M`, `1,5 mil`, `1500` |
| `g 30000 #mercado #salud` | Solo cuenta el primer `#` (Mercado) | Una sola categoría por mensaje |

Si algo quedó mal: **"↩️ Deshacer"** y envíalo de nuevo, o **"🏷️ Cambiar categoría"**.

---

## 5. Respuestas y botones

### 5.1 Confirmación

Cada movimiento registrado responde así (`g 25k almuerzo`):

```text
✅ Gasto registrado
💸 Gasto: $ 25.000
🏷️ Restaurantes
🏦 Nequi
📅 hoy (15/12/2026)
📝 almuerzo

[↩️ Deshacer] [🏷️ Cambiar categoría]
```

- Ingresos: `✅ Ingreso registrado` y `💰 Ingreso: …`.
- Fecha: `hoy (dd/mm/aaaa)`, `ayer (dd/mm/aaaa)` o solo `dd/mm/aaaa`.
- Sin categoría: `🏷️ Sin categoría`. Sin nota, no aparece la línea 📝.

### 5.2 "↩️ Deshacer"

Borra ese movimiento (solo si fue creado por el chat y sigue existiendo, aunque lo hayas editado en la web). El
mensaje cambia a `↩️ Movimiento eliminado` con el detalle tachado y Telegram muestra *"Movimiento eliminado ↩️"*. Si
ya no existe: *"Ese movimiento ya no existe."* y se quitan los botones. No tiene límite de tiempo.

`/deshacer` hace lo mismo con el **último** movimiento creado por chat (de cualquiera de tus chats vinculados); puedes
repetirlo para ir hacia atrás. Si no hay: `No tienes movimientos registrados por chat para deshacer 🤷.`

### 5.3 "🏷️ Cambiar categoría"

Reemplaza los botones por tus categorías del mismo tipo (dos por fila, la actual marcada con `•`) y **"⬅️ Volver"**.
Al elegir una, el mensaje se actualiza con la nueva categoría, Telegram muestra *"Categoría: <nombre>"* y vuelven los
botones de deshacer y cambiar. Si la categoría ya no existe: alerta *"Esa categoría ya no existe"*.

### 5.4 Avisos

El movimiento se registra igual, con una línea `⚠️` al final:

```text
⚠️ No encontré la categoría “#zzz”; usé Otros gastos.
⚠️ No encontré la cuenta “@daviplata”; usé Nequi.
```

### 5.5 Mensajes de error

Textos exactos (en el chat, lo que está entre `<code>` se ve en monoespaciado):

| Cuándo | Respuesta |
|---|---|
| Sin monto reconocible (y sin IA, o la IA falló) | `No entendí el monto 🤔. Prueba con algo como 25000 almuerzo o ingreso 1,5M freelance.` + `Escribe /ayuda para ver más ejemplos.` |
| La IA dice que no es un movimiento | `Solo sé registrar gastos e ingresos 🙂. Escribe /ayuda para ver ejemplos.` |
| Fecha imposible | `Esa fecha no existe 📅. Usa hoy, ayer, antier, 15/11 o 2026-11-15.` |
| No tienes cuentas donde registrar | `Aún no tienes cuentas 🏦. Crea al menos una en la app y vuelve a intentarlo.` |
| Chat sin vincular | `Este chat no está vinculado 🔒. Genera un código en la app (Configuración → Telegram) y envíame /vincular CODIGO.` |
| Botón tocado en un chat sin vincular | Alerta `Este chat no está vinculado 🔒` |
| Comando desconocido | `No conozco ese comando 🤔. Escribe /ayuda para ver lo que sé hacer.` |
| Foto, audio, sticker… | `Por ahora solo entiendo mensajes de texto 📝.` |
| Grupo o canal | `Solo funciono en chats privados 🔒.` |
| Botón viejo o desconocido | `Este botón ya no está disponible.` |
| Error inesperado | `Uy, algo salió mal 😕. Intenta de nuevo en un momento.` (el detalle queda en el log del servidor) |

---

## 6. Comandos

Los once de `BOT_COMMANDS` aparecen en el menú "/" del chat con esta descripción. Los alias (`/g`, `/i`, `/help`,
`/start`) funcionan pero no salen en el menú.

| Comando | Descripción en el menú | Qué responde |
|---|---|---|
| `/gasto …` (alias `/g`) | Registrar un gasto: /gasto 25000 almuerzo | Igual que escribir el gasto (sección 4) |
| `/ingreso …` (alias `/i`) | Registrar un ingreso: /ingreso 6.667.000 salario | Igual que escribir el ingreso |
| `/deshacer` | Borrar el último movimiento registrado por chat | `↩️ Movimiento eliminado` con el detalle tachado |
| `/saldo` | Saldos de tus cuentas | `🏦 Tus saldos`: cuentas no archivadas agrupadas por entidad (subtotal si hay varias en COP), `Total COP` y `Total USD` si tienes cuentas en dólares |
| `/resumen` | Ingresos y gastos del mes | `📊 Resumen de <mes>`: ingresos, gastos, neto (🟢/🔴) y top 3 de gastos con porcentaje. Solo cuentas en COP |
| `/ultimos` | Últimos 5 movimientos | `🧾 Últimos movimientos`: los 5 más recientes de cualquier origen (`dd/mm · ±$ … · categoría · cuenta · nota`) |
| `/cuentas` | Cuentas que puedes usar con @ | Alias `@…` de cada cuenta (⭐ = predeterminada) y alias de las entidades |
| `/categorias` | Categorías que puedes usar con # | Alias `#…` de gastos e ingresos |
| `/vincular CODIGO` | Vincular este chat: /vincular CODIGO | `¡Listo, <nombre>! ✅ Este chat quedó vinculado.` + ayuda (sección 3) |
| `/desvincular` | Desvincular este chat | `Listo, desvinculé este chat 👋. Puedes volver a vincularlo cuando quieras.` |
| `/ayuda` (alias `/help`) | Cómo usar el bot | La ayuda (abajo). Sin vincular: el saludo de `/start` |
| `/start` (y `/start CODIGO`) | — | Sin vincular: saludo con los 3 pasos para vincular; con código, vincula. Ya vinculado: `¡Hola, <nombre>! 👋 Este chat ya está vinculado.` + ayuda |

Ejemplo de `/cuentas`:

```text
🏦 Cuentas para usar con @
⭐ = predeterminada (se usa si no indicas cuenta)

• @ahorros — Ahorros (Bancolombia)
• @nomina — Nómina (Bancolombia)
• @nequi — Nequi (Nequi) ⭐
• @efectivo — Efectivo

También puedes usar la entidad: @bancolombia, @nequi.
```

Texto de `/ayuda` (`HELP_TEXT`):

```text
¿Cómo registro movimientos?
Escríbeme el monto y una descripción:
• 25000 almuerzo → gasto (por defecto)
• g 25k taxi @nequi → gasto desde Nequi
• gasto 120 mil mercado #mercado ayer
• ingreso 6.667.000 salario @bancolombia
• i 1,5M freelance 15/11
• +50000 venta → ingreso

Pistas
• #categoria elige la categoría (si no, la adivino por la descripción)
• @cuenta elige la cuenta (si no, uso tu cuenta predeterminada)
• Fechas: hoy, ayer, antier, 15/11, 15/11/2026 o 2026-11-15
• Montos: 25000, 25.000, 25k, 25 mil, 1,5M, 2 palos

Comandos
/saldo · /resumen · /ultimos · /cuentas · /categorias · /deshacer
```

---

## 7. IA opcional (Claude)

### 7.1 Cuándo se usa

Solo si se cumplen **las dos** condiciones:

1. Hay `ANTHROPIC_API_KEY` configurada.
2. El parser **no encontró monto** (por ejemplo `ayer me gasté veinte lucas en el cine`, o `hola`).

Si el parser entiende el mensaje, la IA no interviene (es gratis y predecible). Tampoco interviene con fechas
imposibles. Mientras Claude responde, el chat muestra "escribiendo…".

### 7.2 Qué se le envía a Claude

- Las instrucciones fijas del sistema (extraer un solo movimiento en español de Colombia: tipo, monto, fecha,
  categoría, cuenta y nota; "mil"/"lucas"/"k" = 1.000, "millón"/"palos" = 1.000.000).
- La **fecha de hoy** en Bogotá.
- Los **nombres** de tus categorías de gasto e ingreso y de tus cuentas (solo bancos, billeteras, efectivo y
  cajitas no archivadas).
- **Tu mensaje**, recortado a 500 caracteres y sin `<` ni `>`.

**No** se envían saldos, montos de otros movimientos, tu nombre ni tu usuario. La respuesta llega con **salida
estructurada** (JSON validado contra un esquema). Si Claude propone una categoría o cuenta que no existe, se descarta:
la cuenta pasa a ser la predeterminada y la categoría se adivina por la nota (o "Otros …").

### 7.3 El borrador

Lo que entiende la IA **nunca se guarda directo**. El bot responde:

```text
🤖 Esto fue lo que entendí:
💸 Gasto: $ 20.000
🏷️ Entretenimiento
🏦 Nequi
📅 ayer (14/12/2026)
📝 cine

¿Lo guardo?

[✅ Guardar] [❌ Cancelar]
```

- **"✅ Guardar"**: crea el movimiento (origen Telegram), Telegram muestra *"Guardado ✅"* y el mensaje pasa a la
  confirmación normal con "↩️ Deshacer" y "🏷️ Cambiar categoría". Un doble toque no lo duplica.
- **"❌ Cancelar"**: *"Cancelado"* y el mensaje cambia a `❌ Listo, no guardé nada.`
- El borrador **vence a los 30 minutos**. Después: *"Este borrador ya venció ⏰"* y el mensaje cambia a
  `⏰ Este borrador venció o ya se procesó. Envíame el movimiento de nuevo.` El cron diario borra los vencidos.

### 7.4 Modelo y costo

- Modelo por defecto: **`claude-haiku-5-5`** (rápido y barato), con `effort: "low"`.
- Para cambiarlo, define `ANTHROPIC_MODEL` en `.env` (local; reinicia `npm run bot:dev`) o en Vercel (redespliega).
  Debe aceptar salida estructurada y `effort` (Haiku 5.5, Sonnet 5.5, Opus 5.5 o posteriores, según `.env.example`).
- Costo: cada mensaje que llega a la IA es una llamada corta (instrucciones + tus nombres de categorías y cuentas +
  el mensaje). Con Haiku el costo por mensaje es muy bajo, y solo pagas por los mensajes que el parser no entiende.
  Precios vigentes: <https://platform.claude.com/docs/en/about-claude/pricing>. La clave se crea en
  <https://console.anthropic.com>.

### 7.5 Si falla

Ante cualquier problema (clave inválida, límite de uso, sin red, tiempo de espera de 20 s, respuesta inválida o
negativa del modelo) el bot responde como si no hubiera IA: `No entendí el monto 🤔…`. El detalle queda en el log del
servidor con el prefijo `[telegram-ai]`. Si Claude decide que el mensaje no es un movimiento (un saludo, una
pregunta): `Solo sé registrar gastos e ingresos 🙂. Escribe /ayuda para ver ejemplos.`

---

## 8. Recordatorios de CDT

El cron diario (`/api/cron/daily`, `vercel.json` a las 11:00 UTC = **6:00 a. m. en Colombia**; en el plan Hobby de
Vercel puede llegar entre las 6:00 y las 6:59) envía un mensaje a **cada chat vinculado** de los usuarios que tengan
CDTs **activos** (en cuentas no archivadas) que:

- **vencen hoy**,
- **vencen exactamente en 3 días**, o
- **ya vencieron y siguen activos** (falta liquidarlos en la app): se repite cada día hasta que los liquides.

Un CDT que vence en 1 o 2 días no genera aviso (ya lo tuvo 3 días antes). Ejemplo (hoy 15/12/2026):

```text
🔔 Recordatorio de CDTs

Vencen hoy
• CDT 90 días (Bancolombia): $ 10.000.000

Vencen en 3 días (18/12/2026)
• CDT Davivienda (Davivienda): $ 5.000.000

Ya vencieron y siguen activos
• CDT Nu (Nu): $ 3.000.000 · venció el 10/12/2026

Abre la app para liquidarlos o renovarlos: https://<tu-proyecto>.vercel.app/cdts
```

Cada línea es el nombre de la cuenta del CDT, la entidad y el capital; solo aparecen los bloques que tengan CDTs. El
enlace sale de `APP_URL`. Llega **una vez por día por chat** aunque Vercel repita la llamada; si el envío falla (p. ej.
bloqueaste el bot), se reintenta en la siguiente corrida. Sin `TELEGRAM_BOT_TOKEN` no se envía nada. En local se
prueba llamando el cron a mano ([DEPLOYMENT.md, sección 4.4](DEPLOYMENT.md#44-cron-diario-en-local-opcional)).

---

## 9. Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| El bot no responde nada (local) | `npm run bot:dev` no está corriendo, o falta `TELEGRAM_BOT_TOKEN` | Arráncalo y revisa que diga `✓ @tu_bot escuchando` |
| `npm run bot:dev` dice `✗ Este bot tiene un webhook registrado (…)` | Ese bot está conectado a producción por webhook | Usa un bot de pruebas (2.5). Solo si es tuyo y aceptas dejar producción sin bot: `-- --force` (luego `npm run telegram:set-webhook`) |
| Error **409 Conflict** en la consola del bot | Hay otro `npm run bot:dev` con el mismo token (otra terminal u otro computador), o alguien registró un webhook mientras corría | Deja un solo proceso por bot; revisa con `npm run telegram:set-webhook -- --info` |
| Al arrancar llegan de golpe mensajes viejos | Telegram guarda los mensajes mientras el bot está apagado | `npm run bot:dev -- --drop-pending` |
| El bot no responde (producción) | Webhook sin registrar, URL vieja o el servidor respondió error | `npm run telegram:set-webhook -- --info`: revisa `Webhook actual`, `Mensajes pendientes` y `Último error` |
| `--info` muestra un error 401 | El `TELEGRAM_WEBHOOK_SECRET` de Vercel no es el mismo con el que registraste el webhook | Vuelve a correr `npm run telegram:set-webhook` con el secreto de Vercel |
| `--info` muestra un error 503 | Falta `TELEGRAM_BOT_TOKEN` o `TELEGRAM_WEBHOOK_SECRET` en Vercel (la ruta responde "Bot no configurado") | Agrégalas y redespliega |
| `✗ Telegram exige HTTPS…` | `APP_URL` es `http://…` (p. ej. localhost) | En local usa `npm run bot:dev`; para un webhook usa `--url` con una URL HTTPS |
| `✗ TELEGRAM_WEBHOOK_SECRET solo puede tener letras, números, _ y -…` | Secreto generado en base64 (`+`, `/`, `=`) | `openssl rand -hex 32`, ponlo en Vercel y en el comando |
| "Este chat no está vinculado 🔒…" | El chat nunca se vinculó, se desvinculó, o es otra cuenta de Telegram / otro bot | Genera un código en Configuración → Telegram y vincula (sección 3) |
| "Ese código no existe o ya se usó…" / "ya venció ⏰" | Código usado, reemplazado por uno más nuevo o con más de 10 minutos | Genera otro código |
| La app dice "Bot configurado (no se pudo consultar su nombre…)" y no hay "Abrir el bot y vincular" | La app no pudo llamar a Telegram (`getMe`): token inválido o sin red. Se reintenta a los 10 minutos | Revisa el token; mientras tanto vincula con `/vincular CODIGO` |
| "Solo funciono en chats privados 🔒." | Le escribiste en un grupo | Escríbele en un chat privado (y desactiva grupos con `/setjoingroups` en BotFather) |
| "Aún no tienes cuentas 🏦…" | No hay cuentas bancarias, billeteras, efectivo o cajitas activas | Crea una en Cuentas |
| Quedó en la cuenta equivocada | Sin `@` usa la predeterminada | Elige la predeterminada en Configuración → Preferencias, o usa `@cuenta` |
| Quedó en "Otros gastos" | Ninguna palabra de la nota coincide con palabras clave | "🏷️ Cambiar categoría" y agrega la palabra en Configuración → Categorías |
| El menú "/" no muestra los comandos | Los comandos se publican al correr los scripts | Corre `npm run bot:dev` o `npm run telegram:set-webhook` y reabre el chat |
| La IA nunca interviene | Falta `ANTHROPIC_API_KEY`, o el mensaje sí tenía un número (el parser lo registró) | Configura la clave; la IA solo actúa sin monto reconocible |
| La IA siempre responde "No entendí el monto 🤔…" | Llamada a Claude fallida (clave, modelo, red) | Revisa el log (`[telegram-ai] …`); en una red corporativa que inspecciona HTTPS prueba `NODE_OPTIONS=--use-system-ca` |
| Los scripts o el bot fallan con errores de red hacia `api.telegram.org` | Una red corporativa bloquea Telegram (pasó en la red de la empresa: ni `curl` conecta) | Prueba desde otra red (casa, datos del celular) |
| `Server has closed the connection` con app, bot y scripts abiertos | Límite de conexiones de la base local | Ver [DEPLOYMENT.md, sección 6](DEPLOYMENT.md#6-problemas-frecuentes) |
| No llegan recordatorios de CDT | El cron no corrió, no hay chat vinculado, o ningún CDT vence hoy, en 3 días o está vencido | Revisa los logs del cron en Vercel; en local llámalo a mano (sección 8) |

---

## 10. Sección técnica

### 10.1 Flujo de un mensaje

Diagrama de secuencia: [ARCHITECTURE.md, sección 6.4](ARCHITECTURE.md#64-mensaje-al-bot-de-telegram). En resumen:

1. Telegram hace `POST /api/telegram/webhook` (`src/app/api/telegram/webhook/route.ts`) con el encabezado
   `X-Telegram-Bot-Api-Secret-Token`. En local, `scripts/telegram-dev-polling.ts` pide las actualizaciones con long
   polling y las pasa al mismo bot.
2. `handleWebhookUpdate` (`bot.ts`, grammY) procesa la actualización. Middlewares en orden: errores → solo chats
   privados + busca el `TelegramLink` del chat → comandos sin vínculo (`/start`, `/ayuda`, `/help`, `/vincular`) →
   corte para chats sin vincular → comandos, botones (`callback_query`) y texto libre.
3. El texto libre va a `recordFromText` (`service.ts`): `parseEntry` (`parser.ts`) → `matchAccount`/`matchCategory`
   (`matching.ts`) → `createTransaction(…, { source: "TELEGRAM" })`. Si no hay monto y hay clave,
   `extractEntryWithAi` (`ai.ts`) → `TelegramDraft`.
4. Las respuestas se arman en `messages.ts` (funciones puras, HTML de Telegram).

Solo se piden a Telegram las actualizaciones `message` y `callback_query`.

### 10.2 Seguridad

- **Webhook:** sin token o sin secreto configurados responde 503; si el encabezado no coincide con
  `TELEGRAM_WEBHOOK_SECRET` (comparación en tiempo constante, `safeEqual`) responde 401; JSON inválido, 400. Una vez
  autenticada, responde **200 siempre**, aunque el procesamiento falle, para que Telegram no reintente la misma
  actualización y duplique movimientos (el error queda en el log). La ruta es pública en el proxy: el secreto es la
  protección.
- **Solo chats privados y vinculados:** el `chatId` se resuelve a un usuario con `TelegramLink`; todas las consultas
  y escrituras van filtradas por ese `userId`. Los botones solo actúan sobre movimientos del usuario con origen
  `TELEGRAM`.
- **Códigos de vinculación:** 8 caracteres de un alfabeto sin ambigüedades (`randomInt` de `node:crypto`), un solo
  uso (borrado condicional dentro de una transacción: dos mensajes simultáneos no lo consumen dos veces), 10 minutos.
- **Salida:** todo texto del usuario pasa por `escapeHtml`; al usuario nunca se le muestran detalles técnicos.
- **IA:** nunca guarda sin confirmación; el mensaje va delimitado en `<message>` sin `<`/`>` (no puede cerrar la
  etiqueta), recortado a 500 caracteres; solo se aceptan nombres de categoría/cuenta que existen; la respuesta se
  valida con Zod (`aiEntrySchema`).
- **Token del bot:** solo en variables de entorno. Si se filtra, `/revoke` en BotFather.

### 10.3 Datos

| Tabla | Para qué | Campos clave |
|---|---|---|
| `TelegramLink` | Chat vinculado a un usuario | `chatId` (único), `userId`, `username`, `lastCdtReminderOn` (evita recordatorios duplicados), `createdAt` |
| `TelegramLinkCode` | Código de vinculación de un solo uso | `code` (PK), `userId`, `expiresAt` |
| `TelegramDraft` | Borrador de la IA pendiente de confirmar | `id`, `userId`, `chatId`, `payload` (JSON validado con `draftPayloadSchema`), `createdAt` |

Las tres se borran en cascada con el usuario. Los movimientos del bot son `Transaction` normales con
`source = TELEGRAM`. Constantes en `schemas.ts`: `LINK_CODE_LENGTH = 8`, `LINK_CODE_TTL_MINUTES = 10`,
`DRAFT_TTL_MINUTES = 30`. El cron (`cleanupTelegramData`) borra códigos y borradores vencidos.

### 10.4 Archivos

| Archivo | Contenido |
|---|---|
| `src/modules/telegram/parser.ts` | Intérprete determinista (puro) |
| `src/modules/telegram/matching.ts` | Emparejamiento difuso de `#categoría` y `@cuenta` (puro) |
| `src/modules/telegram/messages.ts` | Textos del bot, `BOT_COMMANDS`, `HELP_TEXT` (puros) |
| `src/modules/telegram/bot.ts` | Bot grammY: middlewares, comandos, botones |
| `src/modules/telegram/service.ts` | Casos de uso: vincular, registrar, borradores, deshacer, cambiar categoría, consultas |
| `src/modules/telegram/ai.ts` | Llamada a Claude (`messages.parse` + `zodOutputFormat`) |
| `src/modules/telegram/schemas.ts` | Esquemas Zod y constantes de vencimiento |
| `src/modules/telegram/notifications.ts` | Recordatorios de CDT y limpieza (cron) |
| `src/modules/telegram/queries.ts` · `actions.ts` | Datos y acciones de la pestaña de Configuración |
| `src/modules/telegram/setup.ts` | Validación del secreto y URL del webhook (puro) |
| `src/modules/telegram/components/telegram-settings-card.tsx` | Pestaña Configuración → Telegram |
| `src/app/api/telegram/webhook/route.ts` | Webhook |
| `scripts/telegram-dev-polling.ts` · `scripts/telegram-set-webhook.ts` | `npm run bot:dev` · `npm run telegram:set-webhook` |

### 10.5 Cómo agregar un comando

1. **Texto** en `messages.ts` como función pura (escapa con `escapeHtml` todo lo que venga del usuario) y su prueba en
   `messages.test.ts`.
2. **Datos** en `service.ts`, siempre filtrados por `userId`.
3. **Registro** en `buildBot` (`bot.ts`) con `bot.command("nombre", …)`:
   - después del middleware "solo chats vinculados" si necesita el usuario (usa `linkedUser(ctx)`), o antes si debe
     funcionar sin vínculo;
   - **antes** de `bot.on("message:text", …)`: ese manejador responde "No conozco ese comando 🤔…" a todo lo que
     empiece por `/` y no deja pasar el mensaje.
   - Responde con `ctx.reply(texto, HTML)`; los errores para el usuario se lanzan como `UserError`.
4. Si debe salir en el menú "/", agrégalo a `BOT_COMMANDS` (nombre `[a-z0-9_]{1,32}`, descripción de máx. 256
   caracteres; lo verifica `messages.test.ts`) y, si aplica, a `HELP_TEXT`.
5. Publica el menú: `npm run bot:dev` lo hace al arrancar; en producción, `npm run telegram:set-webhook`.
6. Actualiza este documento (sección 6) y el [plan de pruebas](PLAN_DE_PRUEBAS.md#16-fase-12--telegram).

### 10.6 Pruebas

Unitarias (`npm test`): `parser.test.ts`, `matching.test.ts`, `messages.test.ts`, `ai.test.ts` y `setup.test.ts`.
Manuales en el chat: casos TG-01 a TG-12 del [plan de pruebas](PLAN_DE_PRUEBAS.md#16-fase-12--telegram).
