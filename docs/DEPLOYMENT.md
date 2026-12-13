# Deployment Guide — Mis Finanzas

> Guía paso a paso para ejecutar la app en local (Mac) y desplegar en Vercel + Neon.
> Válida a partir del paso 0.5.5 (2026-12-13).

---

## Tabla de contenidos

1. [Requisitos previos (Mac)](#requisitos-previos-mac)
2. [Configuración local](#configuración-local)
3. [Verificación en el navegador](#verificación-en-el-navegador)
4. [Troubleshooting local](#troubleshooting-local)
5. [Despliegue a Vercel + Neon](#despliegue-a-vercel--neon) *(pendiente de validar)*

---

## Requisitos previos (Mac)

### 1. Verificar Node.js (v24 o superior)

Abre la Terminal y ejecuta:

```bash
node --version
npm --version
```

Si no tienes Node instalado o está en una versión anterior a 22:

#### Opción A: Con Homebrew (recomendado)

```bash
# Instalar Homebrew si no lo tienes
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Instalar Node 24 LTS
brew install node@24

# Verificar
node --version  # debe mostrar v24.x.x
npm --version   # debe mostrar v11.x.x (npm 11 viene con Node 24)
```

#### Opción B: Con fnm (node version manager)

```bash
brew install fnm

fnm install 24
fnm use 24

# Verifica que esté en el PATH
node --version
npm --version
```

### 2. Verificar Git

```bash
git --version  # debe ser ≥ 2.30
```

Si no lo tienes, instálalo con:

```bash
brew install git
```

### 3. Generar claves (necesarias para `.env`)

Abre la Terminal y ejecuta estos comandos para generar valores aleatorios seguros:

```bash
# SESSION_SECRET (32 bytes en base64)
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"

# ENCRYPTION_KEY (32 bytes en base64 — ¡cuidado: no cambiar después de activar 2FA!)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# CRON_SECRET (32 bytes en base64)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Guarda estos valores en un lugar seguro; los necesitarás en 5 minutos.

---

## Configuración local

### Paso 1: Clonar el repositorio

```bash
cd ~/Projects  # (o donde guardes tus proyectos)
git clone <URL-del-repo> my-personal-finance-app
cd my-personal-finance-app
```

### Paso 2: Instalar dependencias

```bash
npm install
```

> **Nota:** npm 11 (en Node 24) requiere aprobación para ciertos scripts de instalación.
> El archivo `package.json` ya tiene pre-aprobados: `prisma`, `@prisma/engines`, `esbuild`.
> Si los vuelves a instalar, usa `npm install-scripts approve <paquete>`.

### Paso 3: Configurar variables de entorno (`.env`)

Copia el archivo de ejemplo:

```bash
cp .env.example .env
```

Luego edita `.env` con un editor de texto (ej. VSCode, Sublime) y completa los valores:

```env
# Base de datos — ver "Paso 4: Base de datos local" abajo
DATABASE_URL="postgres://postgres:postgres@localhost:51214/template1?sslmode=disable"
SHADOW_DATABASE_URL="postgres://postgres:postgres@localhost:51215/template1?sslmode=disable"

# Claves de encriptación (genera nuevas con los comandos del paso anterior)
SESSION_SECRET="<pega-aquí-el-primer-valor>"
ENCRYPTION_KEY="<pega-aquí-el-segundo-valor>"
CRON_SECRET="<pega-aquí-el-tercer-valor>"

# App URL
APP_URL="http://localhost:3000"

# Telegram (opcional, déjalo en blanco por ahora)
TELEGRAM_BOT_TOKEN=""
TELEGRAM_WEBHOOK_SECRET=""

# Claude IA (opcional, déjalo en blanco por ahora)
ANTHROPIC_API_KEY=""
```

**Importante:** No compartir `.env` con nadie — contiene secretos. Git lo ignora automáticamente.

### Paso 4: Base de datos local

Tienes dos opciones: **Postgres local (recomendado para empezar)** o **Neon (dev branch)**.

#### Opción A: Postgres local con Prisma

Prisma `dev` levanta una BD local sin Docker. En una terminal nueva (que mantendrás abierta):

```bash
npm run db:dev
# Output: 
# PGLite server running at: http://localhost:51214
# Shadow database URL: postgres://postgres:postgres@localhost:51215/template1?sslmode=disable
```

Deja esta terminal abierta; es el servidor de BD.

En otra terminal, en la carpeta del proyecto:

```bash
# Aplica las migraciones
npm run db:migrate

# Verifica que la BD esté lista
npx prisma db push
```

#### Opción B: Rama de desarrollo de Neon

Si prefieres usar Neon (lo que usarás en producción), el equipo de Neon ofrece una "rama dev" para local:

1. Ve a [Neon Console](https://console.neon.tech)
2. Crea un proyecto y una "rama develop"
3. Copia la URL `pooled` en `.env` como `DATABASE_URL`
4. Para la shadow DB, crea una segunda rama (o usa `neon-shadow`) y pégala en `SHADOW_DATABASE_URL`

Luego sigue igual:

```bash
npm run db:migrate
npx prisma db push
```

### Paso 5: Crear usuario de prueba

```bash
npm run user:create -- \
  --username demo \
  --name "Demo User" \
  --disable-2fa
```

Cuando te pida contraseña, ingresa algo seguro (ej. `ClaveDePrueba123`). Anota la contraseña; la usarás en el navegador.

> **Nota:** `--disable-2fa` omite el 2FA en este usuario (útil para pruebas rápidas).
> Para un usuario de producción, omite ese flag.

### Paso 6: Iniciar el servidor de desarrollo

En la Terminal:

```bash
npm run dev
```

Output esperado:

```
  ▲ Next.js 16.5.1
  - Local:        http://localhost:3000
  - Environments: .env

✓ Ready in X.XXs
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador. Deberías ver el login.

---

## Verificación en el navegador

Recorre estos pasos para verificar que todo funciona. **No saltes ninguno** — los errores se anotan en `docs/DEVELOPMENT_PLAN.md`.

### Checklist de prueba

#### Autenticación
- [ ] **Pantalla de login** aparece limpia
- [ ] **Login incorrecto**: ingresa `demo` y contraseña falsa → Error "Usuario o contraseña incorrectos"
- [ ] **Login correcto**: ingresa `demo` y la contraseña que creaste → Redirige a `/resumen`

#### Navegación
- [ ] **Desktop** (1440×900 o más): barra lateral izquierda con enlaces (Resumen, Movimientos, Cuentas, Cajitas, Fondos)
- [ ] **Mobile** (375×667): barra inferior con pestañas (Resumen, Movimientos, Cajitas, "+Más") + botón flotante "+" rojo

#### Resumen temporal (Fase 0.5.5)
- [ ] Página `/resumen` carga: título "Hola, Demo User" + descripción con "Fase 9"
- [ ] Tarjetas de estadísticas: Ingresos del mes ($0), Gastos del mes ($0), Cuentas y efectivo, Cajitas, Fondos
- [ ] Grid de accesos rápidos: Movimientos, Cuentas, Cajitas, Fondos, Configuración

#### Cuentas
1. [ ] Ir a **Cuentas** (desde la navegación o desde Resumen)
2. [ ] Botón "Nueva cuenta" abre diálogo
3. [ ] Crear cuenta: nombre "Ahorros Bancolombia", tipo "Banco", saldo $2.500.000, fecha apertura hoy
4. [ ] La cuenta aparece en la lista con saldo correcto
5. [ ] Badge "Predeterminada" aparece al lado del nombre (porque es la única)
6. [ ] Crear segunda cuenta "Efectivo", tipo "Efectivo", saldo $500.000
7. [ ] Primera cuenta ya no tiene badge "Predeterminada" (porque ahora hay dos)
8. [ ] Editar la primera: cambiar saldo a $2.600.000 → guarda
9. [ ] Archivar la segunda → desaparece de la lista

#### Movimientos
1. [ ] Ir a **Movimientos**
2. [ ] Tabla está vacía (sin transacciones aún)
3. [ ] Botón "Registrar" (FAB rojo en móvil, o desde Resumen)
4. [ ] Crear **gasto**: cantidad $45.000, categoría "Restaurantes", cuenta "Ahorros", hoy, nota "Almuerzo"
5. [ ] [ ] Aparece en la tabla de Movimientos con icono y color rojo (gasto)
6. [ ] [ ] El saldo en Cuentas bajó a $2.555.000 (2.500.000 − 45.000)
7. [ ] Crear **ingreso**: cantidad $1.000.000, categoría "Salario", cuenta "Ahorros", hoy
8. [ ] [ ] Aparece en la tabla con color verde (ingreso)
9. [ ] [ ] El saldo en Cuentas subió a $3.555.000
10. [ ] **Filtros**:
    - [ ] Cambiar rango de fechas: "Últimos 30 días", "Este mes", "Personalizado" (rango picker)
    - [ ] Filtrar por tipo: solo "Gastos" → solo aparece almuerzo
    - [ ] Buscar: teclea "almuerzo" → solo aparece ese movimiento
    - [ ] Botón "Limpiar" borra todos los filtros
11. [ ] **Editar**: clickea en la fila del gasto de $45.000, edita a $48.500 y guarda
12. [ ] [ ] El movimiento se actualiza; saldo en Cuentas es ahora $3.551.500
13. [ ] **Exportar CSV**:
    - [ ] Botón "Descargar" en la barra de Movimientos
    - [ ] Se descarga un `.csv` con todas las transacciones (3 movimientos)
    - [ ] Abre el CSV en Excel / Sheets: debe tener BOM UTF-8 (Excel lo abre correctamente con `;`)

#### Cajitas
1. [ ] Ir a **Cajitas** (vacía)
2. [ ] Crear cajita: nombre "Viaje", saldo $1.000.000, E.A. 9,25%, apertura hoy
3. [ ] [ ] Aparece con tarjeta: saldo, estimado (similar al saldo hoy), E.A., sin meta
4. [ ] Cambiar E.A.: menú "⋯" → "Editar tasa" → 8,5% vigente desde mañana
5. [ ] [ ] Se debe ver saldo $1.000.000 + estimado (cálculo diario de 1 día al 9,25%)
6. [ ] Ir a detalle: clickea en la tarjeta
7. [ ] [ ] KPIs (saldo, estimado, tasa)
8. [ ] [ ] Gráfica de evolución (hoy: 1 punto; mañana si hay cambio de tasa habrá 2 segmentos)
9. [ ] [ ] Tabla de movimientos de la cajita (transferencia de apertura)
10. [ ] [ ] Tabla de tasas vigentes (dos filas: 9,25% desde hoy, 8,5% desde mañana)
11. [ ] Volver y registrar rendimiento: "+" → Registrar rendimiento → predillenado con estimado, cambiar a $1.500 → guardar
12. [ ] [ ] Movimiento `YIELD` aparece en la tabla de Movimientos de la cajita

#### Fondos
1. [ ] Ir a **Fondos** (vacía)
2. [ ] Crear fondo: nombre "FIC Horizonte 2050", perfil "Moderado", comisión 1,5%, apertura hoy, saldo inicial $1.000.000
3. [ ] [ ] Aparece con tarjeta: saldo, fecha del último extracto (hoy), E.A. (N/A hasta segundo extracto), sin rendimiento
4. [ ] Ir a detalle
5. [ ] [ ] KPIs (saldo, E.A. implícita, comisión)
6. [ ] [ ] Dos gráficas (una de saldo histórico, otra de E.A. implícita)
7. [ ] [ ] Tabla de extractos (un extracto de hoy con saldo 1.000.000, rendimiento $0)
8. [ ] [ ] Tabla de movimientos (aporte inicial de $1.000.000)
9. [ ] Crear segundo extracto: hoy mismo, saldo $1.012.000 (rendimiento +$12.000)
10. [ ] [ ] Movimiento `YIELD` aparece en la tabla de movimientos
11. [ ] [ ] E.A. implícita se calcula (aunque sea 0 días, debe mostrar algo)
12. [ ] Editar primer extracto: cambiar saldo a $1.010.000
13. [ ] [ ] Segundo extracto se recalcula automáticamente (ahora rendimiento es +$2.000)
14. [ ] Intentar crear extracto con fecha futura → rechazado con aviso

#### Modo responsivo
- [ ] En **móvil** (375×667):
  - [ ] Título de página aparece en el encabezado (ej. "Movimientos")
  - [ ] Tabla de Movimientos se convierte en lista (una fila por movimiento, compacta)
  - [ ] Tarjetas de Cuentas/Cajitas se apilan verticalmente
  - [ ] Formularios (crear cuenta, etc.) caben en pantalla sin scroll horizontal
  - [ ] Bottom nav accesible sin pulsar un botón

#### Páginas en construcción (Fase 0.5.5)
- [ ] Ir a `/cdts` → "Sección en construcción" (Fase 5), con enlace a Movimientos
- [ ] Ir a `/inversiones` → idem (Fase 7)
- [ ] Ir a `/tableros` → idem (Fase 10)
- [ ] Ir a `/configuracion` → idem (Fase 8)

#### (Opcional, si activas 2FA)
- [ ] Ir a Configuración → Seguridad → Activar 2FA
- [ ] Leer QR con Google Authenticator y agregar
- [ ] Ingresar código TOTP actual → aparecen 10 códigos de recuperación
- [ ] Copiar y guardar en lugar seguro
- [ ] Logout
- [ ] Login con usuario/contraseña → pantalla de 2FA
- [ ] Ingresar código TOTP actual → acceso otorgado
- [ ] Logout y login de nuevo, pero esta vez ingresa un código de recuperación (ej. `XXXX-XXXX`)
- [ ] Verificar que funciona

#### Modo oscuro (opcional)
- [ ] Si hay selector de tema en la pantalla, cambiar a oscuro
- [ ] Verificar que los colores se adapten (fondo oscuro, texto claro)

---

## Troubleshooting local

### Error: "Cannot find module '@/generated/prisma/client'"

**Causa:** El cliente de Prisma no se generó.

**Solución:**

```bash
npx prisma generate
npm run dev
```

---

### Error: "Port 3000 already in use"

**Causa:** Otra aplicación está usando el puerto.

**Solución:**

```bash
# Encuentra qué proceso está usando el puerto
lsof -i :3000

# Mata el proceso (reemplaza PID)
kill -9 <PID>

# Luego reinicia
npm run dev
```

O cambia el puerto:

```bash
PORT=3001 npm run dev
```

---

### Error: "PGLite server running..." pero la app no conecta a la BD

**Causa:** `DATABASE_URL` apunta a puerto incorrecto.

**Solución:**

En la terminal donde corre `npm run db:dev`, verifica qué puertos imprime (ej. 51214 para principal, 51215 para shadow).

Actualiza `.env`:

```env
DATABASE_URL="postgres://postgres:postgres@localhost:51214/template1?sslmode=disable"
SHADOW_DATABASE_URL="postgres://postgres:postgres@localhost:51215/template1?sslmode=disable"
```

Reinicia `npm run dev`.

---

### Error: "Migration failed" al ejecutar `npm run db:migrate`

**Causa:** Migraciones pendientes conflictivas o BD corrupta.

**Solución:**

Primero, verifica que el servidor de BD esté levantado (`npm run db:dev`).

Si sigue fallando, resetea local (⚠️ **borra los datos**):

```bash
npm run db:dev  # En otra terminal
npx prisma migrate reset  # En la terminal del proyecto
# Pulsa "y" cuando pida confirmación
```

Luego crea de nuevo el usuario de prueba:

```bash
npm run user:create -- --username demo --name "Demo" --disable-2fa
```

---

### Error: "fetch failed... self-signed certificate"

**Causa:** Proxy corporativo con certificado personalizado (raro en Mac con Homebrew).

**Solución:**

```bash
export NODE_OPTIONS=--use-system-ca
npm install
```

---

### Las transacciones no aparecen en la lista de Movimientos

**Causa:** Pueden estar en otra cuenta o filtradas por fecha.

**Verificación:**

1. En Movimientos, pulsa "Limpiar" (borra filtros)
2. Asegúrate de que rango de fechas incluya "hoy"
3. Verifica en Cuentas que el saldo de la cuenta cambió

Si sigue sin aparecer:

```bash
npx prisma studio  # Abre BD en navegador
# Busca tabla `Transaction`: ¿está ahí el registro?
```

---

### "Código TOTP inválido" en 2FA

**Causa:** Reloj del Mac desincronizado con servidor.

**Solución:**

```bash
# Verifica la hora del Mac
date

# Si está muy desfasada, sincroniza
# (Sistema → Ajustes → Fecha y Hora → Establecer automáticamente)
```

Los códigos TOTP tienen tolerancia de ±30 segundos.

---

## Despliegue a Vercel + Neon

> ⚠️ **Pendiente de validación** (Fase 16). Estos son los pasos planeados; pueden cambiar tras la prueba completa en local.

### Requisitos previos

- Cuenta en [GitHub](https://github.com)
- Cuenta en [Vercel](https://vercel.com)
- Cuenta en [Neon](https://neon.tech) (Vercel lo recomiendan)

### Paso 1: Subir a GitHub

```bash
git remote add origin https://github.com/tu-usuario/my-personal-finance-app.git
git branch -M main
git push -u origin main
```

### Paso 2: Crear proyecto en Vercel

1. Ve a [vercel.com](https://vercel.com) e inicia sesión
2. Botón "New Project"
3. Selecciona el repositorio `my-personal-finance-app`
4. Framework: **Next.js** (auto-detectado)
5. Node version: **24** (en "Build & Development Settings")

### Paso 3: Conectar Neon (BD)

1. En Vercel, en la pantalla del nuevo proyecto, ve a "Storage"
2. Clic en "Create Database" → Selecciona **Neon** → Autoriza
3. Vercel crea un proyecto en Neon y agrega `DATABASE_URL` automáticamente ✅
4. Para la shadow DB: en Neon Console, crea una rama segunda (ej. "shadow") y copia su URL como variable `SHADOW_DATABASE_URL`

Vercel te mostrará las variables creadas.

### Paso 4: Agregar variables de entorno

En Vercel → Ajustes (Settings) → Environment Variables:

```
SESSION_SECRET        → <el-valor-que-generaste>
ENCRYPTION_KEY        → <el-valor-que-generaste>
CRON_SECRET           → <el-valor-que-generaste>
APP_URL               → https://tu-dominio.vercel.app (o tu dominio personalizado)
TELEGRAM_BOT_TOKEN    → <si-tienes> o déjalo en blanco
TELEGRAM_WEBHOOK_SECRET → <si-tienes> o déjalo en blanco
ANTHROPIC_API_KEY     → <si-tienes> o déjalo en blanco
```

> **Importante:** Usa los **mismos valores** que en `.env` local (ej. `SESSION_SECRET`),
> especialmente `ENCRYPTION_KEY` (si cambias, los 2FA se rompen).

### Paso 5: Deploy inicial

Vercel despliega automáticamente al hacer push a `main`.

Puedes monitorear en [vercel.com/dashboard](https://vercel.com/dashboard) → tu proyecto → "Deployments".

La build ejecuta:

```bash
npm run vercel-build  # = prisma generate && prisma migrate deploy && next build
```

### Paso 6: Crear usuario de producción

Una vez que el deploy es verde, en tu máquina local:

```bash
export DATABASE_URL="<la-URL-pooled-de-Neon-desde-el-console>"
npm run user:create -- --username tu-usuario --name "Tu Nombre"
```

Cuando pida contraseña, ingresa algo seguro.

### Paso 7: Configurar webhook de Telegram (si usas bot)

Cuando el bot esté listo (Fase 12), ejecuta:

```bash
export DATABASE_URL="<URL-de-Neon>"
export TELEGRAM_BOT_TOKEN="<tu-token>"
export TELEGRAM_WEBHOOK_SECRET="<tu-secreto>"
export APP_URL="https://tu-dominio.vercel.app"
npm run telegram:set-webhook
```

### Paso 8: Verificar cron diario

Vercel ejecuta el cron en `/api/cron/daily` a la hora especificada en `vercel.json`.

Verifica en Vercel → proyecto → "Cron Jobs" que esté registrado.

---

## Resumen de comandos útiles

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo (puerto 3000) |
| `npm run build` | Build de producción |
| `npm run db:dev` | Postgres local (en otra terminal) |
| `npm run db:migrate` | Aplica migraciones |
| `npm run db:studio` | Prisma Studio (UI de BD en navegador) |
| `npm run user:create -- --username X --name "Y"` | Crear usuario interactivo |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Vitest (pruebas unitarias) |

---

## Notas finales

- **Backups:** Neon guarda backups automáticos en producción.
- **Seguridad:** Nunca compartir `.env` ni variables de Vercel; usar secretos seguros.
- **Logs:** En Vercel, ve a "Functions" para ver los logs del servidor; en local usa la consola de `npm run dev`.
- **Custom domain:** En Vercel → Ajustes → Dominio, agrega tu dominio personalizado.

---

**Válido desde:** paso 0.5.5 (2026-12-13)  
**Próxima revisión:** Después de Fase 16 (Despliegue real)
