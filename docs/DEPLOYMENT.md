# Guía de instalación y despliegue — Mis Finanzas

> Cómo ejecutar la app en tu computador (escrita para **macOS**) y, más adelante, publicarla en Vercel + Neon.
> Última revisión: 2026-12-13 (pasos 0.5.5 y 5.4 del [plan de desarrollo](DEVELOPMENT_PLAN.md)).

## Índice

1. [Qué necesitas instalar](#1-qué-necesitas-instalar)
2. [Preparar el proyecto](#2-preparar-el-proyecto)
3. [Base de datos local](#3-base-de-datos-local)
4. [Crear tu usuario y arrancar](#4-crear-tu-usuario-y-arrancar)
5. [Recorrido de prueba en el navegador](#5-recorrido-de-prueba-en-el-navegador)
6. [Uso diario (resumen de comandos)](#6-uso-diario-resumen-de-comandos)
7. [Problemas frecuentes](#7-problemas-frecuentes)
8. [Despliegue en Vercel + Neon (pendiente de validar)](#8-despliegue-en-vercel--neon-pendiente-de-validar)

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
openssl rand -base64 32   # → CRON_SECRET
```

Abre `.env` y pega los valores:

| Variable | Valor en local | Obligatoria |
|---|---|---|
| `DATABASE_URL` | La URL del Postgres local (sección 3) | Sí |
| `SHADOW_DATABASE_URL` | Solo si vas a **crear** migraciones (`npm run db:migrate`) | No |
| `SESSION_SECRET` | Secreto generado (mínimo 32 caracteres) | Sí |
| `ENCRYPTION_KEY` | Secreto generado (32 bytes en base64). **No lo cambies** después de activar 2FA | Sí |
| `APP_URL` | `http://localhost:3000` | Sí |
| `CRON_SECRET` | Secreto generado | Sí (se usará en la Fase 13) |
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
npm run user:create -- --username demo --disable-2fa      # quitar 2FA (perdiste el celular)
```

### 4.2 Arrancar la app

Con la base de datos corriendo (terminal 1):

```bash
npm run dev
```

Abre <http://localhost:3000>. Te lleva a `/login`; entra con el usuario que creaste y llegarás a `/resumen`.

---

## 5. Recorrido de prueba en el navegador

Marca cada punto; si algo falla, anota la pantalla, lo que hiciste y el mensaje de error (consola del
navegador o de la terminal de `npm run dev`).

**Acceso**
- [ ] Contraseña incorrecta → "Usuario o contraseña incorrectos".
- [ ] Contraseña correcta → `/resumen` (página temporal con tarjetas del mes y accesos rápidos).
- [ ] Sin sesión, abrir `http://localhost:3000/movimientos` redirige al login.
- [ ] "Cerrar sesión" (abajo en la barra lateral) vuelve al login.

**Navegación y tema**
- [ ] Computador: barra lateral oscura con todas las secciones y botón de tema claro/oscuro.
- [ ] Celular (o DevTools → modo responsive, ~390 px): barra inferior (Resumen, Movimientos, Cajitas, Más)
      y botón flotante **+** visible para registrar.
- [ ] Inversiones, Tableros y Configuración muestran "Sección en construcción" (no 404).

**Cuentas**
- [ ] "Nueva cuenta": crea una de banco con saldo inicial. La primera queda como **Predeterminada**.
- [ ] Crea una segunda (p. ej. Nequi). Edítala desde el menú **⋯**.
- [ ] "Cuadrar saldo" con un valor distinto crea un ajuste por la diferencia.

**Registrar y Movimientos**
- [ ] Botón "Registrar" (o **+** en el celular): registra un gasto y un ingreso; el saldo de la cuenta cambia.
- [ ] Registra una transferencia entre tus dos cuentas.
- [ ] En Movimientos: filtra por fecha ("Este mes"), tipo, cuenta y texto; "Limpiar" quita los filtros.
- [ ] Edita y elimina un movimiento.
- [ ] El botón **CSV** descarga el archivo y abre bien en Excel/Numbers (separador `;`, tildes correctas).

**Cajitas**
- [ ] "Nueva cajita" con tasa E.A. y fecha de apertura pasada → muestra un estimado de rendimientos > 0.
- [ ] Desde la tarjeta/detalle: editar, cambiar tasa, registrar rendimientos (pre-llenado con el estimado),
      "Agregar dinero" y "Retirar dinero".
- [ ] El detalle muestra gráfica, historial de tasas y movimientos.

**CDTs**
- [ ] "Nuevo CDT": al escribir monto, plazo y tasa, la vista previa muestra vencimiento, retención, intereses netos y total.
- [ ] Crea uno "Ya tengo el CDT" y otro "Sale de una cuenta" (el saldo de esa cuenta baja por el monto).
- [ ] Un CDT con fecha de apertura antigua (ya vencido) aparece como "Vencido — pendiente por liquidar" y con aviso arriba.
- [ ] "Editar" cambia plazo o monto y la tarjeta se actualiza; "Eliminar" lo borra y devuelve el dinero a la cuenta de origen.
- [ ] "Liquidar" un CDT vencido hacia una cajita: intereses y retención vienen pre-llenados; al cambiar los
      intereses, la retención se recalcula. El CDT pasa a "Liquidados" y el saldo de la cajita sube por el total.
- [ ] En Movimientos aparecen los intereses, la retención y el traslado de la liquidación.
- [ ] "Revertir" en Liquidados: el CDT vuelve a Activos y los saldos regresan.
- [ ] "Liquidar" con "Renovar al liquidar" activado: se abre el formulario del nuevo CDT con el dinero recibido;
      al guardarlo, el anterior muestra "Renovado en …". Si cierras sin renovar, usa "Renovar" en Liquidados.

**Fondos**
- [ ] "Nuevo fondo" con saldo o fondeado desde una cuenta.
- [ ] "Registrar extracto" con un saldo mayor → aparece el rendimiento (+) en el detalle y en Movimientos.
- [ ] Registra un segundo extracto, edita el primero y comprueba que el detalle se actualiza.

**Aún no se puede probar** (está en el plan):
- Activar 2FA: el backend y la pantalla de código del login existen, pero la página de Configuración llega
  en la **Fase 8**.
- Inversiones (Fase 7), Resumen completo (Fase 9), Tableros (Fase 10), bot de Telegram (Fase 12).

---

## 6. Uso diario (resumen de comandos)

| Comando | Qué hace |
|---|---|
| `npm run db:dev` | Levanta el Postgres local (déjalo abierto en otra terminal) |
| `npm run dev` | App en <http://localhost:3000> |
| `npm run db:deploy` | Aplica migraciones pendientes (tras un `git pull` que traiga migraciones nuevas) |
| `npm run db:studio` | Prisma Studio: ver y editar la BD en el navegador |
| `npm run user:create -- …` | Crear usuario / `--reset-password` / `--disable-2fa` |
| `npm run typecheck` · `npm run lint` · `npm test` | Calidad (tipos, lint, pruebas unitarias) |
| `npm run build` | Build de producción (lo mismo que hará Vercel) |

Después de un `git pull`: `npm install` (si cambió `package.json`) → `npm run db:deploy` → `npm run dev`.

---

## 7. Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Cannot find module '@/generated/prisma/...'` | No se generó el cliente de Prisma | `npx prisma generate` |
| Error de conexión a la BD (`ECONNREFUSED`) | La base local no está corriendo o cambió el puerto | `npm run db:dev`; revisa la URL con `npx prisma dev ls` y actualiza `.env` |
| Error que menciona `SESSION_SECRET` o `ENCRYPTION_KEY` | Falta la variable o tiene formato inválido | Genera de nuevo con `openssl rand -base64 32` y reinicia `npm run dev` |
| `Port 3000 is in use` | Otro proceso usa el puerto | `lsof -i :3000` y `kill <PID>`, o `npx next dev -p 3001` (y cambia `APP_URL`) |
| Error de tipos `PageProps<"/ruta">` al crear una página | Tipos de rutas desactualizados | `npx next typegen` |
| Demasiados intentos de login | Límite de 5 fallos por usuario en 15 min | Espera 15 minutos o `--reset-password` |
| Olvidé la contraseña / perdí el celular con 2FA | — | `npm run user:create -- --username X --reset-password` o `--disable-2fa` |
| Quiero empezar con la BD vacía | — | `npx prisma migrate reset` (**borra todos los datos**) y vuelve a crear el usuario |

---

## 8. Despliegue en Vercel + Neon (pendiente de validar)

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
6. **Usuario de producción**, desde tu Mac apuntando a Neon:
   ```bash
   DATABASE_URL="<url de Neon>" npm run user:create -- --username <tu-usuario> --name "<Tu nombre>"
   ```
7. **Activa 2FA** en producción (cuando exista la página de Configuración, Fase 8).
8. **Telegram y cron** (Fases 12 y 13): `npm run telegram:set-webhook` y el cron diario de `vercel.json`.

Neon guarda historial para restaurar la base (*point-in-time restore*) según tu plan.
