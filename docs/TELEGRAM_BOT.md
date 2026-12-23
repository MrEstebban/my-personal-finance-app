# Bot de Telegram — Mis Finanzas

> Cómo crear, conectar y usar el bot para registrar gastos e ingresos, pagar tus tarjetas y llevar tus préstamos,
> desde el chat.
> Última revisión: 2026-12-23, escrita a partir del código de `src/modules/telegram/`, `src/modules/cards/` y
> `src/modules/loans/`.
> Ver también: [despliegue](DEPLOYMENT.md), [arquitectura](ARCHITECTURE.md),
> plan de pruebas ([Telegram](PLAN_DE_PRUEBAS.md#16-fase-12--telegram),
> [tarjetas](PLAN_DE_PRUEBAS.md#18-fase-18--tarjetas) y [préstamos](PLAN_DE_PRUEBAS.md#19-fase-19--préstamos)) y
> [plan de desarrollo](DEVELOPMENT_PLAN.md) (D-24, Fase 12; D-27 a D-29, Fase 18; D-34, Fase 19).

## Índice

1. [Qué hace el bot (y qué no)](#1-qué-hace-el-bot-y-qué-no)
2. [Puesta en marcha](#2-puesta-en-marcha)
3. [Vincular tu chat](#3-vincular-tu-chat)
4. [Sintaxis de mensajes](#4-sintaxis-de-mensajes)
5. [Pagar una tarjeta](#5-pagar-una-tarjeta)
6. [Préstamos](#6-préstamos)
7. [Respuestas y botones](#7-respuestas-y-botones)
8. [Comandos](#8-comandos)
9. [IA opcional (Claude)](#9-ia-opcional-claude)
10. [Recordatorios (CDTs, tarjetas y préstamos)](#10-recordatorios-cdts-tarjetas-y-préstamos)
11. [Solución de problemas](#11-solución-de-problemas)
12. [Sección técnica](#12-sección-técnica)

---

## 1. Qué hace el bot (y qué no)

**Sí hace:**

- **Registra gastos e ingresos** con un mensaje corto como `g 25k almuerzo @nequi`. Usa las mismas reglas que la web
  (el mismo `createTransaction`) y el movimiento queda con origen **Telegram**.
- **Adivina la categoría** por las palabras de la descripción (las *palabras clave* de cada categoría) y usa tu
  **cuenta predeterminada** si no indicas otra.
- Cada movimiento llega con botones para **deshacerlo** o **cambiarle la categoría**.
- **Registra con tarjeta**: `g 80k mercado @visa` o `25000 almuerzo @1111` (por nombre, últimos 4 dígitos o
  franquicia). Con una tarjeta de débito el gasto sale de su cuenta; con una de crédito sube su deuda (sección 4.6).
- **Paga tus tarjetas de crédito** con `pago tarjeta visa minimo @nomina` (mínimo, total del extracto, toda la deuda o
  un abono), **siempre con confirmación** antes de pagar (sección 5).
- **Lleva tus préstamos con personas**: abonos que te hacen o que haces (`juan me pagó 200k @nequi`,
  `le pagué a mamá 300k`), préstamos nuevos o "prestar más" (`le presté 500k a juan`, `mamá me prestó 1M al 2%`),
  **siempre con confirmación** y con el reparto del abono entre intereses y capital (sección 6).
- **Consultas**: saldos (`/saldo`), resumen del mes (`/resumen`), últimos movimientos (`/ultimos`), tus tarjetas con
  deuda, cupo, corte y pago mínimo (`/tarjetas`), lo que te deben y lo que debes (`/prestamos`) y los alias que
  puedes usar con `@` y `#` (`/cuentas`, `/categorias`).
- **Recordatorios** cada mañana (cron diario): CDTs que vencen hoy, en 3 días o ya vencieron y siguen activos,
  **pagos de tarjetas** que vencen pronto, hoy o ya vencieron sin cubrir el mínimo, y **cobros y pagos de préstamos**
  (cuotas o fecha acordada) que vienen pronto, son hoy o se atrasaron (sección 10).
- **IA opcional**: si configuras `ANTHROPIC_API_KEY` y el mensaje no trae un monto reconocible ("ayer me gasté veinte
  lucas en el cine"), Claude lo interpreta y el bot te muestra un **borrador** que debes confirmar.

**No hace:**

- Transferencias, aportes a cajitas, CDTs, fondos ni inversiones: solo **gastos, ingresos, pagos de tarjetas de
  crédito y préstamos con personas** (el pago y los préstamos son transferencias, pero se piden con su propia
  sintaxis).
- Registrar en cuentas de tipo CDT, fondo o inversión: con `@` solo se eligen cuentas bancarias, billeteras,
  efectivo, cajitas y tarjetas (no archivadas).
- Registrar extractos, cargos del banco (intereses, cuota de manejo), cuadrar la deuda ni crear o editar tarjetas: eso
  se hace en la pantalla **Tarjetas** de la app.
- Préstamos en **cuotas fijas**, con **fecha esperada de pago** o con interés sobre el monto prestado, cambiar las
  condiciones, **"Dar por perdido"**, **"Me la perdonaron"**, archivar ni eliminar préstamos: eso se hace en la
  pantalla **Préstamos** de la app. Un préstamo nuevo desde el chat queda *cuando se pueda* y con el interés sobre el
  saldo (sección 6.4).
- Editar el monto, la fecha o la cuenta de un movimiento ya registrado (solo la categoría). Para eso, deshazlo y
  envíalo de nuevo, o edítalo en la web.
- Notas de voz, fotos ni stickers: "Por ahora solo entiendo mensajes de texto 📝."
- Funcionar en grupos o canales: solo en **chats privados vinculados**.
- Guardar nada interpretado por la IA sin que toques **"✅ Guardar"**, pagar una tarjeta sin que toques
  **"✅ Pagar"**, ni registrar un préstamo o un abono sin que toques **"✅ Registrar"**.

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
| `APP_URL` | URL pública de la app: de ella sale la URL del webhook (`APP_URL/api/telegram/webhook`) y el enlace de los recordatorios (CDTs, tarjetas y préstamos) | Ya la usa la app |
| `ANTHROPIC_API_KEY` | Activa la IA opcional (sección 9) | No |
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
`✓ 14 comandos publicados (el menú "/" del chat).` y el estado. Errores que valida antes de llamar a Telegram:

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
Los ejemplos con tarjeta (y los de la sección 5) usan además estas tarjetas, con `matchCard`/`scoreCard` y la misma
lógica de `resolveAccount`:

| Tarjeta | Tipo | Franquicia | Últimos 4 | Cuenta |
|---|---|---|---|---|
| Visa Oro | Crédito | Visa | 4321 | Su cuenta de deuda *Visa Oro* (Bancolombia) |
| Master Nu | Crédito | Mastercard | — | Su cuenta de deuda *Master Nu* (Nu) |
| Débito Nómina | Débito | Visa | 1111 | Debita de *Nómina* |

### 4.1 Forma general

```text
[tipo] monto [descripción] [fecha] [#categoría] [@cuenta o @tarjeta]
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

Antes de leer un gasto, el bot revisa si el mensaje es un **pago de tarjeta** (`pago tarjeta …`, `pagué la tarjeta …`:
sección 5). Solo lo es si después de la palabra de pago viene "tarjeta": `pagué 12000 parqueadero` sigue siendo un
gasto.

Después revisa si es un **préstamo** (`juan me pagó …`, `le pagué a mamá …`, `le presté …`, `… me prestó …`:
sección 6). Un abono a alguien **con quien no tienes un préstamo** vuelve a este camino y se registra como un
movimiento normal: `le pagué a la señora 20k` es un gasto. El dinero que **llega** no se adivina: `pedro me pagó 50k`
sin un préstamo con Pedro responde "😕 No encontré un préstamo de “pedro” que te deba…" y no registra nada (para un
ingreso, `i pedro me pagó 50k`; sección 6.7).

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
- Si hay **varios números**, el monto es el que tiene marca de dinero (`$`, signo `+`/`-`, sufijo `k`/`mil`/`M`/…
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

### 4.6 Cuenta o tarjeta con `@`

**Cuenta:**

- `@palabra` elige la cuenta por su **nombre** (`@efectivo`, `@nomina`, `@neq` → Nequi) o por su **entidad**
  (`@bancolombia`). `_` o `-` valen como espacio (`@ahorros_bancolombia` → Ahorros). `/cuentas` muestra los alias.
- El nombre exacto gana a la entidad (`@nequi` → la cuenta Nequi). Si la entidad tiene varias cuentas, se usa la
  **predeterminada** si es una de ellas; si no, la primera de la lista (`@bancolombia` → Ahorros).
- Solo se pueden elegir cuentas bancarias, billeteras, efectivo, cajitas y las cuentas de tus tarjetas de crédito, no
  archivadas.
- **Sin `@`** se usa la **cuenta predeterminada** (*Configuración → Preferencias → Cuenta predeterminada*); si no
  tienes una, la primera de la lista. Nunca una tarjeta.
- **Si no existe** (ni como cuenta ni como tarjeta), se usa la predeterminada y se avisa:
  `⚠️ No encontré la cuenta ni la tarjeta “@daviplata”; usé Nequi.`

**Tarjeta** (`resolveAccount` en `service.ts`; `matchCard` y `scoreCard` en `matching.ts`):

- La misma `@` sirve para decir **con qué tarjeta pagaste**: por su **nombre** (`@visa_oro`, `@debito`), sus
  **últimos 4 dígitos** (`@4321`) o su **franquicia** (`@visa`, `@master` o `@mastercard`, `@amex` o
  `@american_express`). Los dígitos pueden ir junto al nombre con `_`: `@visa_4321`.
- Puntaje: los últimos 4 dígitos exactos valen 100; el nombre se compara como el de una cuenta; la franquicia vale un
  poco menos (−10).
- La tarjeta **gana si coincide al menos igual que la mejor cuenta**. Así `@visa_oro` es la tarjeta (aunque su cuenta
  de deuda se llame igual) y `@nomina` es la **cuenta** Nómina y no la tarjeta "Débito Nómina".
- **En empate entre tarjetas, la de crédito**: `@visa` → Visa Oro, aunque Débito Nómina también sea Visa.
- **Débito** → el gasto sale de **su cuenta** (Nómina) y queda marcado con la tarjeta. **Crédito** → el gasto va a
  **su cuenta de deuda** (sube la deuda; el saldo del banco no cambia).
- Solo los **gastos** llevan tarjeta. Un **ingreso con `@tarjeta` de crédito es una devolución**: entra a la cuenta de
  la tarjeta (baja la deuda). Con una de débito, el ingreso entra a su cuenta.
- La confirmación cambia la línea 🏦 por la de la tarjeta: `💳 Visa Oro •••• 4321` (sección 7.1).
- `/cuentas` también lista las cuentas de tus tarjetas de crédito; las de débito no salen ahí (míralas en
  `/tarjetas`).

Cómo se resuelve cada pista (puntaje de la mejor tarjeta frente al de la mejor cuenta):

| Pista | Queda en | Tarjeta en la confirmación | Por qué |
|---|---|---|---|
| `@4321` | Visa Oro (deuda) | 💳 Visa Oro •••• 4321 | Últimos 4: 100 contra 0 |
| `@1111` | Nómina | 💳 Débito Nómina •••• 1111 | Últimos 4: 100 contra 0 |
| `@visa` | Visa Oro (deuda) | 💳 Visa Oro •••• 4321 | Franquicia: 90 (empata con Débito Nómina y gana la de crédito) contra 80 de la cuenta Visa Oro |
| `@master` | Master Nu (deuda) | 💳 Master Nu | 90 contra 80 |
| `@visa_oro` | Visa Oro (deuda) | 💳 Visa Oro •••• 4321 | 100 contra 100: en empate gana la tarjeta |
| `@visa_4321` | Visa Oro (deuda) | 💳 Visa Oro •••• 4321 | 100 contra 50 |
| `@debito` | Nómina | 💳 Débito Nómina •••• 1111 | 80 contra 0 |
| `@nomina` | Nómina | — (🏦 Nómina) | 65 contra 100: gana la cuenta |
| `@nu` | Master Nu (deuda) | 💳 Master Nu | 50 contra 95: gana la cuenta (por la entidad Nu), que es la de esa tarjeta |
| `@amex` | Nequi ⚠️ | — | No hay tarjeta Amex ni cuenta con ese nombre |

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
| `g 25k almuerzo @4321` | Gasto | $ 25.000 | Restaurantes | Visa Oro 💳 | 15/12 | almuerzo |
| `25000 almuerzo @1111` | Gasto | $ 25.000 | Restaurantes | Nómina 💳 | 15/12 | almuerzo |
| `g 80k mercado @visa` | Gasto | $ 80.000 | Mercado | Visa Oro 💳 | 15/12 | mercado |
| `g 80k mercado @master` | Gasto | $ 80.000 | Mercado | Master Nu 💳 | 15/12 | mercado |
| `g 120000 cena @visa_oro` | Gasto | $ 120.000 | Restaurantes | Visa Oro 💳 | 15/12 | cena |
| `g 45000 gasolina @visa_4321` | Gasto | $ 45.000 | Transporte | Visa Oro 💳 | 15/12 | gasolina |
| `g 30000 taxi @debito` | Gasto | $ 30.000 | Transporte | Nómina 💳 | 15/12 | taxi |
| `g 15000 uber @1111 ayer` | Gasto | $ 15.000 | Transporte | Nómina 💳 | 14/12 | uber |
| `g 60000 cine @nu` | Gasto | $ 60.000 | Entretenimiento | Master Nu 💳 | 15/12 | cine |
| `10000 pan @nomina` | Gasto | $ 10.000 | Otros gastos | Nómina | 15/12 | pan |
| `g 50000 ropa @amex` | Gasto | $ 50.000 | Compras | Nequi ⚠️ | 15/12 | ropa |
| `pagué 12000 parqueadero` | Gasto | $ 12.000 | Transporte | Nequi | 15/12 | parqueadero |
| `ingreso 20000 devolución @visa` | Ingreso | $ 20.000 | Reembolsos | Visa Oro | 15/12 | devolución |
| `i 50000 reembolso @1111` | Ingreso | $ 50.000 | Reembolsos | Nómina | 15/12 | reembolso |

⚠️ = el registro llega con aviso (sección 7.4). 💳 = gasto con tarjeta: la confirmación muestra la línea 💳 de la tabla
de la sección 4.6 (`💳 Visa Oro •••• 4321`, `💳 Débito Nómina •••• 1111`, `💳 Master Nu`). Los dos ingresos con
`@tarjeta` no llevan 💳: el de `@visa` es una devolución que baja la deuda de la Visa Oro y el de `@1111` entra a
Nómina. En `me pagaron 200000 asesoría`, "me pagaron" se usa como tipo y no
queda en la nota, por eso no cae en Reembolsos.

**Mensajes que no se registran:**

| Mensaje | Respuesta |
|---|---|
| `hola, ¿cómo vas?`, `gasto almuerzo`, `/gasto`, `gasto 0 nada` | Sin monto → "No entendí el monto 🤔…" (o la IA, si está activa: sección 9) |
| `ayer me gasté veinte lucas en el cine` | Sin monto en cifras → igual que arriba; con IA, un borrador para confirmar |
| `gasto 1000 algo 31/02` | "Esa fecha no existe 📅…" (nunca pasa a la IA) |
| `pago tarjeta visa`, `pagué la tarjeta` | Pago de tarjeta sin tipo ni monto → "Dime qué pagar 💳…" (sección 5) |
| `le presté 500k`, `juan me pagó` | Préstamo sin persona o sin monto → "Dime la persona y el monto 🤝…" (sección 6) |

### 4.9 Trampas comunes

| Escribes | Pasa | Mejor |
|---|---|---|
| `25000 ingreso extra` | **Gasto**: la palabra de tipo solo cuenta al inicio | `ingreso 25000 extra` o `+25000 extra` |
| `pan 3 x 2000` | $ 2.000 (el número mayor), aunque fueran 3 de 2.000 | Escribe el total: `pan 6000` |
| `gasto 1.5` | 1,5 pesos (sin sufijo, `.5` es decimal) | `1.5M`, `1,5 mil`, `1500` |
| `g 30000 #mercado #salud` | Solo cuenta el primer `#` (Mercado) | Una sola categoría por mensaje |
| `g 45000 gasolina @visa 4321` | La pista es solo `@visa` (igual queda en la Visa Oro) y "4321" se va a la nota ("gasolina 4321") | `@visa_4321` o `@4321` |
| `pago tarjeta visa 2000` | Un número de 4 cifras sin marca de dinero se lee como los últimos 4 dígitos: no hay monto → "Dime qué pagar 💳…" | `pago tarjeta visa 2.000`, `$2000` o `2k` |

Si algo quedó mal: **"↩️ Deshacer"** y envíalo de nuevo, o **"🏷️ Cambiar categoría"**.

---

## 5. Pagar una tarjeta

Desde el chat puedes registrar el pago de una tarjeta de **crédito**, igual que con **"Pagar tarjeta"** en la app (el
mismo `payCard`). Pagar la tarjeta **no es un gasto**: es una **transferencia** de una cuenta tuya a la cuenta de deuda
de la tarjeta (las compras ya se contaron como gastos cuando las hiciste). El pago queda enlazado al extracto, con
origen **Telegram**, y **nunca se registra sin que confirmes**.

### 5.1 Sintaxis

```text
pago [de] [la] tarjeta  [cuál]  tipo o monto  [@cuenta de origen]  [fecha]
/pagar [tarjeta]  [cuál]  tipo o monto  [@cuenta de origen]  [fecha]
```

Lo interpreta `parseCardPayment` (`parser.ts`):

- **Empieza** con `pago`, `pagar`, `pagué`/`pague`, `pagaré`, `abono`, `abonar` o `aboné`; luego, si quieres, `de`,
  `la`, `a`, `mi` o `el`, y la palabra **`tarjeta`** (`pagué la tarjeta …`, `abonar a la tarjeta …`,
  `pagar mi tarjeta …`). Con el comando **`/pagar`** (también `/pagar@tu_bot`) la palabra "tarjeta" es opcional.
- Lo demás va en **cualquier orden**. Mayúsculas y tildes no importan (`Pagué la tarjeta Visa mínimo`).
- **Cuál tarjeta**: su nombre, sus últimos 4 dígitos o su franquicia, como con `@` (sección 4.6) pero **sin `@`** y
  solo entre tus tarjetas de **crédito**: `visa`, `4321`, `visa 4321`, `visa_oro`, `oro`, `master`. "de crédito"
  no cuenta como nombre: `pago tarjeta de crédito minimo` es lo mismo que `pago tarjeta minimo`.
- **El tipo** (manda el primero; "toda la deuda" es Pago total de la deuda):

| Escribes | Tipo | Monto |
|---|---|---|
| `minimo`, `mínimo`, `min` | Pago mínimo | Lo que falta del mínimo del extracto |
| `total`, `extracto` | Pago total del extracto | Lo que falta del saldo del extracto |
| `deuda`, `todo`, `toda` | Pago total de la deuda | Toda la deuda de hoy (incluye las compras después del corte) |
| Un monto (`200k`, `300 mil`, `1.500.000`, `$2000`) | Abono | El que escribes |

- Los montos se escriben como en la sección 4.3, con una excepción: **un número de 4 cifras sin marca de dinero es la
  tarjeta** (últimos 4 dígitos), no el monto. `pago tarjeta visa 2000` no tiene monto; escribe `2.000`, `$2000` o `2k`.
- Si escribes un **tipo**, un monto se ignora: `pago tarjeta visa 200k minimo` es un Pago mínimo.
- **`@cuenta` de origen**: un banco, billetera, efectivo o cajita **en pesos** (`@nomina`; `desde @nequi` también
  sirve). Sin `@`, tu **cuenta predeterminada** (si no es una de esas cuentas en pesos, la primera de la lista).
- **Fecha**: como en la sección 4.4 (`ayer`, `10/12`, `2026-12-10`…). Sin fecha, hoy. No puede ser futura.

### 5.2 Ejemplos

Verificados con el parser real y las tarjetas de la sección 4 (dos de crédito: Visa Oro y Master Nu; predeterminada
Nequi). El monto de los tipos mínimo, total y deuda lo calcula el bot con el extracto (sección 5.4).

| Mensaje | Tarjeta | Tipo | Monto | Desde | Fecha |
|---|---|---|---|---|---|
| `pago tarjeta visa minimo @nomina` | Visa Oro | Pago mínimo | Calculado | Nómina | 15/12 |
| `/pagar visa min` | Visa Oro | Pago mínimo | Calculado | Nequi | 15/12 |
| `pago tarjeta oro min` | Visa Oro | Pago mínimo | Calculado | Nequi | 15/12 |
| `pago tarjeta visa 4321 minimo` | Visa Oro | Pago mínimo | Calculado | Nequi | 15/12 |
| `pagar tarjeta 4321 total` | Visa Oro | Pago total del extracto | Calculado | Nequi | 15/12 |
| `pagar mi tarjeta visa total` | Visa Oro | Pago total del extracto | Calculado | Nequi | 15/12 |
| `/pagar tarjeta master total` | Master Nu | Pago total del extracto | Calculado | Nequi | 15/12 |
| `pago tarjeta visa extracto 10/12` | Visa Oro | Pago total del extracto | Calculado | Nequi | 10/12 |
| `pago tarjeta master deuda` | Master Nu | Pago total de la deuda | Calculado | Nequi | 15/12 |
| `pago tarjeta visa toda la deuda desde @nequi` | Visa Oro | Pago total de la deuda | Calculado | Nequi | 15/12 |
| `pagué la tarjeta nu 200k ayer` | Master Nu | Abono | $ 200.000 | Nequi | 14/12 |
| `pago de la tarjeta visa 1.500.000 @ahorros` | Visa Oro | Abono | $ 1.500.000 | Ahorros | 15/12 |
| `abono tarjeta visa 300 mil` | Visa Oro | Abono | $ 300.000 | Nequi | 15/12 |
| `abonar a la tarjeta master 150.000` | Master Nu | Abono | $ 150.000 | Nequi | 15/12 |
| `aboné a la tarjeta 4321 100k` | Visa Oro | Abono | $ 100.000 | Nequi | 15/12 |
| `pago tarjeta visa $2000` | Visa Oro | Abono | $ 2.000 | Nequi | 15/12 |
| `pago tarjeta deuda` | — (tienes dos: te las lista) | Pago total de la deuda | — | — | — |

| Mensaje | Respuesta |
|---|---|
| `pago tarjeta visa`, `pago tarjeta 4321`, `pago tarjeta visa 2000`, `pagué la tarjeta`, `/pagar` | Sin tipo ni monto → la ayuda de pagos ("Dime qué pagar 💳…") |
| `pago tarjeta visa min 31/02` | `Esa fecha no existe 📅. Usa hoy, ayer, antier, 15/11 o 2026-11-15.` |
| `pago tarjeta visa 200k 2027-01-05` | `😕 La fecha del pago no puede ser futura.` |
| `pago tarjeta visa minimo @daviplata` | `😕 No encontré la cuenta “@daviplata” para pagar desde ella.` |
| `pago tarjeta amex minimo` | No coincide con ninguna tarjeta de crédito → la lista para elegir (sección 5.3) |
| `pagué 12000 parqueadero`, `pago 50000 arriendo` | No dicen "tarjeta": son **gastos** (notas "parqueadero" y "pago arriendo") |

### 5.3 Qué tarjeta

- Si la nombras, la tarjeta de crédito (no archivada) que mejor coincide (`matchCard`).
- Si **no dices cuál** y tienes **una sola** tarjeta de crédito, se usa esa.
- Si no dices cuál y tienes **varias**, o lo que escribiste no coincide con ninguna, te las lista:

```text
¿Cuál tarjeta? 💳 Escríbela por su nombre o sus últimos 4 dígitos:
• Master Nu
• Visa Oro •••• 4321
```

- Sin tarjetas de crédito: `Aún no tienes tarjetas de crédito 💳. Créalas en la app (Tarjetas).`

### 5.4 Monto, extracto y mensajes de error

- El pago va al **extracto del último corte antes de hoy**, el mismo que muestra la app (`paymentPreview`). Si ese
  corte aún no se ha cerrado, el bot lo estima con la deuda al corte y lo marca **"(estimado)"**; un extracto estimado
  no tiene pago mínimo.
- Mínimo, total y deuda **nunca pasan de la deuda actual**. Un abono por menos del mínimo pendiente se puede hacer,
  pero el borrador avisa: `⚠️ Es menos que el pago mínimo pendiente ($ 80.000): el banco puede cobrar intereses de
  mora`.
- Cuando no se puede, el bot responde con `😕` y el motivo (textos de `suggestedPaymentAmount`, `checkPayment` y
  `draftCardPaymentFromText`):

| Situación | Respuesta |
|---|---|
| `minimo` o `total` y la tarjeta aún no tiene ningún corte | `😕 La tarjeta aún no tiene un extracto cerrado: usa Pago total de la deuda o Abono` |
| `minimo` sin el mínimo del extracto registrado (o con el extracto estimado) | `😕 Registra el pago mínimo del extracto del 05/12/2026 o usa otro tipo de pago` |
| `minimo` y ya está cubierto | `😕 El pago mínimo de este extracto ya está cubierto` |
| `total` y el extracto ya está pagado | `😕 El extracto ya está pagado` |
| Un abono que supera la deuda | `😕 El pago supera la deuda de la tarjeta ($ 1.250.000)` |
| Un abono o `deuda` con una tarjeta que no debe nada | `😕 La tarjeta no tiene deuda por pagar` |
| `@cuenta` que no existe o desde la que no se puede pagar (en dólares, una tarjeta, un CDT…) | `😕 No encontré la cuenta “@daviplata” para pagar desde ella.` |
| No tienes bancos, billeteras, efectivo ni cajitas en pesos | `😕 No tienes una cuenta en pesos desde la cual pagar 🏦.` |
| Fecha futura | `😕 La fecha del pago no puede ser futura.` |
| Sin tipo ni monto | La ayuda de pagos (abajo) |

Ayuda de pagos (`CARD_PAYMENT_HELP_TEXT`):

```text
Dime qué pagar 💳, por ejemplo:
• pago tarjeta visa minimo @nomina
• pago tarjeta 4321 total
• pago tarjeta visa deuda
• pago tarjeta visa 200k
```

### 5.5 Confirmar, cancelar y deshacer

El bot **siempre** responde con un borrador (`cardPaymentDraftText`). Para `pago tarjeta visa minimo @nomina`, con un
extracto del 05/12/2026 de $ 800.000 y mínimo de $ 80.000:

```text
💳 ¿Registro este pago?
💳 Visa Oro · Visa •••• 4321
💵 Pago mínimo: $ 80.000
🏦 Desde Nómina
📅 hoy (15/12/2026)
🧾 Extracto del 05/12/2026 · fecha límite 20/12/2026

Pagar la tarjeta no es un gasto: es una transferencia (las compras ya se contaron).

[✅ Pagar] [❌ Cancelar]
```

Si el extracto es estimado, la línea 🧾 dice `Extracto del … (estimado) · fecha límite …`; un abono por menos del
mínimo agrega la línea `⚠️ Es menos que el pago mínimo pendiente (…)` antes del texto final.

- **"✅ Pagar"**: registra el pago con `payCard`, que **vuelve a calcular** el mínimo, el total o la deuda en ese
  momento (por si algo cambió; el abono conserva su monto). Telegram muestra *"Pago registrado ✅"* y el mensaje pasa
  a la confirmación con **"↩️ Deshacer"**:

```text
✅ Pago registrado
💳 Visa Oro · Visa •••• 4321
💵 Pago mínimo: $ 80.000
🏦 Desde Nómina
📅 hoy (15/12/2026)
🧾 Extracto del 05/12/2026 · fecha límite 20/12/2026

[↩️ Deshacer]
```

- Si entre el borrador y el toque el pago dejó de ser posible (p. ej. lo pagaste desde la app), sale una alerta con el
  motivo (como `El extracto ya está pagado`) y no se paga nada.
- Con una **fecha pasada**, al confirmar el monto se calcula con la deuda y el extracto de esa fecha, así que puede
  diferir del borrador; la confirmación muestra el monto que quedó.
- **"❌ Cancelar"**: *"Cancelado"* y el mensaje cambia a `❌ Listo, no guardé nada.`
- El borrador **vence a los 30 minutos** (*"Este borrador ya venció ⏰"*) y un **doble toque no paga dos veces**.
- **"↩️ Deshacer"** borra el pago (la deuda vuelve a subir y el estado del extracto se recalcula): el mensaje cambia a
  `↩️ Pago eliminado` con el detalle tachado y Telegram muestra *"Pago eliminado ↩️"*. Si ya no existe: *"Ese pago ya
  no existe."* `/deshacer` también deshace un pago si fue lo último que registraste por chat.
- En la app, el pago aparece en Movimientos como una transferencia hacia la tarjeta, con la nota
  "Pago mínimo · Visa Oro" (el tipo y la tarjeta).

---

## 6. Préstamos

Desde el chat registras los movimientos de tus préstamos con personas (lo que **te deben** y lo que **debes**), igual
que en la pantalla **Préstamos** de la app (los mismos `createLoan`, `lendMore` y `recordLoanPayment`). Prestar,
recibir prestado y abonar **no son gasto ni ingreso**: son **transferencias** entre tu cuenta y la cuenta del
préstamo. Todo queda con origen **Telegram** y **nunca se registra sin que confirmes** (D-34).

### 6.1 Sintaxis

```text
persona  me pagó | me abonó | me devolvió   monto  [@cuenta]  [fecha]
le pagué | le aboné | le devolví  [a] persona  monto  [@cuenta]  [fecha]
[le] presté  monto  [a] persona  [@cuenta]  [fecha]  [al 2%]
persona  me prestó  monto  [@cuenta]  [fecha]  [al 2%]
```

Lo interpreta `parseLoanMessage` (`parser.ts`). **El verbo decide qué es**:

| Escribes | Qué es | Lado del préstamo |
|---|---|---|
| `me pagó`, `me abonó`, `me devolvió` | **Abono que recibes** (te pagan) | Me deben |
| `le pagué`, `le aboné`, `le devolví` | **Abono que haces** (pagas) | Debo |
| `le presté`, o `presté` como primera palabra | **Prestas** (un préstamo nuevo o prestar más) | Me deben |
| `me prestó` | **Te prestan** (un préstamo nuevo o te prestan más) | Debo |

- El verbo son **dos palabras seguidas** ("me" o "le" y el verbo) y puede ir en cualquier parte: `juan me pagó …`,
  `Me abonó Ana …`. Solo `presté` funciona sin "le", y únicamente al inicio. Mayúsculas y tildes no importan
  (`me pago`, `le preste`). Otras formas no son préstamo: `me pagaron 500k` es un **ingreso** (sección 4.2) y
  `me debe`, `le debía` o `me hizo un préstamo` no son verbos de préstamo.
- Lo demás va en **cualquier orden**:
  - **Monto**: como en la sección 4.3 (`200k`, `50 mil`, `1.500.000`, `1M`, `2 palos`); se usa el primero.
  - **`@cuenta`**: de dónde sale o a dónde llega el dinero (sección 6.4).
  - **Fecha**: como en la sección 4.4 (`ayer`, `20/12`, `2026-12-20`). Sin fecha, hoy.
  - **Tasa mensual**: `2%`, `1,5%` o `2 %` (con `al`, `interés` o `mensual` si quieres: `al 2 % mensual`,
    `con interés del 2%`). Solo sirve para un préstamo **nuevo**.
- **La persona es el primer grupo de palabras libres**, antes o después del verbo. Se ignoran `a`, `al`, `de`,
  `del`, `la`, `el`, `mi`, `desde`, `en`, `con`, `interés` y `mensual` (`le devolví a la tía rosa` → "tía rosa";
  `mi hermano me prestó` → "hermano"). El grupo se cierra con el verbo, el monto, la `@cuenta`, la fecha, la tasa o
  las palabras `para`, `por`, `porque`, `que` y `pues`; lo que venga después no cuenta (`juan me pagó 200k de la
  deuda` → "juan"; `le presté 500k a juan pablo para el arriendo` → "juan pablo"). `_` o `-` valen como espacio:
  `tio_luis` = "tío luis" (es el alias que usan `/prestamos` y los recordatorios); un préstamo nuevo con `juan_pablo`
  se llama "Juan pablo".
- **Un tipo explícito al inicio manda**: `i juan me pagó 200k`, `/i …`, `g …`, `gasto …` o `ingreso …` se registran
  como ingreso o gasto normal (sección 4), no como préstamo.

### 6.2 Ejemplos

Verificados con el parser real (`parseLoanMessage`) y el emparejamiento (`matchLoan`) usando **hoy = 23/12/2026**,
las cuentas de la sección 4 (**Nequi** predeterminada) y estos préstamos:

| Persona | Lado | Nota |
|---|---|---|
| Juan | Me deben | Desde el 01/10/2026; debe $ 1.040.000 (incluye $ 40.000 de intereses) |
| Juan Pablo | Me deben | |
| Ana | Me deben | |
| Tío Luis | Me deben | |
| Pedro | Me deben | **Dado por perdido**: ya no cuenta |
| Mamá | Debo | |
| Tía Rosa | Debo | |

| Mensaje | Qué es | Préstamo | Monto | Cuenta | Fecha | Tasa |
|---|---|---|---|---|---|---|
| `juan me pagó 200k @nequi` | Abono que recibes | Juan | $ 200.000 | Llega a Nequi | 23/12 | — |
| `Juan me abonó 50 mil ayer` | Abono que recibes | Juan | $ 50.000 | Llega a Nequi | 22/12 | — |
| `juan pablo me devolvió 100.000 @nomina` | Abono que recibes | Juan Pablo | $ 100.000 | Llega a Nómina | 23/12 | — |
| `Me abonó Ana 300k 20/12` | Abono que recibes | Ana | $ 300.000 | Llega a Nequi | 20/12 | — |
| `tio_luis me pagó 80k` | Abono que recibes | Tío Luis | $ 80.000 | Llega a Nequi | 23/12 | — |
| `le pagué a mamá 300k @nomina` | Abono que haces | Mamá | $ 300.000 | Sale de Nómina | 23/12 | — |
| `le aboné a mama 100k` | Abono que haces | Mamá | $ 100.000 | Sale de Nequi | 23/12 | — |
| `Le devolví a la tía rosa 50k ayer` | Abono que haces | Tía Rosa | $ 50.000 | Sale de Nequi | 22/12 | — |
| `le presté 500k a juan @nequi` | Prestas más | Juan | $ 500.000 | Sale de Nequi | 23/12 | — |
| `presté 1M a carlos` | Préstamo nuevo (me deben) | **Carlos** (nuevo) | $ 1.000.000 | Sale de Nequi | 23/12 | Sin interés |
| `le presté 500k a carlos al 2 % mensual @nomina` | Préstamo nuevo (me deben) | **Carlos** (nuevo) | $ 500.000 | Sale de Nómina | 23/12 | 2 % |
| `le presté 1.500.000 a sofía @nequi 15/12` | Préstamo nuevo (me deben) | **Sofía** (nuevo) | $ 1.500.000 | Sale de Nequi | 15/12 | Sin interés |
| `le presté 200k a pedro` | Préstamo nuevo (me deben) | **Pedro** (nuevo: el anterior está dado por perdido) | $ 200.000 | Sale de Nequi | 23/12 | Sin interés |
| `mamá me prestó 1M al 2%` | Te presta más | Mamá | $ 1.000.000 | Llega a Nequi | 23/12 | No cambia ⚠️ |
| `mi hermano me prestó 2 palos al 1,5%` | Préstamo nuevo (debo) | **Hermano** (nuevo) | $ 2.000.000 | Llega a Nequi | 23/12 | 1,5 % |
| `la señora Marta me prestó 300k con interés del 2%` | Préstamo nuevo (debo) | **Señora Marta** (nuevo) | $ 300.000 | Llega a Nequi | 23/12 | 2 % |

⚠️ = el borrador avisa `⚠️ La tasa no cambia: el préstamo ya existe (cámbiala en la app).` "(nuevo)" = no hay un
préstamo con esa persona en ese lado: al confirmar se crea uno (sección 6.3).

**Mensajes que no se registran como préstamo:**

| Mensaje | Respuesta |
|---|---|
| `le presté 500k`, `me prestó 300k` | Sin persona → la ayuda de préstamos ("Dime la persona y el monto 🤝…", sección 6.4) |
| `mamá me prestó`, `juan me pagó`, `ayer juan me devolvió veinte lucas` | Sin monto en cifras → la misma ayuda (nunca pasa a la IA) |
| `juan me pagó 200k 31/02` | `Esa fecha no existe 📅. Usa hoy, ayer, antier, 15/11 o 2026-11-15.` |
| `juan me pagó 200k 2027-01-05` | `😕 La fecha no puede ser futura.` |
| `juan me pagó 200k 24/12` | `24/12` sin año en el futuro se lee como 24/12/**2025**, antes de que empezara el préstamo → `😕 El préstamo con Juan empezó el 01/10/2026.` |
| `jua me pagó 10k` | Empatan Juan y Juan Pablo → `¿Cuál préstamo? 🤝 …` con la lista (sección 6.3) |
| `me pagaron 500k` | No hay persona: **ingreso** de $ 500.000 (sección 4.2) |
| `le pagué a la señora 20k` | No hay préstamo con "señora" en *Debo*: **gasto** de $ 20.000 con la nota "le pagué a la señora" |
| `pedro me pagó 50k` | Pedro está dado por perdido (no hay préstamo activo que te deba): `😕 No encontré un préstamo de “pedro” que te deba. Revisa el nombre en /prestamos o, si es un ingreso, empieza con "i" (i pedro me pagó 50k).` No se registra nada (sección 6.7) |
| `i pedro me pagó 50k` | Tipo explícito: **ingreso** de $ 50.000 con la nota "pedro me pagó" |
| `pagué la tarjeta 200k a juan` | Empieza como pago de tarjeta: lo atiende la sección 5, no la de préstamos |

### 6.3 A qué préstamo va (la persona)

`matchLoan` (`matching.ts`) compara la persona que escribiste con la **persona** de cada préstamo (no con el nombre
del préstamo):

- **Solo en el lado del verbo**: `me pagó` y `le presté` buscan entre lo que **te deben**; `le pagué` y `me prestó`,
  entre lo que **debes**. Así `mamá me prestó` nunca cae en un préstamo que Mamá te debe.
- **No cuentan** los préstamos **archivados** ni los cerrados con **"Dar por perdido"** o **"Me la perdonaron"**. Un
  préstamo **saldado** que no has archivado sí cuenta: un abono responde `😕 El préstamo no tiene saldo pendiente` y
  `le presté …` le presta más (lo reabre).
- **Cada palabra que escribes debe estar en el nombre** (exacta, en plural, con un error de tipeo en palabras largas
  o como inicio de una palabra), sin tildes ni mayúsculas: `mama` → Mamá, `tio_luis` → Tío Luis, `jua` → Juan,
  `pablo` → Juan Pablo. Una palabra que no está en el nombre es **otra persona**: "juan pablo" nunca es Juan y
  "juan carlos" no es Juan Pablo. Si solo tienes el préstamo de Juan, `le presté 300k a juan pablo` crea uno **nuevo**
  a "Juan pablo".
- Entre los que cumplen, gana el de mayor puntaje (los de `#` y `@`, secciones 4.5 y 4.6; mínimo 50,
  `MIN_LOAN_SCORE`): `juan` es Juan (exacto) y no Juan Pablo (solo el inicio).
- **Si empatan** dos o más préstamos, el bot no adivina y te los lista (por el nombre del préstamo):

```text
¿Cuál préstamo? 🤝 Escribe el nombre completo de la persona:
• Préstamo a Juan
• Préstamo a Juan Pablo
```

Escribe el nombre completo (`juan pablo me pagó …`). Si dos préstamos tienen **exactamente la misma persona**, siempre
empatan: cambia la persona de uno de ellos en la app.

**Si no coincide ninguno:**

- En un **abono**, el mensaje **no es de un préstamo**: sigue el camino normal de gastos e ingresos (sección 4).
- Al **prestar** o **recibir prestado**, se crea un préstamo **nuevo** con la persona tal como la escribiste y la
  primera letra en mayúscula (`carlos` → "Carlos", `juan pablo` → "Juan pablo"; máximo 60 caracteres). En la app se
  llama "Préstamo a Carlos" (me deben) o "Deuda con Hermano" (debo).

### 6.4 Cuenta, fecha, condiciones y mensajes de error

- **`@cuenta`**: un banco, billetera, efectivo o cajita **en pesos**, no archivado (no tarjetas, CDTs, fondos ni
  cuentas en dólares). Se busca por nombre o entidad, como en la sección 4.6. Sin `@`, tu **cuenta predeterminada**
  (si no es una de esas cuentas en pesos, la primera de la lista). Al abonar, la cuenta es a donde **llega** el dinero
  (te pagan) o de donde **sale** (pagas); al prestar, de donde sale, y cuando te prestan, a donde llega.
- **Fecha**: no puede ser futura ni anterior a la fecha del préstamo (en un abono o al prestar más).
- **Préstamo nuevo**: se crea con **pago cuando se pueda** (sin fecha esperada) y el interés **sobre el saldo**, a la
  tasa que escribiste o **sin interés**. Las cuotas fijas, la fecha esperada o el interés sobre el monto prestado se
  ponen después en la app (Préstamos → "Editar condiciones"). Mientras no tenga cuotas ni fecha esperada, no genera
  recordatorios (sección 10.3).
- **Préstamo que ya existe**: prestar más (o que te presten más) **no cambia la tasa**; si escribiste una, el
  borrador avisa `⚠️ La tasa no cambia: el préstamo ya existe (cámbiala en la app).`
- **Abonos**: no pueden pasar de lo que se debe hoy (intereses incluidos). Cada abono paga **primero los intereses
  pendientes** y luego el capital; el borrador muestra el reparto.

Cuando no se puede, el bot responde con `😕` y el motivo (`draftLoanFromText` en `service.ts`, en este orden):

| Situación | Respuesta |
|---|---|
| Sin persona al prestar, o sin monto | La ayuda de préstamos (abajo) |
| Fecha imposible (`31/02`) | `Esa fecha no existe 📅. Usa hoy, ayer, antier, 15/11 o 2026-11-15.` |
| Varios préstamos empatan | `¿Cuál préstamo? 🤝 Escribe el nombre completo de la persona:` y la lista |
| Fecha futura | `😕 La fecha no puede ser futura.` |
| No tienes bancos, billeteras, efectivo ni cajitas en pesos | `😕 No tienes una cuenta en pesos para mover el dinero 🏦.` |
| `@cuenta` que no existe o que no sirve (en dólares, una tarjeta, un CDT…) | `😕 No encontré la cuenta “@daviplata”.` |
| Fecha anterior al inicio del préstamo | `😕 El préstamo con Juan empezó el 01/10/2026.` |
| Un abono que supera lo que se debe | `😕 El abono supera lo que se debe ($ 1.040.000)` |
| Un abono a un préstamo saldado | `😕 El préstamo no tiene saldo pendiente` |
| Tasa de más del 50 % en un préstamo nuevo | `😕 Revisa la tasa: es mensual en porcentaje (máximo 50 %).` |

Ayuda de préstamos (`LOAN_HELP_TEXT`):

```text
Dime la persona y el monto 🤝, por ejemplo:
• juan me pagó 200k @nequi → abono de lo que te debe
• le pagué a mamá 300k → abono de lo que debes
• le presté 500k a juan → préstamo (nuevo o más)
• mamá me prestó 1M al 2% → te prestan (al 2 % mensual)
```

### 6.5 Confirmar, cancelar y deshacer

El bot **siempre** responde con un borrador (`loanDraftText`). Para `juan me pagó 200k @nequi`, con Juan debiendo
$ 1.040.000 ($ 40.000 de intereses):

```text
🤝 ¿Lo registro?
💵 Juan te abona: $ 200.000
🏦 Llega a Nequi
📅 hoy (23/12/2026)
🧮 $ 40.000 a intereses · $ 160.000 a capital
💰 Juan te quedaría debiendo $ 840.000

Prestar y abonar no son gasto ni ingreso: es una transferencia.

[✅ Registrar] [❌ Cancelar]
```

Para un préstamo nuevo (`le presté 500k a carlos`):

```text
🤝 ¿Lo registro?
🤝 Le prestas a Carlos: $ 500.000
🏦 Sale de Nequi
📅 hoy (23/12/2026)
📄 Préstamo nuevo: Sin interés, cuando se pueda
💰 Carlos te quedaría debiendo $ 500.000

Prestar y abonar no son gasto ni ingreso: es una transferencia.
```

Las líneas del borrador:

| Línea | Abono que recibes | Abono que haces | Prestas | Te prestan |
|---|---|---|---|---|
| Primera | `💵 Juan te abona: …` | `💵 Le abonas a Mamá: …` | `🤝 Le prestas a Carlos: …` (`Le prestas más a Juan` si ya existe) | `🤝 Hermano te presta: …` (`Mamá te presta más`) |
| 🏦 | `Llega a …` | `Sale de …` | `Sale de …` | `Llega a …` |
| 🧮 (solo abonos) | `… a intereses · … a capital` | igual | — | — |
| 📄 (solo préstamo nuevo) | — | — | `Préstamo nuevo: Sin interés, cuando se pueda` o `Préstamo nuevo: 2 % mensual sobre el saldo, cuando se pueda` | igual |
| 💰 | `Juan te quedaría debiendo …` | `Le quedarías debiendo a Mamá …` | `Carlos te quedaría debiendo …` | `Le quedarías debiendo a Hermano …` |

Si hay un aviso (la tasa que no cambia), va en una línea `⚠️ …` antes del texto final.

- **"✅ Registrar"**: registra con `createLoan` (nuevo), `lendMore` (prestar más) o `recordLoanPayment` (abono), que
  **vuelven a validar** todo (el préstamo, la cuenta, la fecha y que el abono no pase de lo que se debe). Telegram
  muestra *"Registrado ✅"* y el mensaje pasa a la confirmación (`loanRecordedText`) con **"↩️ Deshacer"**: el título
  es `✅ Abono registrado` (abonos) o `✅ Préstamo registrado` (prestar, prestar más o te prestan), los verbos van en
  pasado y la línea 💰 dice lo que se debe después:

```text
✅ Abono registrado
💵 Juan te abonó: $ 200.000
🏦 Llega a Nequi
📅 hoy (23/12/2026)
🧮 $ 40.000 a intereses · $ 160.000 a capital
💰 Juan te debe $ 840.000

[↩️ Deshacer]
```

- Si entre el borrador y el toque el movimiento dejó de ser posible (p. ej. registraste el abono desde la app), sale
  una alerta con el motivo (como `El abono supera lo que se debe (…)`) y no se registra nada.
- Con una **fecha pasada**, el reparto entre intereses y capital se calcula a esa fecha al registrar, así que puede
  diferir del borrador (que usa lo que se debe hoy); la confirmación muestra el que quedó.
- **"❌ Cancelar"**: *"Cancelado"* y el mensaje cambia a `❌ Listo, no guardé nada.`
- El borrador **vence a los 30 minutos** (*"Este borrador ya venció ⏰"*) y un **doble toque no registra dos veces**.
- **"↩️ Deshacer"** (Telegram muestra *"Eliminado ↩️"*):
  - Un **abono** o **prestar más**: borra ese movimiento (los intereses se recalculan). El mensaje cambia a
    `↩️ Movimiento eliminado` con el detalle tachado (sin la línea 💰).
  - Un **préstamo nuevo**: borra el **préstamo entero** (desaparece de Préstamos y la cuenta recupera el dinero). El
    mensaje cambia a `↩️ Préstamo eliminado`.
  - Si ya no existe: *"Ese movimiento ya no existe."* y se quitan los botones.
- **`/deshacer`** también deshace el movimiento de préstamo si fue lo último que registraste por chat (sección 7.2).
- En la app, el movimiento aparece en Movimientos como una transferencia con la nota "Abono de Juan", "Abono a Mamá",
  "Préstamo a Carlos", "Préstamo de Hermano", "Préstamo adicional a Juan" o "Préstamo adicional de Mamá", y en el
  detalle del préstamo (en "Abonos", si es un abono).

### 6.6 Ver tus préstamos: `/prestamos`

Muestra los préstamos **con saldo** (no archivados), separados en **"Te deben"** y **"Debes"** con su total
(`loansText`; ejemplo en la sección 8). Cada persona va con lo que debe hoy (y cuánto de eso son intereses), la tasa,
el **próximo** cobro o pago (la primera cuota sin pagar, o la fecha esperada) y `⚠️ Atrasado` si lo está. Al final,
un ejemplo para registrar un abono del primer préstamo de la lista, con el alias de la persona.

### 6.7 Trampas comunes

| Escribes | Pasa | Mejor |
|---|---|---|
| `pedro me pagó 50k` sin un préstamo activo con Pedro (o con un tipeo: `juam me pagó 10k`) | No se registra nada: `😕 No encontré un préstamo de “pedro” que te deba…` (el dinero que llega no se adivina) | Revisa con `/prestamos` cómo se llama la persona; si es un ingreso, `i pedro me pagó 50k` |
| `le pagué a juan perez 50k` (en *Debo* tienes "Juan", sin apellido) | "juan perez" no es Juan ("perez" no está en el nombre): no hay préstamo y, como es un pago que haces, se registra como **gasto** | Escribe la persona como está en la app (`le pagué a juan 50k`) o agrégale el apellido en la app |
| `le presté 500k a juan de la oficina` | "de" y "la" se ignoran pero no cierran el nombre: la persona es "juan oficina", que no es Juan → un préstamo **nuevo** a "Juan oficina" | Separa la descripción con `para` o `por` (`le presté 500k a juan para la oficina`) o no la escribas |
| `le presté 100k a juan al 3%` (Juan ya existe) | Presta más a Juan con su tasa de siempre y el aviso `⚠️ La tasa no cambia…` | Cambia la tasa en la app ("Editar condiciones") |
| `juan me pagó 200k 24/12` (hoy 23/12) | `24/12` sin año se lee como el año pasado → `😕 El préstamo con Juan empezó el …` | Escribe la fecha con año o una fecha pasada |

Si algo quedó mal: **"↩️ Deshacer"** y envíalo de nuevo.

---

## 7. Respuestas y botones

### 7.1 Confirmación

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
- **Gasto con tarjeta**: la línea 🏦 se cambia por la de la tarjeta, con sus últimos 4 dígitos si los tiene
  (`g 80k mercado @visa`):

```text
✅ Gasto registrado
💸 Gasto: $ 80.000
🏷️ Mercado
💳 Visa Oro •••• 4321
📅 hoy (15/12/2026)
📝 mercado
```

Los pagos de tarjeta y los préstamos tienen su propia confirmación y su botón **"↩️ Deshacer"** (secciones 5.5 y
6.5).

### 7.2 "↩️ Deshacer"

Borra ese movimiento (solo si fue creado por el chat y sigue existiendo, aunque lo hayas editado en la web). El
mensaje cambia a `↩️ Movimiento eliminado` con el detalle tachado y Telegram muestra *"Movimiento eliminado ↩️"*. Si
ya no existe: *"Ese movimiento ya no existe."* y se quitan los botones. No tiene límite de tiempo.

`/deshacer` hace lo mismo con lo **último** que creaste por chat (de cualquiera de tus chats vinculados): un
movimiento, un **pago de tarjeta** o un **movimiento de préstamo**; puedes repetirlo para ir hacia atrás. Un pago se
deshace con `↩️ Pago eliminado` (sección 5.5); un abono o prestar más, con `↩️ Movimiento eliminado`, y un préstamo
nuevo se borra entero con `↩️ Préstamo eliminado` (sección 6.5). Los intereses que causa la app no cuentan (no son
del chat). Si no hay: `No tienes movimientos registrados por chat para deshacer 🤷.`

### 7.3 "🏷️ Cambiar categoría"

Reemplaza los botones por tus categorías del mismo tipo (dos por fila, la actual marcada con `•`) y **"⬅️ Volver"**.
Al elegir una, el mensaje se actualiza con la nueva categoría, Telegram muestra *"Categoría: <nombre>"* y vuelven los
botones de deshacer y cambiar. Si la categoría ya no existe: alerta *"Esa categoría ya no existe"*.

### 7.4 Avisos

El movimiento se registra igual, con una línea `⚠️` al final:

```text
⚠️ No encontré la categoría “#zzz”; usé Otros gastos.
⚠️ No encontré la cuenta ni la tarjeta “@daviplata”; usé Nequi.
```

### 7.5 Mensajes de error

Textos exactos (en el chat, lo que está entre `<code>` se ve en monoespaciado). Los de los pagos de tarjeta están en
la sección 5.4 y los de los préstamos, en la 6.4.

| Cuándo | Respuesta |
|---|---|
| Sin monto reconocible (y sin IA, o la IA falló) | `No entendí el monto 🤔. Prueba con algo como 25000 almuerzo o ingreso 1,5M freelance.` + `Escribe /ayuda para ver más ejemplos.` |
| La IA dice que no es un movimiento | `Solo sé registrar gastos, ingresos, pagos de tarjeta y préstamos 🙂. Por ejemplo: pago tarjeta visa minimo o juan me pagó 200k. /ayuda tiene más ejemplos.` |
| Fecha imposible | `Esa fecha no existe 📅. Usa hoy, ayer, antier, 15/11 o 2026-11-15.` |
| No tienes cuentas donde registrar | `Aún no tienes cuentas 🏦. Crea al menos una en la app y vuelve a intentarlo.` |
| Chat sin vincular | `Este chat no está vinculado 🔒. Genera un código en la app (Configuración → Telegram) y envíame /vincular CODIGO.` |
| Botón tocado en un chat sin vincular | Alerta `Este chat no está vinculado 🔒` |
| Comando desconocido | `No conozco ese comando 🤔. Escribe /ayuda para ver lo que sé hacer.` |
| Foto, audio, sticker… | `Por ahora solo entiendo mensajes de texto 📝.` |
| Grupo o canal | `Solo funciono en chats privados 🔒.` |
| Botón viejo o desconocido | `Este botón ya no está disponible.` |
| Un botón de un movimiento (también de un préstamo) o pago que ya no existe | *"Ese movimiento ya no existe."* / *"Ese pago ya no existe."* (y se quitan los botones) |
| Error inesperado | `Uy, algo salió mal 😕. Intenta de nuevo en un momento.` (el detalle queda en el log del servidor) |

---

## 8. Comandos

Los catorce de `BOT_COMMANDS` aparecen en el menú "/" del chat con esta descripción. Los alias (`/g`, `/i`, `/help`,
`/start`) funcionan pero no salen en el menú.

| Comando | Descripción en el menú | Qué responde |
|---|---|---|
| `/gasto …` (alias `/g`) | Registrar un gasto: /gasto 25000 almuerzo | Igual que escribir el gasto (sección 4) |
| `/ingreso …` (alias `/i`) | Registrar un ingreso: /ingreso 6.667.000 salario | Igual que escribir el ingreso |
| `/deshacer` | Borrar el último movimiento registrado por chat | `↩️ Movimiento eliminado` (o `↩️ Pago eliminado` si lo último fue un pago de tarjeta, o `↩️ Préstamo eliminado` si fue un préstamo nuevo) con el detalle tachado |
| `/saldo` | Saldos de tus cuentas | `🏦 Tus saldos`: cuentas no archivadas agrupadas por entidad (subtotal si hay varias en COP), `Total COP` y `Total USD` si tienes cuentas en dólares |
| `/resumen` | Ingresos y gastos del mes | `📊 Resumen de <mes>`: ingresos, gastos, neto (🟢/🔴) y top 3 de gastos con porcentaje. Solo cuentas en COP |
| `/ultimos` | Últimos 5 movimientos | `🧾 Últimos movimientos`: los 5 más recientes de cualquier origen (`dd/mm · ±$ … · categoría · cuenta · nota`) |
| `/cuentas` | Cuentas que puedes usar con @ | Alias `@…` de cada cuenta (⭐ = predeterminada), incluidas las de tus tarjetas de crédito, y alias de las entidades |
| `/categorias` | Categorías que puedes usar con # | Alias `#…` de gastos e ingresos |
| `/tarjetas` | Deuda, cupo, corte y pago mínimo de tus tarjetas | `💳 Tus tarjetas` (abajo). Sin tarjetas: `Aún no tienes tarjetas 💳. Créalas en la app (Tarjetas).` |
| `/pagar …` | Pagar una tarjeta: /pagar visa minimo @nomina | Igual que `pago tarjeta …` (sección 5). Solo `/pagar`: la ayuda de pagos |
| `/prestamos` | Lo que te deben y lo que debes (préstamos) | `🤝 Tus préstamos` (abajo). Sin préstamos con saldo: `No tienes préstamos con saldo 🤝. Regístralos en la app (Préstamos) o escribe le presté 500k a juan.` |
| `/vincular CODIGO` | Vincular este chat: /vincular CODIGO | `¡Listo, <nombre>! ✅ Este chat quedó vinculado.` + ayuda (sección 3) |
| `/desvincular` | Desvincular este chat | `Listo, desvinculé este chat 👋. Puedes volver a vincularlo cuando quieras.` |
| `/ayuda` (alias `/help`) | Cómo usar el bot | La ayuda (abajo). Sin vincular: el saludo de `/start` |
| `/start` (y `/start CODIGO`) | — | Sin vincular: saludo con los 3 pasos para vincular; con código, vincula. Ya vinculado: `¡Hola, <nombre>! 👋 Este chat ya está vinculado.` + ayuda |

Ejemplo de `/cuentas` (con las cuentas y tarjetas de la sección 4):

```text
🏦 Cuentas para usar con @
⭐ = predeterminada (se usa si no indicas cuenta)

• @ahorros — Ahorros (Bancolombia)
• @nomina — Nómina (Bancolombia)
• @nequi — Nequi (Nequi) ⭐
• @efectivo — Efectivo
• @master_nu — Master Nu (Nu)
• @visa_oro — Visa Oro (Bancolombia)

También puedes usar la entidad: @bancolombia, @nequi, @nu.
```

Las dos últimas son las cuentas de deuda de las tarjetas de crédito. Las tarjetas de débito no salen aquí: se eligen
con `@` por su nombre, sus últimos 4 dígitos o su franquicia (sección 4.6).

Ejemplo de `/tarjetas` (`cardsText`). La línea *Diferido a cuotas* solo sale si la tarjeta tiene compras diferidas
(se registran en la app, ver la [guía de uso](USER_GUIDE.md#611-compras-a-cuotas)): es parte de lo que debes, pero
aún no entra en el extracto.

```text
💳 Tus tarjetas

💳 Visa Oro · Visa •••• 4321
Debes: $ 1.250.000
Diferido a cuotas: $ 400.000 (aún sin facturar)
Cupo disponible: $ 3.750.000 de $ 5.000.000
Próximo corte: 05/01/2027
Extracto del 05/12/2026: $ 800.000
Fecha límite: 20/12/2026
Pago mínimo: $ 80.000 (faltan $ 80.000)
🕒 Pendiente

💳 Master Nu · Mastercard
Debes: $ 300.000
Próximo corte: 12/01/2027
Extracto del 12/12/2026 (estimado): $ 300.000
Fecha límite: 27/12/2026
Pago mínimo: sin registrar (cópialo del extracto en la app)
🕒 Pendiente

Débito
• Débito Nómina (Visa •••• 1111) → Nómina · este mes $ 420.000

Deuda total: $ 1.550.000

Para pagar: pago tarjeta visa_oro minimo
```

- Cada tarjeta de **crédito** (no archivada) muestra lo que **debes** (o `Saldo a favor: …` si pagaste de más), el
  **cupo disponible** (si registraste el cupo), el **próximo corte** y, si el extracto que se paga hoy tiene saldo: su
  fecha y monto (con **"(estimado)"** si ese corte aún no se ha cerrado), la **fecha límite**, el **pago mínimo** y
  lo que falta para cubrirlo, y el **estado**: `🕒 Pendiente`, `◐ Pago parcial`, `🛡️ Mínimo cubierto`, `✅ Pagado`,
  `⚠️ Vencido` o `✅ Sin saldo por pagar`. Es el mismo extracto que muestra la app y el que pagaría
  `pago tarjeta … minimo`.
- Las de **débito** van al final, con la cuenta que debitan y lo gastado este mes con la tarjeta.
- Con más de una tarjeta de crédito aparece la **deuda total**. Al final, un ejemplo para pagar la primera.

Ejemplo de `/prestamos` (`loansText`, hoy 23/12/2026). Juan: $ 1.000.000 al 2 % desde el 01/10/2026, cuando se
pueda; Pedro: $ 200.000 sin interés con fecha esperada el 22/12/2026; Mamá: te prestó $ 900.000 sin interés en 3
cuotas, la primera el 22/12/2026:

```text
🤝 Tus préstamos

Te deben · $ 1.240.000
• Juan: $ 1.040.000 (incluye $ 40.000 de intereses) · 2 % mensual sobre el saldo
• Pedro: $ 200.000 · Sin interés
  Próximo: $ 200.000 (se espera) el 22/12/2026
  ⚠️ Atrasado

Debes · $ 900.000
• Mamá: $ 900.000 · Sin interés
  Próximo: $ 300.000 (cuota 1) el 22/12/2026
  ⚠️ Atrasado

Para registrar un abono: le pagué a mama 100k
```

- Solo salen los préstamos **con saldo** y no archivados (los saldados, dados por perdido o perdonados no). Primero
  **"Te deben"** y luego **"Debes"**, cada bloque con su total.
- Cada persona: lo que debe **hoy** (con los intereses ya causados; `incluye … de intereses` si hay intereses sin
  pagar) y la tasa (`Sin interés`, `2 % mensual sobre el saldo` o `… sobre el monto prestado`).
- **Próximo**: la primera cuota sin pagar (`cuota N`, aunque ya esté vencida) o, si se paga cuando se pueda, la fecha
  esperada por todo lo que se debe (`se espera`). Sin cuotas ni fecha esperada, no hay línea "Próximo".
- `⚠️ Atrasado`: hay una cuota vencida sin cubrir o pasó la fecha esperada.
- El ejemplo del final es un abono del **primer préstamo de la lista** de la app (ordenada por el nombre del préstamo:
  "Deuda con Mamá" va antes que "Préstamo a Juan"), con el alias de la persona: `juan me pagó 100k` si te debe,
  `le pagué a mama 100k` si le debes.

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
• @tarjeta paga con una tarjeta: por nombre, últimos 4 dígitos (@4321) o franquicia (@visa)
• Fechas: hoy, ayer, antier, 15/11, 15/11/2026 o 2026-11-15
• Montos: 25000, 25.000, 25k, 25 mil, 1,5M, 2 palos

Tarjetas
• pago tarjeta visa minimo @nomina → pago mínimo
• pago tarjeta 4321 total → total del extracto
• pago tarjeta visa deuda → toda la deuda
• pago tarjeta visa 200k → abono
Siempre te pido confirmar antes de pagar.

Préstamos
• juan me pagó 200k @nequi → abono de lo que te debe
• le pagué a mamá 300k → abono de lo que debes
• le presté 500k a juan → préstamo (nuevo o más)
• mamá me prestó 1M al 2% → te prestan
También te pido confirmar.

Comandos
/saldo · /resumen · /ultimos · /cuentas · /categorias · /tarjetas · /pagar · /prestamos · /deshacer
```

---

## 9. IA opcional (Claude)

### 9.1 Cuándo se usa

Solo si se cumplen **las dos** condiciones:

1. Hay `ANTHROPIC_API_KEY` configurada.
2. El parser **no encontró monto** (por ejemplo `ayer me gasté veinte lucas en el cine`, o `hola`).

Si el parser entiende el mensaje, la IA no interviene (es gratis y predecible). Tampoco interviene con fechas
imposibles, con los **pagos de tarjeta** ni con los **préstamos**: un mensaje que empieza como pago (`pago tarjeta …`)
o que trae un verbo de préstamo (`me pagó`, `le pagué`, `le presté`, `me prestó`…) lo atiende siempre el parser
(secciones 5 y 6), aunque le falte el monto (`ayer juan me devolvió veinte lucas` recibe la ayuda de préstamos). La IA
no interpreta pagos ni préstamos. Mientras Claude responde, el chat muestra "escribiendo…".

### 9.2 Qué se le envía a Claude

- Las instrucciones fijas del sistema (extraer un solo movimiento en español de Colombia: tipo, monto, fecha,
  categoría, cuenta, tarjeta y nota; "mil"/"lucas"/"k" = 1.000, "millón"/"palos" = 1.000.000). **No** son
  movimientos: pagar la factura de una tarjeta de crédito, **prestarle dinero a una persona, recibirlo prestado o
  abonar a un préstamo personal** (además de saludos y preguntas); en esos casos Claude responde que no es un
  movimiento.
- La **fecha de hoy** en Bogotá.
- Los **nombres** de tus categorías de gasto e ingreso y de tus cuentas (solo bancos, billeteras, efectivo y
  cajitas no archivadas; las cuentas de deuda de las tarjetas no van en esta lista).
- Tus **tarjetas** no archivadas: nombre, tipo (crédito o débito), franquicia y últimos 4 dígitos (p. ej.
  `Visa Oro: credit card, visa, last 4 digits 4321`), para que entienda "pagué con la visa" o "con la 4321".
- Los **nombres de las personas** con las que tienes préstamos no archivados (`loanPeople`, p. ej.
  `People with personal loans: ["Juan","Mamá"]`), para que reconozca que "mi mamá me hizo un préstamo de cien mil"
  no es un ingreso. Solo los nombres: ni montos ni saldos.
- **Tu mensaje**, recortado a 500 caracteres y sin `<` ni `>`.

**No** se envían saldos, deudas, cupos, lo que te deben o debes, montos de otros movimientos, tu nombre ni tu usuario.
La respuesta llega con **salida estructurada** (JSON validado contra un esquema). Si Claude propone una categoría,
cuenta o tarjeta que no existe, se descarta: la cuenta pasa a ser la predeterminada y la categoría se adivina por la
nota (o "Otros …").

Si Claude dice **con qué tarjeta** se pagó (`card`), el movimiento va a la cuenta de esa tarjeta (la suya si es de
débito, su cuenta de deuda si es de crédito), como con `@tarjeta`. Solo los gastos quedan marcados con la tarjeta.

### 9.3 El borrador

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
- Si la IA entendió una **tarjeta**, el borrador muestra la línea `💳 …` en lugar de la 🏦 y la guarda con el
  movimiento (el borrador lleva la tarjeta: `cardId`).
- **"❌ Cancelar"**: *"Cancelado"* y el mensaje cambia a `❌ Listo, no guardé nada.`
- El borrador **vence a los 30 minutos**. Después: *"Este borrador ya venció ⏰"* y el mensaje cambia a
  `⏰ Este borrador venció o ya se procesó. Envíame el movimiento de nuevo.` El cron diario borra los vencidos.

### 9.4 Modelo y costo

- Modelo por defecto: **`claude-haiku-5-5`** (rápido y barato), con `effort: "low"`.
- Para cambiarlo, define `ANTHROPIC_MODEL` en `.env` (local; reinicia `npm run bot:dev`) o en Vercel (redespliega).
  Debe aceptar salida estructurada y `effort` (Haiku 5.5, Sonnet 5.5, Opus 5.5 o posteriores, según `.env.example`).
- Costo: cada mensaje que llega a la IA es una llamada corta (instrucciones + tus nombres de categorías, cuentas,
  tarjetas y personas con préstamos + el mensaje). Con Haiku el costo por mensaje es muy bajo, y solo pagas por los
  mensajes que el parser no entiende. Precios vigentes: <https://platform.claude.com/docs/en/about-claude/pricing>. La
  clave se crea en <https://console.anthropic.com>.

### 9.5 Si falla

Ante cualquier problema (clave inválida, límite de uso, sin red, tiempo de espera de 20 s, respuesta inválida o
negativa del modelo) el bot responde como si no hubiera IA: `No entendí el monto 🤔…`. El detalle queda en el log del
servidor con el prefijo `[telegram-ai]`. Si Claude decide que el mensaje no es un movimiento (un saludo, una
pregunta, un pago de tarjeta escrito de otra forma, como "ya le pagué a la visa", o un préstamo escrito sin los verbos
de la sección 6, como "mi hermano me hizo un préstamo de cien mil", que sus instrucciones le piden no tomar como
movimiento): `Solo sé registrar gastos, ingresos, pagos de tarjeta y préstamos 🙂. Por ejemplo: pago tarjeta visa
minimo o juan me pagó 200k. /ayuda tiene más ejemplos.`

---

## 10. Recordatorios (CDTs, tarjetas y préstamos)

El cron diario (`/api/cron/daily`, `vercel.json` a las 11:00 UTC = **6:00 a. m. en Colombia**; en el plan Hobby de
Vercel puede llegar entre las 6:00 y las 6:59) envía tres tipos de recordatorio por Telegram. Sin
`TELEGRAM_BOT_TOKEN` no se envía nada. En local se prueba llamando el cron a mano
([DEPLOYMENT.md, sección 4.4](DEPLOYMENT.md#44-cron-diario-en-local-opcional)).

Orden del cron (`runDailyJobs` en `cron/daily.ts`; cada paso aislado: si uno falla, los demás siguen):
recurrentes → extractos de tarjetas → intereses de préstamos → recordatorios de CDT → de tarjetas → de préstamos →
limpieza.

### 10.1 CDTs

Envía un mensaje a **cada chat vinculado** de los usuarios que tengan CDTs **activos** (en cuentas no archivadas)
que:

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
bloqueaste el bot), se reintenta en la siguiente corrida.

### 10.2 Pagos de tarjetas

`sendCardReminders` (`notifications.ts`) avisa a los usuarios con Telegram vinculado, los recordatorios encendidos y
al menos una tarjeta de crédito no archivada. Mira el **último extracto cerrado** de cada tarjeta y decide con
`cardReminderKind` (`cards/domain/reminders.ts`):

- Solo si **falta cubrir el mínimo** (o el total, si no registraste el mínimo): estados *Pendiente*, *Pago parcial* o
  *Vencido*. Con el mínimo cubierto o el extracto pagado no llega nada.
- **Vence pronto**: desde **N días antes** de la fecha límite (N = 1, 2, **3 por defecto**, 5 o 7). Si el cron no
  corrió ese día, llega en la siguiente corrida antes de la fecha límite.
- **Vence hoy**: el mismo día de la fecha límite.
- **Vencido**: una sola vez después de la fecha límite (al día siguiente, o en la siguiente corrida), si sigue sin
  cubrir el mínimo.
- Como mucho **tres avisos por extracto** (uno de cada tipo).

Cada usuario recibe **un solo mensaje** con todas sus tarjetas (`cardReminderText`), en cada uno de sus chats
vinculados. Ejemplo (hoy 15/12/2026, con N = 3):

```text
🔔 Recordatorio de tarjetas

Vencen hoy
• Master Nu: total $ 300.000 (sin mínimo registrado)

Vencen pronto
• Visa Oro: mínimo $ 80.000 (total $ 800.000) · antes del 18/12/2026 (en 3 días)

⚠️ Vencidos sin cubrir el mínimo
• Amex Platino: mínimo $ 45.000 (total $ 450.000) · venció el 14/12/2026
El banco puede cobrar intereses de mora: paga al menos el mínimo cuanto antes.

Para pagar: pago tarjeta amex_platino minimo
O en la app: https://mi-proyecto.vercel.app/tarjetas
Cambia o apaga estos avisos en Configuración → Preferencias.
```

- Cada línea dice lo que **falta del mínimo** y del total del extracto (o solo el total, "sin mínimo registrado"); en
  "Vencen pronto", la fecha límite y cuántos días faltan ("mañana" si es un día). Solo aparecen los bloques que
  tengan tarjetas.
- El ejemplo para pagar usa la primera tarjeta del aviso (en el orden de tus tarjetas, por nombre): `… minimo` si
  tiene mínimo registrado y `… total` si no (el mínimo daría error). El enlace sale de `APP_URL`.
- **Se configuran o apagan** en **Configuración → Preferencias → "Recordatorios de tarjetas"**: en *"Avisarme"*
  eliges "1 día antes de la fecha límite", "2 días antes…", "3", "5" o "7", o **"No enviar recordatorios"**, y tocas
  **"Guardar"** (*"Recordatorios actualizados"* / *"Recordatorios apagados"*). Apagados, no llega ninguno (ni el del
  mismo día ni el de vencido). Si no tienes Telegram vinculado, la tarjeta lo recuerda: *"Vincula Telegram (pestaña
  Telegram) para recibirlos."*
- **Sin duplicados**: cada extracto se marca (`CardStatement.lastReminderOn`) antes de enviar, así que si Vercel
  repite la llamada no llega otro mensaje. Si no se pudo entregar a ninguno de tus chats, la marca se libera y se
  reintenta en la siguiente corrida.
- Antes de los recordatorios, el mismo cron **cierra los extractos** cuyo corte ya pasó (`closeDueStatements`), para
  que el extracto del último corte ya exista.

### 10.3 Cobros y pagos de préstamos

`sendLoanReminders` (`notifications.ts`) avisa a los usuarios con Telegram vinculado, los recordatorios de préstamos
encendidos (`User.loanReminderDays`) y al menos un préstamo no archivado. De cada préstamo **con saldo** (no
archivado; los saldados, dados por perdido o perdonados no avisan) saca sus fechas con `loanDueDates`
(`loans/domain/reminders.ts`):

- **Cuotas fijas**: la **próxima cuota** que aún no pasa (lo que falta de ella) y lo **vencido** (las cuotas atrasadas
  sin cubrir: la fecha de la más reciente, cuánto suman y cuántas son).
- **Cuando se pueda**: la **fecha esperada de pago**, por todo lo que se debe. **Sin fecha esperada no hay avisos**
  (los préstamos que se crean desde el chat no la tienen: pónsela en la app con "Editar condiciones").

Y decide con `loanReminderKind`:

- **Pronto**: desde **N días antes** de la fecha (N = 1, 2, **3 por defecto**, 5 o 7), una vez por fecha. Si el cron
  no corrió ese día, llega en la siguiente corrida antes de la fecha.
- **Hoy**: el mismo día de la fecha.
- **Atrasado**: **una vez por cada fecha vencida nueva**, desde el día siguiente (o en la siguiente corrida). No se
  repite cada día como el de los CDTs: la próxima cuota que se venza trae otro.
- **La próxima fecha manda**: si toca "Pronto" u "Hoy" y además hay algo vencido, el préstamo sale en ese bloque con
  la línea `⚠️ Además hay $ … atrasados (N cuota[s])`.
- Como mucho **un aviso por préstamo al día**.

Cada usuario recibe **un solo mensaje** con todos sus préstamos (`loanReminderText`), en cada uno de sus chats
vinculados. Ejemplo (hoy 23/12/2026, con N = 3; Tío Luis paga su cuota 2 hoy, Ana quedó de pagar el 25/12, la cuota
1 de Mamá y la fecha esperada de Pedro fueron ayer):

```text
🔔 Recordatorio de préstamos

Hoy
• Cobrar a Tío Luis: $ 250.000 (cuota 2)

Pronto
• Cobrar a Ana: $ 530.000 (fecha acordada) · el 25/12/2026 (en 2 días)

⚠️ Atrasados
• Pagar a Mamá: $ 300.000 (1 cuota) · venció el 22/12/2026
• Cobrar a Pedro: $ 200.000 · venció el 22/12/2026

Para registrar el abono: le pagué a mama 300000
O en la app: https://mi-proyecto.vercel.app/prestamos
Cambia o apaga estos avisos en Configuración → Preferencias.
```

- **"Cobrar a …"** si te deben; **"Pagar a …"** si debes. En "Hoy" y "Pronto", lo que falta de la cuota
  (`cuota N`) o todo lo que se debe (`fecha acordada`); en "Pronto", además, la fecha y cuántos días faltan ("mañana"
  si es uno). En "⚠️ Atrasados", lo vencido sin cubrir, cuántas cuotas (si son cuotas) y la fecha más reciente que
  venció. Solo aparecen los bloques que tengan préstamos.
- El ejemplo para registrar el abono usa el **primer préstamo del aviso** en el orden de tus préstamos (por el
  nombre del préstamo, no por bloque), con el alias de la persona: `juan_pablo me pagó 300000` si te debe,
  `le pagué a mama 300000` si le debes. El monto es el de la próxima cuota o fecha (o lo vencido, si no hay próxima).
  Se puede enviar tal cual al bot (sección 6). El enlace sale de `APP_URL`.
- **Se configuran o apagan** en **Configuración → Preferencias → "Recordatorios de préstamos"** (*"Te aviso por
  Telegram antes de cada cuota o fecha acordada de los préstamos: lo que te deben (para cobrar) y lo que debes (para
  pagar), y si se atrasan."*): en *"Avisarme"* eliges "1 día antes de cada cobro o pago", "2 días antes de cada cobro
  o pago", 3, 5 o 7, o **"No enviar recordatorios"**, y tocas **"Guardar"** (*"Recordatorios actualizados"* /
  *"Recordatorios apagados"*). Es independiente de la de tarjetas. Apagados, no llega ninguno. Si no tienes Telegram
  vinculado, la tarjeta lo recuerda: *"Vincula Telegram (pestaña Telegram) para recibirlos."*
- **Sin duplicados**: cada préstamo se marca (`LoanDetails.lastReminderOn`) **antes** de enviar, con una
  actualización condicional, así que si Vercel repite la llamada (o corren dos a la vez) no llega otro mensaje. Si no
  se pudo entregar a ninguno de tus chats, la marca vuelve a su valor anterior y se reintenta en la siguiente corrida.
- **Intereses**: antes de los recordatorios, el paso 3 del cron (`accrueDueLoanInterest` en `loans/service.ts`)
  registra en Movimientos los intereses de los periodos ya cerrados de todos los préstamos activos (`syncLoanInterest`:
  idempotente y recupera los días en que el cron no corrió). Cada préstamo va en su propia transacción: uno con error
  no frena a los demás (`loanInterest.data.errors` en la respuesta del cron).

---

## 11. Solución de problemas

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
| No llegan recordatorios de CDT | El cron no corrió, no hay chat vinculado, o ningún CDT vence hoy, en 3 días o está vencido | Revisa los logs del cron en Vercel; en local llámalo a mano (sección 10.1) |
| `@visa` usó otra tarjeta (o una cuenta) | Varias tarjetas con esa franquicia (gana la de crédito) o una cuenta que coincide mejor que la tarjeta | Usa los últimos 4 dígitos (`@4321`) o el nombre de la tarjeta (`@visa_oro`); la tabla de la sección 4.6 explica los puntajes |
| `@nomina` no marcó la tarjeta de débito "Débito Nómina" | La cuenta Nómina coincide mejor que la tarjeta y gana | `@1111` o `@debito` |
| Un movimiento con `@tarjeta` quedó sin 💳 | Era un ingreso (solo los gastos llevan tarjeta: el ingreso con una de crédito es una devolución), o la pista no encontró tarjeta y salió el aviso ⚠️ | Revisa el tipo y la pista; `/tarjetas` muestra tus tarjetas |
| `pago tarjeta …` responde "Dime qué pagar 💳…" | Falta el tipo (`minimo`, `total`, `deuda`) o el monto; o el monto es un número de 4 cifras (se lee como la tarjeta) | Agrega el tipo, o escribe el monto con marca: `2.000`, `$2000`, `2k` |
| No me deja pagar el mínimo ("Registra el pago mínimo del extracto…") | No copiaste el mínimo del extracto del banco, o el extracto es estimado (aún no se cierra) | En la app: Tarjetas → "Registrar extracto" con el mínimo; o paga con `total`, `deuda` o un abono |
| "El pago mínimo de este extracto ya está cubierto" / "El extracto ya está pagado" | Ya pagaste eso (desde el chat o la app) | `/tarjetas` muestra el estado; si quieres pagar más, usa `deuda` o un abono |
| "¿Cuál tarjeta? 💳…" | Tienes varias tarjetas de crédito y no dijiste cuál, o lo que escribiste no coincide con ninguna | Escribe el nombre o los últimos 4 dígitos: `pago tarjeta 4321 minimo` |
| "No encontré la cuenta “@…” para pagar desde ella." | La cuenta de origen no existe o no sirve para pagar (en dólares, una tarjeta, un CDT…) | Usa un banco, billetera, efectivo o cajita en pesos, o quita la `@` para usar la predeterminada |
| No me llegan recordatorios de tarjetas | Están apagados en Preferencias, no hay chat vinculado, el mínimo ya está cubierto, aún no es la ventana de N días, o ya se envió el aviso de ese extracto | Revisa Configuración → Preferencias → "Recordatorios de tarjetas" y `/tarjetas`; en local corre el cron a mano (sección 10.2) |
| El recordatorio dice "sin mínimo registrado" | El extracto no tiene el mínimo del banco | Regístralo en la app (Tarjetas → "Registrar extracto") |
| "😕 No encontré un préstamo de “juan” que te deba…" | No hay un préstamo activo con esa persona en *Me deben*: no existe, está archivado o dado por perdido, el nombre tiene un tipeo o escribiste una palabra que no está en el nombre (`juan perez`) | Mira en `/prestamos` cómo se llama la persona y escríbela así (o con su alias, `juan_pablo`); si era un ingreso, empieza con `i` |
| El borrador nombra a otra persona | La pista coincidió con otro nombre que contiene todas sus palabras (`pablo` → Juan Pablo) | "❌ Cancelar" y escribe el nombre completo como está en la app; revisa siempre la persona antes de "✅ Registrar" |
| `le presté … a juan` creó un préstamo **nuevo** en vez de prestar más | El de Juan está archivado o dado por perdido, el nombre no coincide (tipeo) o escribiste una palabra que no está en el nombre ("juan oficina") | "↩️ Deshacer" (borra el préstamo nuevo) y envíalo con el nombre como sale en `/prestamos` |
| "¿Cuál préstamo? 🤝 Escribe el nombre completo de la persona:" | Dos o más préstamos de ese lado coinciden igual (`jua` → Juan y Juan Pablo) | Escribe el nombre completo; si dos préstamos tienen exactamente la misma persona, cámbiale el nombre a uno en la app |
| "Dime la persona y el monto 🤝…" | Escribiste un verbo de préstamo sin persona (`le presté 500k`) o sin monto en cifras (`juan me pagó veinte lucas`) | Agrega lo que falta: `le presté 500k a juan`, `juan me pagó 20k` |
| "😕 No encontré la cuenta “@…”." en un préstamo | La cuenta no existe o no sirve (en dólares, una tarjeta, un CDT…) | Usa un banco, billetera, efectivo o cajita en pesos, o quita la `@` para usar la predeterminada |
| "😕 El préstamo con … empezó el …" | La fecha es anterior al préstamo; `24/12` sin año en el futuro se lee como el año pasado | Escribe una fecha posterior (o con año) |
| "😕 El abono supera lo que se debe (…)" / "El préstamo no tiene saldo pendiente" | El abono es más de lo que se debe hoy, o el préstamo ya está saldado | `/prestamos` muestra el saldo de cada persona |
| No me llegan recordatorios de préstamos | Están apagados en Preferencias, no hay chat vinculado, el préstamo no tiene cuotas ni fecha esperada (los del chat no la tienen), está saldado, archivado o cerrado, aún no es la ventana de N días, o ya se envió el aviso de esa fecha | Revisa Configuración → Preferencias → "Recordatorios de préstamos" y las condiciones del préstamo en la app; en local corre el cron a mano (sección 10.3) |

---

## 12. Sección técnica

### 12.1 Flujo de un mensaje

Diagrama de secuencia: [ARCHITECTURE.md, sección 6.4](ARCHITECTURE.md#64-mensaje-al-bot-de-telegram). En resumen:

1. Telegram hace `POST /api/telegram/webhook` (`src/app/api/telegram/webhook/route.ts`) con el encabezado
   `X-Telegram-Bot-Api-Secret-Token`. En local, `scripts/telegram-dev-polling.ts` pide las actualizaciones con long
   polling y las pasa al mismo bot.
2. `handleWebhookUpdate` (`bot.ts`, grammY) procesa la actualización. Middlewares en orden: errores → solo chats
   privados + busca el `TelegramLink` del chat → comandos sin vínculo (`/start`, `/ayuda`, `/help`, `/vincular`) →
   corte para chats sin vincular → comandos, botones (`callback_query`) y texto libre.
3. El texto libre (y `/gasto`, `/ingreso`) va a `handleEntry` (`bot.ts`). Primero `draftCardPaymentFromText`
   (`service.ts`) prueba si es un pago de tarjeta (`parseCardPayment`): si lo es, arma el borrador del pago con
   `paymentPreview`, `suggestedPaymentAmount` y `checkPayment` (o responde por qué no se puede) y ahí termina. `/pagar`
   va directo a esa función.
4. Si no es un pago, `draftLoanFromText` (`service.ts`) prueba si es un préstamo (`parseLoanMessage`): busca el
   préstamo con `matchLoan` (solo en el lado del verbo, sin los dados por perdido) y la cuenta con `matchAccount`,
   valida (fecha, cuenta, `checkLoanPayment`, tasa) y guarda el borrador (`TelegramDraft`), que `replyLoan` (`bot.ts`)
   muestra con "✅ Registrar" (o responde por qué no se puede, la ayuda o "¿Cuál préstamo?"). Un abono que haces sin
   préstamo que coincida devuelve `null` y sigue al paso 5; uno que recibes responde con un error (no se adivina).
5. Si no es un préstamo, `recordFromText` (`service.ts`): `parseEntry` (`parser.ts`) → `resolveAccount` (cuenta o
   tarjeta con `matchCard`/`scoreAccount`/`matchAccount`) y `matchCategory` (`matching.ts`) →
   `createTransaction(…, { cardId, source: "TELEGRAM" })`. Si no hay monto y hay clave, `extractEntryWithAi` (`ai.ts`,
   con `loanPeople` en el contexto) → `TelegramDraft`.
6. Al tocar "✅ Guardar", "✅ Pagar" o "✅ Registrar", `confirmDraft` borra el borrador y, según su `payload`, crea el
   movimiento, llama a `payCard` (`cards/statements.ts`) o, con `recordLoanDraft`, a `createLoan`, `lendMore` o
   `recordLoanPayment` (`loans/service.ts`), siempre con `source: "TELEGRAM"`. La confirmación del préstamo la arma
   `loanMovementOf` con el estado del préstamo después del movimiento.
7. Las respuestas se arman en `messages.ts` (funciones puras, HTML de Telegram).

Solo se piden a Telegram las actualizaciones `message` y `callback_query`. Datos de los botones (`callback_data`):

| Botón | `callback_data` | Acción |
|---|---|---|
| ↩️ Deshacer (movimiento) | `undo:<id>` | `undoTelegramTransaction` |
| 🏷️ Cambiar categoría | `cat:<id>` → `setcat:<id>:<categoría>` / `back:<id>` | `categoryChoicesFor`, `changeTelegramTransactionCategory` |
| ✅ Guardar / ✅ Pagar / ✅ Registrar | `draft:ok:<borrador>` | `confirmDraft` (movimiento, pago o préstamo) |
| ❌ Cancelar | `draft:no:<borrador>` | `cancelDraft` |
| ↩️ Deshacer (pago de tarjeta) | `undopay:<id>` | `undoTelegramCardPayment` |
| ↩️ Deshacer (préstamo) | `undoloan:<id>` | `undoTelegramLoanMovement` (borra el movimiento con `deleteTransaction`, o el préstamo nuevo con `deleteLoan`) |

`/deshacer` (`undoLastTelegramTransaction`) toma el último movimiento con `source = TELEGRAM` y prueba en este orden:
pago de tarjeta (si tiene `CardPayment`) → movimiento de préstamo (`undoTelegramLoanMovement`, si es una
transferencia hacia o desde la cuenta de un préstamo) → movimiento normal.

### 12.2 Seguridad

- **Webhook:** sin token o sin secreto configurados responde 503; si el encabezado no coincide con
  `TELEGRAM_WEBHOOK_SECRET` (comparación en tiempo constante, `safeEqual`) responde 401; JSON inválido, 400. Una vez
  autenticada, responde **200 siempre**, aunque el procesamiento falle, para que Telegram no reintente la misma
  actualización y duplique movimientos (el error queda en el log). La ruta es pública en el proxy: el secreto es la
  protección.
- **Solo chats privados y vinculados:** el `chatId` se resuelve a un usuario con `TelegramLink`; todas las consultas
  y escrituras van filtradas por ese `userId`. Los botones solo actúan sobre movimientos, pagos de tarjeta y
  movimientos de préstamo del usuario con origen `TELEGRAM`.
- **Códigos de vinculación:** 8 caracteres de un alfabeto sin ambigüedades (`randomInt` de `node:crypto`), un solo
  uso (borrado condicional dentro de una transacción: dos mensajes simultáneos no lo consumen dos veces), 10 minutos.
- **Salida:** todo texto del usuario pasa por `escapeHtml`; al usuario nunca se le muestran detalles técnicos.
- **IA:** nunca guarda sin confirmación; el mensaje va delimitado en `<message>` sin `<`/`>` (no puede cerrar la
  etiqueta), recortado a 500 caracteres; solo se aceptan nombres de categoría/cuenta/tarjeta que existen; la
  respuesta se valida con Zod (`aiEntrySchema`). De los préstamos solo recibe los nombres de las personas.
- **Pagos de tarjeta:** nunca se pagan sin "✅ Pagar"; el borrador se borra antes de pagar (un doble toque no paga dos
  veces) y `payCard` vuelve a validar todo (tarjeta y cuenta del usuario, cuenta en pesos, montos) dentro de una
  transacción de BD.
- **Préstamos:** nunca se registran sin "✅ Registrar"; el borrador se borra antes (un doble toque no registra dos
  veces) y `createLoan`, `lendMore` y `recordLoanPayment` vuelven a validar todo (préstamo y cuenta del usuario,
  fecha, que el abono no pase de lo que se debe) dentro de una transacción de BD.
- **Recordatorios de tarjetas y préstamos:** incluyen montos (y los nombres de las personas) porque van solo a los
  chats privados vinculados del dueño.
- **Token del bot:** solo en variables de entorno. Si se filtra, `/revoke` en BotFather.

### 12.3 Datos

| Tabla | Para qué | Campos clave |
|---|---|---|
| `TelegramLink` | Chat vinculado a un usuario | `chatId` (único), `userId`, `username`, `lastCdtReminderOn` (evita recordatorios duplicados), `createdAt` |
| `TelegramLinkCode` | Código de vinculación de un solo uso | `code` (PK), `userId`, `expiresAt` |
| `TelegramDraft` | Borrador pendiente de confirmar: un movimiento de la IA, un pago de tarjeta o un movimiento de préstamo | `id`, `userId`, `chatId`, `payload` (JSON), `createdAt` |

Las tres se borran en cascada con el usuario. El `payload` de `TelegramDraft` es uno de tres:

- **Movimiento** (`draftPayloadSchema`): `type`, `amount`, `date`, `accountId`, `categoryId`, `cardId` (solo gastos;
  los borradores anteriores a la Fase 18 no lo traen y queda `null`) y `note`.
- **Pago de tarjeta** (`cardPaymentDraftSchema`): `action: "CARD_PAYMENT"`, `cardId`, `kind` (`MINIMUM`,
  `STATEMENT_TOTAL`, `FULL_BALANCE` o `PARTIAL`), `amount` (solo en el abono; los demás se recalculan al confirmar),
  `fromAccountId` y `date`.
- **Préstamo** (`loanDraftSchema`): `action: "LOAN"` y `op`: `PAYMENT` (abono) o `MORE` (prestar o recibir más), con
  `loanId`, `amount`, `accountId` y `date`; o `NEW` (préstamo nuevo), con `direction` (`RECEIVABLE` = me deben,
  `PAYABLE` = debo), `counterparty` (máx. 60), `amount`, `accountId`, `date` y `monthlyRatePct`.

Los movimientos del bot son `Transaction` normales con `source = TELEGRAM` (con `cardId` si se pagó con tarjeta). Un
pago de tarjeta es una `TRANSFER` de la cuenta de origen a la cuenta de la tarjeta con su `CardPayment` (tipo y
extracto), también con `source = TELEGRAM`. Un movimiento de préstamo es una `TRANSFER` entre tu cuenta y la cuenta
del préstamo (`LOAN_RECEIVABLE` o `LOAN_PAYABLE`, con su `LoanDetails`), también con `source = TELEGRAM`; los
intereses los causa la app (`source = SYSTEM`) y `/deshacer` no los toca. Los recordatorios de tarjetas usan
`User.cardReminderDays` (días antes; `null` = apagados; 3 por defecto) y `CardStatement.lastReminderOn` (último día en
que se avisó ese extracto); los de préstamos, `User.loanReminderDays` (igual) y `LoanDetails.lastReminderOn` (último
día en que se avisó ese préstamo).
Constantes en `schemas.ts`: `LINK_CODE_LENGTH = 8`, `LINK_CODE_TTL_MINUTES = 10`, `DRAFT_TTL_MINUTES = 30`. El cron
(`cleanupTelegramData`) borra códigos y borradores vencidos.

### 12.4 Archivos

| Archivo | Contenido |
|---|---|
| `src/modules/telegram/parser.ts` | Intérprete determinista (puro): `parseEntry` (movimientos), `parseCardPayment` (pagos de tarjeta) y `parseLoanMessage` (préstamos: `LOAN_VERBS_ME`, `LOAN_VERBS_LE`, `LOAN_FILLERS`) |
| `src/modules/telegram/matching.ts` | Emparejamiento difuso de `#categoría`, `@cuenta`, tarjetas (`matchCard`, `scoreCard`, `cardAliases`) y préstamos (`matchLoan`, `MIN_LOAN_SCORE`), y `chatAlias` (puro) |
| `src/modules/telegram/messages.ts` | Textos del bot, `BOT_COMMANDS`, `HELP_TEXT`, `cardsText`, `cardPaymentDraftText`/`cardPaymentRecordedText`/`cardPaymentUndoneText`, `CARD_PAYMENT_HELP_TEXT`, `cardReminderText`, `loanDraftText`/`loanRecordedText`/`loanUndoneText`, `LOAN_HELP_TEXT`, `loansText` y `loanReminderText` (puros) |
| `src/modules/telegram/bot.ts` | Bot grammY: middlewares, comandos (`/tarjetas`, `/pagar`, `/prestamos`…), botones (`undopay:`, `undoloan:`…), `handleEntry`, `replyCardPayment`, `replyLoan` |
| `src/modules/telegram/service.ts` | Casos de uso: vincular, registrar (`resolveAccount`), borradores, pagar tarjetas (`draftCardPaymentFromText`, `confirmDraft`, `undoTelegramCardPayment`), préstamos (`draftLoanFromText`, `recordLoanDraft`, `loanMovementOf`, `undoTelegramLoanMovement`), deshacer, cambiar categoría, consultas (`getChatCards`, `getChatLoans`) |
| `src/modules/telegram/ai.ts` | Llamada a Claude (`messages.parse` + `zodOutputFormat`); el contexto lleva `loanPeople` |
| `src/modules/telegram/schemas.ts` | Esquemas Zod (`draftPayloadSchema`, `cardPaymentDraftSchema`, `loanDraftSchema`, `aiEntrySchema`…) y constantes de vencimiento |
| `src/modules/telegram/notifications.ts` | Recordatorios de CDT (`sendCdtReminders`), de tarjetas (`sendCardReminders`) y de préstamos (`sendLoanReminders`), y limpieza (cron) |
| `src/modules/telegram/queries.ts` · `actions.ts` | Datos y acciones de la pestaña de Configuración |
| `src/modules/telegram/setup.ts` | Validación del secreto y URL del webhook (puro) |
| `src/modules/telegram/components/telegram-settings-card.tsx` | Pestaña Configuración → Telegram |
| `src/modules/cards/statements.ts` | `payCard` (el pago, el mismo que usa la app) y `closeDueStatements` (cierre de extractos del cron) |
| `src/modules/cards/preview.ts` | `paymentPreview`: el extracto que paga un pago hoy y los montos sugeridos (puro) |
| `src/modules/cards/domain/statement.ts` | Estado del extracto, `suggestedPaymentAmount` y `checkPayment` (puro) |
| `src/modules/cards/domain/reminders.ts` | `cardReminderKind`, `CARD_REMINDER_DAY_OPTIONS`, `DEFAULT_CARD_REMINDER_DAYS` (puro) |
| `src/modules/cards/components/card-reminder-form.tsx` | Configuración → Preferencias → "Recordatorios de tarjetas" |
| `src/modules/loans/service.ts` | `createLoan`, `lendMore`, `recordLoanPayment` y `deleteLoan` (los mismos que usa la app) y `accrueDueLoanInterest` (intereses del cron) |
| `src/modules/loans/queries.ts` | `listLoans` (préstamos con saldo, próximo cobro o pago y estado) y `listLoanReminderCandidates` |
| `src/modules/loans/domain/loan.ts` | `checkLoanPayment`, `splitPayment` (reparto intereses / capital) y `MAX_MONTHLY_RATE_PCT` (puro) |
| `src/modules/loans/domain/reminders.ts` | `loanDueDates`, `loanReminderKind`, `LOAN_REMINDER_DAY_OPTIONS`, `DEFAULT_LOAN_REMINDER_DAYS` (puro) |
| `src/modules/loans/components/loan-reminder-form.tsx` | Configuración → Preferencias → "Recordatorios de préstamos" |
| `src/modules/cron/daily.ts` | Orden de las tareas del cron diario |
| `src/app/api/telegram/webhook/route.ts` | Webhook |
| `scripts/telegram-dev-polling.ts` · `scripts/telegram-set-webhook.ts` | `npm run bot:dev` · `npm run telegram:set-webhook` |

### 12.5 Cómo agregar un comando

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
6. Actualiza este documento (sección 8) y el [plan de pruebas](PLAN_DE_PRUEBAS.md#16-fase-12--telegram).

### 12.6 Pruebas

- **Unitarias** (`npm test`): `parser.test.ts`, `parser-defaults.test.ts`, `matching.test.ts`, `messages.test.ts`,
  `ai.test.ts` y `setup.test.ts`; de tarjetas, `parser-card-payment.test.ts` (sintaxis de los pagos),
  `matching-cards.test.ts` (`@tarjeta`: dígitos, nombre, franquicia y empate a favor de la de crédito),
  `messages-cards.test.ts` (`/tarjetas`, borrador y confirmación del pago, línea 💳, comandos y ayuda) y
  `card-reminders.test.ts` (texto del recordatorio de tarjetas). Las reglas de los avisos (`cardReminderKind`) se
  prueban en `src/modules/cards/domain/reminders.test.ts`. De préstamos: `parser-loans.test.ts` (los cuatro verbos,
  persona, cuenta, fecha y tasa; sin persona, sin monto, fecha imposible y lo que no es préstamo),
  `matching-loans.test.ts` (sin tildes, el exacto gana, empate, más palabras = otra persona, tipeos),
  `messages-loans.test.ts` (borradores, confirmación, deshacer, `/prestamos`, comando y ayuda) y
  `loan-reminders.test.ts` (texto del recordatorio); las reglas de los avisos (`loanDueDates`, `loanReminderKind`) en
  `src/modules/loans/domain/reminders.test.ts`. `ai.test.ts` revisa que el contexto lleve las personas.
- **Integración** (`npm run test:integration`, con base de datos): `src/modules/telegram/telegram-cards.int.test.ts`
  (`@tarjeta` al registrar, `/tarjetas`, pagar con borrador, confirmación, doble toque y deshacer, errores y elegir
  tarjeta), `src/modules/cards/cron.int.test.ts` (cierre de extractos y recordatorios de tarjetas: pronto, hoy y
  vencido, sin duplicar, reintento si falla el envío y apagados), `src/modules/telegram/telegram-loans.int.test.ts`
  (préstamo nuevo, prestar más con la tasa que no cambia, abono con deshacer, me prestan al 2 % con `/deshacer`, abono
  sin préstamo y errores, persona ambigua y `/prestamos`) y `src/modules/loans/loans-cron.int.test.ts` (intereses
  recuperados sin duplicar; recordatorios hoy, pronto y atrasado de cobro y de pago, saldado y lejano sin aviso,
  corrida repetida, fallo de envío, dos corridas a la vez y apagados).
- **Manuales** en el chat: casos TG-01 a TG-12 del [plan de pruebas de Telegram](PLAN_DE_PRUEBAS.md#16-fase-12--telegram),
  TAR-28 a TAR-33 del [plan de pruebas de tarjetas](PLAN_DE_PRUEBAS.md#18-fase-18--tarjetas) y PRE-24 a PRE-31 del
  [plan de pruebas de préstamos](PLAN_DE_PRUEBAS.md#19-fase-19--préstamos) (sin prueba con Telegram real en el
  desarrollo: la red de la empresa lo bloquea).
