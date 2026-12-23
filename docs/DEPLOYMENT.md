# Guía de instalación y despliegue — Mis Finanzas

> Cómo ejecutar la app en tu computador (escrita para **macOS**) y, más adelante, publicarla en Vercel + Neon.
> Última revisión: 2026-12-23. Ver también la [arquitectura](ARCHITECTURE.md), el [plan de desarrollo](DEVELOPMENT_PLAN.md) y el [plan de pruebas](PLAN_DE_PRUEBAS.md).

## Índice

1. [Qué necesitas instalar](#1-qué-necesitas-instalar)
2. [Preparar el proyecto](#2-preparar-el-proyecto)
3. [Base de datos local](#3-base-de-datos-local)
4. [Crear tu usuario y arrancar](#4-crear-tu-usuario-y-arrancar)
5. [Uso diario (resumen de comandos)](#5-uso-diario-resumen-de-comandos)
6. [Problemas frecuentes](#6-problemas-frecuentes)
7. [Despliegue en Vercel + Neon (pendiente de validar)](#7-despliegue-en-vercel--neon-pendiente-de-validar)

---

## 1. Qué necesitas instalar

| Herramienta | Versión | Para qué |
|---|---|---|
| Git | cualquiera reciente | Clonar el repositorio |
| Node.js | **22 o superior** (recomendado **24**) | Ejecutar la app (`engines.node >= 22`) |
| npm | 11 (viene con Node 24) | Instalar dependencias y correr scripts |
| Navegador | Chrome, Safari o Firefox | Probar la app |

**No necesitas** Docker ni instalar PostgreSQL: Prisma trae un Postgres local (`npm run db:dev`).

### 1.1 Git

```bash
git --version
```

Si macOS ofrece instalar las *Command Line Tools*, acepta (incluyen Git). También: `xcode-select --install`.

### 1.2 Node.js 24 con fnm (recomendado)

[fnm](https://github.com/Schniz/fnm) permite tener varias versiones de Node. Con [Homebrew](https://brew.sh):

```bash
brew install fnm
echo 'eval "$(fnm env --use-on-cd --shell zsh)"' >> ~/.zshrc
source ~/.zshrc
fnm install 24
fnm default 24
node --version   # v24.x.x
npm --version    # 11.x.x
```

> Alternativa: instalador oficial de Node 24 LTS desde nodejs.org.

---

## 2. Preparar el proyecto

### 2.1 Clonar

Recomendado: una carpeta que **no** esté sincronizada con iCloud/OneDrive (`node_modules` y `.next` tienen
miles de archivos).

```bash
mkdir -p ~/Projects && cd ~/Projects
git clone https://github.com/MrEstebban/my-personal-finance-app.git
cd my-personal-finance-app
```

### 2.2 Instalar dependencias

```bash
npm install
```

Al final corre `prisma generate` automáticamente (`postinstall`) y crea el cliente de base de datos en
`src/generated/prisma`. Los scripts de instalación que npm 11 bloquea por defecto (`prisma`,
`@prisma/engines`, `esbuild`) ya están aprobados en `package.json → allowScripts`.

### 2.3 Variables de entorno (`.env`)

```bash
cp .env.example .env
```

Genera tres secretos (cada comando imprime uno distinto):

```bash
openssl rand -base64 32   # → SESSION_SECRET
openssl rand -base64 32   # → ENCRYPTION_KEY
openssl rand -hex 32      # → CRON_SECRET (solo letras y números: viaja en un encabezado HTTP)
```

Abre `.env` y pega los valores:

| Variable | Valor en local | Obligatoria |
|---|---|---|
| `DATABASE_URL` | La URL del Postgres local (sección 3) | Sí |
| `SHADOW_DATABASE_URL` | Solo si vas a **crear** migraciones (`npm run db:migrate`) | No |
| `SESSION_SECRET` | Secreto generado (mínimo 32 caracteres) | Sí |
| `ENCRYPTION_KEY` | Secreto generado (32 bytes en base64). **No lo cambies** después de activar 2FA | Sí |
| `APP_URL` | `http://localhost:3000` | Sí |
| `CRON_SECRET` | Secreto generado | Sí (protege el cron diario, sección 4.4) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Vacíos por ahora | No |
| `ANTHROPIC_API_KEY` | Vacío por ahora | No |

> `.env` está en `.gitignore`: nunca lo subas al repositorio.

---

## 3. Base de datos local

### Opción A (recomendada): Postgres local de Prisma

1. **Terminal 1** — levanta la base de datos y déjala abierta:

   ```bash
   npm run db:dev
   ```

   (Equivale a `prisma dev -n finance`; la primera vez descarga el motor.)

2. **Terminal 2** — mira las URLs de conexión:

   ```bash
   npx prisma dev ls
   ```

   Copia la URL **TCP** (`postgres://postgres:postgres@localhost:<puerto>/template1?sslmode=disable`) en
   `DATABASE_URL`. No uses la que empieza por `prisma+postgres://`. Los puertos pueden variar; normalmente la
   base principal es `51214` y la *shadow* el puerto siguiente (`51215`), que va en `SHADOW_DATABASE_URL`.

3. Aplica las migraciones existentes:

   ```bash
   npm run db:deploy
   ```

   Debe terminar con *All migrations have been successfully applied*.

Si reinicias el computador, vuelve a levantar la base con `npm run db:dev` (o `npx prisma dev start finance`).
Los datos se conservan entre reinicios.

### Opción B: una rama de desarrollo en Neon

1. Crea un proyecto gratis en [neon.tech](https://neon.tech) y una rama `dev`.
2. Copia su cadena de conexión (termina en `?sslmode=require`) en `DATABASE_URL`.
3. `npm run db:deploy`.

---

## 4. Crear tu usuario y arrancar

### 4.1 Crear el usuario

No hay registro público: el usuario se crea por script (también carga 10 entidades y 24 categorías
colombianas por defecto).

```bash
npm run user:create -- --username demo --name "Demo"
```

Te pide la contraseña (mínimo 10 caracteres) y su confirmación.

Otras opciones del mismo script (para usuarios que ya existen):

```bash
npm run user:create -- --username demo --reset-password   # cambiar contraseña olvidada
npm run user:create -- --username demo --disable-2fa      # quitar 2FA (perdiste el celular); cierra las sesiones
```

### 4.2 Arrancar la app

Con la base de datos corriendo (terminal 1):

```bash
npm run dev
```

Abre <http://localhost:3000>. Te lleva a `/login`; entra con el usuario que creaste y llegarás a `/resumen`.

Para probar la app paso a paso, sigue el [plan de pruebas](PLAN_DE_PRUEBAS.md).

### 4.3 Bot de Telegram en local (opcional)

1. En Telegram, abre **@BotFather** → `/newbot` → ponle nombre y usuario (por ejemplo `mis_finanzas_dev_bot`). Te da
   un **token**. Usa un bot **solo para pruebas**: el de producción tendrá un webhook registrado.
2. Pon el token en `.env`: `TELEGRAM_BOT_TOKEN="123456:ABC…"` (en local no hace falta `TELEGRAM_WEBHOOK_SECRET`).
3. Con la base de datos corriendo, en otra terminal:

   ```bash
   npm run bot:dev
   ```

   Debe decir `✓ @tu_bot escuchando (long polling)`. Escríbele `/start` en Telegram. `Ctrl+C` lo detiene.
4. Para usarlo con tus cuentas hay que **vincular el chat**: en la app, *Configuración → Telegram → Generar código* y
   toca "Abrir el bot y vincular" (o envíale `/vincular CODIGO`). El código sirve una vez y vence en 10 minutos.

Si dice que el bot tiene un webhook registrado, es que ese bot está conectado a una app publicada: usa otro bot de
pruebas (o `npm run bot:dev -- --force`, que quita el webhook y deja sin bot a esa app hasta volver a registrarlo).

### 4.4 Cron diario en local (opcional)

En Vercel corre solo todos los días a las 6:00 a. m. (hora de Colombia). En local no hay programador: se llama a mano
con la app corriendo (`npm run dev`) y el `CRON_SECRET` de tu `.env`:

```bash
source .env   # carga CRON_SECRET en la terminal
curl -s -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/daily
```

Hace, en orden: genera los movimientos **recurrentes** vencidos (repetirlo no duplica); **cierra los extractos de las
tarjetas de crédito** cuyo corte ya pasó (desde el día siguiente al corte, recupera los de hasta 93 días atrás y no toca
los que copiaste del banco); **causa los intereses de los préstamos** de los periodos ya cerrados (uno por préstamo y
periodo: repetirlo no duplica, y recupera los días en que no corrió); envía por Telegram los **recordatorios de CDTs**
que vencen hoy, en 3 días o ya vencieron, los **recordatorios de pago de tarjetas** (unos días antes de la fecha límite
—por defecto 3, se cambia en *Configuración → Preferencias*—, el mismo día y uno al vencer, si falta cubrir el mínimo) y
los **recordatorios de cobro y de pago de préstamos** (unos días antes de cada cuota o de la fecha acordada —por
defecto 3, también en *Preferencias*—, el mismo día y uno por cada fecha vencida sin cubrir), en todos los casos si hay
bot y chat vinculado; y **limpia** códigos de vinculación, borradores del bot y sesiones vencidas, y los intentos de
inicio de sesión de más de 90 días. Responde un JSON con lo que hizo en cada tarea (`recurring`, `statements`,
`loanInterest`, `cdtReminders`, `cardReminders`, `loanReminders`, `cleanup`). Sin el encabezado correcto responde 401;
sin `CRON_SECRET` configurado, 503.

---

## 5. Uso diario (resumen de comandos)

| Comando | Qué hace |
|---|---|
| `npm run db:dev` | Levanta el Postgres local (déjalo abierto en otra terminal) |
| `npm run dev` | App en <http://localhost:3000> |
| `npm run db:deploy` | Aplica migraciones pendientes (tras un `git pull` que traiga migraciones nuevas) y regenera el cliente de Prisma |
| `npm run db:studio` | Prisma Studio: ver y editar la BD en el navegador |
| `npm run user:create -- …` | Crear usuario / `--reset-password` / `--disable-2fa` |
| `npm run typecheck` · `npm run lint` · `npm test` | Calidad (tipos, lint sin advertencias, pruebas unitarias) |
| `npm run test:integration` | Pruebas de integración contra la base local (necesita `npm run db:dev`): CDTs, fondos, inversiones, tarjetas (extractos, pagos, cron, tableros y el bot con tarjetas) y préstamos (intereses, abonos, Movimientos, tableros, el bot y el cron con sus recordatorios). Crean un usuario temporal y lo borran; se niegan a correr contra una base que no sea local |
| `npm run test:e2e` | Prueba de humo en el navegador (Playwright): compila, levanta la app en el puerto 3210, inicia sesión con un usuario temporal, registra un gasto y revisa Movimientos, Resumen y Cuentas; crea una tarjeta de crédito, compra con ella, registra el extracto y paga el mínimo (`e2e/cards.spec.ts`); y presta dinero con interés, revisa el saldo y el patrimonio y registra un abono con su reparto (`e2e/loans.spec.ts`). La primera vez: `npx playwright install chromium`. Necesita `npm run db:dev` |
| `npm run format` · `npm run format:check` | Formatea todo el código con Prettier / solo revisa que esté formateado. Recomendado: extensión *Prettier* en VS Code con *Format on Save* (usa `.prettierrc.json`) |
| `npm run check` | Tipos, lint, formato, pruebas y `npm run build`, en orden (lo mismo que revisa la CI). Antes de hacer push |
| `npm run build` | Build de producción (lo mismo que hará Vercel) |
| `npm run bot:dev` | Bot de Telegram en local por long polling (sección 4.3) |
| `npm run telegram:set-webhook -- [--info | --delete | --url … | --drop-pending]` | Registra, consulta o quita el webhook del bot (producción) |
| `curl -H "Authorization: Bearer $CRON_SECRET" localhost:3000/api/cron/daily` | Corre el cron diario a mano (sección 4.4) |
| `npm run icons:favicon` | Regenera `src/app/favicon.ico` si cambia el ícono de la marca |

Después de un `git pull`: `npm install` (si cambió `package.json`) → `npm run db:deploy` → `npm run dev` (si ya estaba
corriendo, reinícialo). Por ejemplo, la Fase 18 (tarjetas) trae tres migraciones, `20261215213507_cards`,
`20261216202951_card_reminder_days` y `20261216214952_card_installments`, y la Fase 19 (préstamos) una,
`20261223201904_loans`: sin `db:deploy` la app da errores de base de datos porque faltan las tablas y columnas nuevas.
Todas solo agregan (no tocan tus datos); el detalle está en [DATA_MODEL.md, sección 14](DATA_MODEL.md#14-migraciones).

`db:deploy` también corre `prisma generate`: desde Prisma 7, `migrate deploy` y `migrate dev` ya no regeneran el
cliente (`src/generated/prisma`, que no se versiona), y con el cliente viejo las tablas nuevas no existen para la app.

**CI (GitHub Actions).** Cada `git push` a `main` (y cada pull request) corre `.github/workflows/ci.yml` en GitHub:
un trabajo con tipos, lint, formato, pruebas unitarias y build, y otro que levanta un Postgres vacío, aplica las migraciones y
corre las pruebas de integración y la de humo E2E. Se ve en la pestaña **Actions** del repositorio (también se puede
lanzar a mano con *Run workflow*); si la E2E falla, el reporte de Playwright queda como artefacto descargable por 7 días.
No usa ningún secreto tuyo: genera unos de prueba en cada corrida. Antes de hacer push, `npm run check` revisa lo mismo
que el primer trabajo.

---

## 6. Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Cannot find module '@/generated/prisma/...'` | No se generó el cliente de Prisma | `npx prisma generate` |
| `Cannot read properties of undefined (reading 'findMany')` (u otro método) en una tabla nueva, después de migrar | El cliente de Prisma es anterior a la migración (`prisma migrate deploy`/`dev` no lo regeneran) | `npx prisma generate` y reinicia `npm run dev` (`npm run db:deploy` ya lo hace) |
| Al **crear** una migración, `npm run db:migrate` se queda esperando una confirmación (advierte que la migración agrega más de un valor a un enum) | Prisma pide confirmar porque eso falla en PostgreSQL 11 o anterior (pasó con la de préstamos, paso 19.1) | Créala sin aplicarla con `npx prisma migrate dev --create-only --name <cambio>`, revisa el SQL y aplícala con `npm run db:deploy` |
| `npm install` falla en `prisma generate` con *self-signed certificate in certificate chain* | Una red (de empresa) que inspecciona HTTPS no deja descargar el motor de Prisma | Repite con `NODE_OPTIONS=--use-system-ca npm install` (usa los certificados del sistema), o instala desde otra red |
| `Server has closed the connection` con la app, el bot y un script abiertos a la vez | La base local de `prisma dev` acepta 10 conexiones en total | Cada proceso usa máximo 5 (`DATABASE_POOL_MAX`); cierra lo que no uses o baja ese valor en `.env` |
| `npm run test:e2e` falla con `EPERM … .next` | OneDrive bloquea archivos de `.next` (repo dentro de OneDrive) | Borra `.next` y repite, o mueve el repo fuera de OneDrive |
| `npm install` muestra advertencias `ERESOLVE overriding peer dependency` de `eslint` | `eslint-config-next` trae plugins (react, import, jsx-a11y) que aún declaran ESLint ≤ 9 | Se pueden ignorar: las reglas funcionan con ESLint 10 (verificado en el paso 15.1) |
| Error de conexión a la BD (`ECONNREFUSED`) | La base local no está corriendo o cambió el puerto | `npm run db:dev`; revisa la URL con `npx prisma dev ls` y actualiza `.env` |
| Error que menciona `SESSION_SECRET` o `ENCRYPTION_KEY` | Falta la variable o tiene formato inválido | Genera de nuevo con `openssl rand -base64 32` y reinicia `npm run dev` |
| `Port 3000 is in use` | Otro proceso usa el puerto | `lsof -i :3000` y `kill <PID>`, o `npx next dev -p 3001` (y cambia `APP_URL`) |
| Error de tipos `PageProps<"/ruta">` al crear una página | Tipos de rutas desactualizados | `npx next typegen` |
| "Demasiados intentos fallidos…" al entrar | Límite de 5 fallos por usuario (o 20 por IP) en 15 min | Espera 15 minutos (cambiar la contraseña con `--reset-password` no reinicia el contador) |
| Olvidé la contraseña / perdí el celular con 2FA | — | `npm run user:create -- --username X --reset-password` o `--disable-2fa` |
| Quiero empezar con la BD vacía | — | `npx prisma migrate reset` (**borra todos los datos**) y vuelve a crear el usuario |

---

## 7. Despliegue en Vercel + Neon (pendiente de validar)

> ⚠️ Plan de la **Fase 16**, aún no probado de punta a punta. Se actualizará al hacer el primer despliegue.

1. **Código en GitHub** (ya está en `origin`).
2. **Proyecto en Vercel:** *Add New → Project*, importa el repositorio (Next.js se detecta solo) y elige
   Node.js 24 en *Settings → General*.
3. **Base de datos:** en el proyecto de Vercel, *Storage → Create Database → Neon*. Vercel crea
   `DATABASE_URL` automáticamente. En producción no se necesita `SHADOW_DATABASE_URL`.
4. **Variables de entorno** (*Settings → Environment Variables*): `SESSION_SECRET`, `ENCRYPTION_KEY` y
   `CRON_SECRET` **nuevos** (no reutilices los de local), `APP_URL` = `https://<tu-proyecto>.vercel.app`; y
   opcionalmente `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`.
5. **Build:** Vercel ejecuta solo el script `vercel-build` de `package.json` (= `prisma generate && prisma migrate deploy && next build`;
   aplica las migraciones en cada despliegue).
   - **Al desplegar la Fase 18 (tarjetas)** se aplican tres migraciones nuevas, `20261215213507_cards`,
     `20261216202951_card_reminder_days` y `20261216214952_card_installments` (solo agregan tablas, enums y columnas;
     no tocan datos). **Al desplegar la Fase 19 (préstamos)** se aplica `20261223201904_loans` (dos valores nuevos de
     `AccountType`, dos enums, la columna `User.loanReminderDays` y las tablas `LoanDetails` y `LoanInterestCharge`;
     tampoco toca datos). Después del despliegue, confírmalo desde tu Mac apuntando a Neon:
     ```bash
     DATABASE_URL="<url de Neon>" npm run db:deploy
     ```
     Si el build ya las aplicó dice *No pending migrations to apply*; si no (el build falló al migrar, o desplegaste
     por fuera de `vercel-build`), las aplica en ese momento.
6. **Usuario de producción**, desde tu Mac apuntando a Neon:
   ```bash
   DATABASE_URL="<url de Neon>" npm run user:create -- --username <tu-usuario> --name "<Tu nombre>"
   ```
7. **Activa 2FA** en producción: *Configuración → Seguridad* (paso a paso en [SECURITY.md](SECURITY.md)). Guarda los
   códigos de recuperación fuera del celular.
8. **Telegram** (Fase 12): crea el bot de producción con @BotFather y pon en Vercel `TELEGRAM_BOT_TOKEN` y
   `TELEGRAM_WEBHOOK_SECRET` (`openssl rand -hex 32`). Luego, desde tu Mac, con **los mismos valores**:
   ```bash
   TELEGRAM_BOT_TOKEN="…" TELEGRAM_WEBHOOK_SECRET="…" APP_URL="https://<tu-proyecto>.vercel.app" npm run telegram:set-webhook
   ```
   Debe decir `✓ Webhook registrado` y publicar los comandos. `-- --info` muestra el estado (y el último error si
   Telegram no pudo entregar un mensaje); `-- --delete` lo quita.
9. **Cron** (Fase 13): `vercel.json` programa `/api/cron/daily` todos los días a las 11:00 UTC. Vercel lo registra solo
   al desplegar a producción (no corre en *previews*) y le envía el `CRON_SECRET` del proyecto. Ten en cuenta:
   - En el plan **Hobby** corre en algún momento entre las 11:00 y las 11:59 UTC (**6:00–6:59 a. m. en Colombia**).
   - Si cambias `CRON_SECRET` en Vercel, **vuelve a desplegar**: cada despliegue guarda la copia que tenía al construirse.
   - Para verlo: proyecto → *Observability* → *Schedules* → *Cron Jobs* → **View Logs** (cada corrida responde un JSON;
     un 401 es secreto distinto, un 500 es que alguna tarea falló y el log dice cuál). Ahí también se puede desactivar.
   - Para probarlo sin esperar: `curl -H "Authorization: Bearer <CRON_SECRET de Vercel>" https://<tu-proyecto>.vercel.app/api/cron/daily`.
     Repetirlo no duplica nada (ni movimientos recurrentes, ni extractos de tarjetas, ni intereses de préstamos, ni
     recordatorios de CDTs, de pago de tarjetas o de préstamos). Las tareas son las mismas de la sección 4.4.
10. **Instalar en el celular** (PWA): abre la URL de producción y, en **iPhone** (Safari): *Compartir → Agregar a
    inicio*; en **Android** (Chrome): menú ⋮ → *Instalar app*. Se abre como app, sin la barra del navegador, en
    Resumen. Necesita HTTPS, por eso no se puede instalar desde `http://<ip-de-tu-mac>:3000`.

Neon guarda historial para restaurar la base (*point-in-time restore*) según tu plan.
