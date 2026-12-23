# Seguridad de Mis Finanzas

> Qué protege la app, de quién, cómo, y qué hacer cuando algo sale mal (perder el celular, olvidar la contraseña, una
> filtración). Complementa la [arquitectura](ARCHITECTURE.md) (sección 9 y diagramas 6.3 a 6.5), la
> [guía de despliegue](DEPLOYMENT.md) y las decisiones D-3, D-12, D-24, D-25, D-26, D-27, D-31 y D-34 del
> [plan de desarrollo](DEVELOPMENT_PLAN.md). La fuente de verdad es el código: cada sección dice dónde mirar.
> Última revisión: 2026-12-23.

## Índice

1. [Alcance y modelo de amenazas](#1-alcance-y-modelo-de-amenazas)
2. [Autenticación](#2-autenticación)
3. [Verificación en dos pasos (TOTP)](#3-verificación-en-dos-pasos-totp)
4. [Recuperar el acceso](#4-recuperar-el-acceso)
5. [Secretos y variables de entorno](#5-secretos-y-variables-de-entorno)
6. [Autorización y aislamiento de datos](#6-autorización-y-aislamiento-de-datos)
7. [Entradas externas: Telegram, cron e IA](#7-entradas-externas-telegram-cron-e-ia)
8. [Encabezados HTTP y navegador](#8-encabezados-http-y-navegador)
9. [Datos y respaldos](#9-datos-y-respaldos)
10. [Recomendaciones operativas (checklist)](#10-recomendaciones-operativas-checklist)
11. [Reportar un problema de seguridad](#11-reportar-un-problema-de-seguridad)

---

## 1. Alcance y modelo de amenazas

### 1.1 Qué se protege

- **Tus datos financieros**: cuentas, saldos, movimientos, notas, CDTs, fondos, inversiones, recurrentes, tarjetas
  (deuda, cupo, extractos y pagos) y préstamos entre personas (con quién, cuánto, a qué tasa y los abonos). De una
  tarjeta **nunca** se guarda el número completo, el vencimiento, el CVV ni el PIN, y de la otra persona de un préstamo
  solo el nombre que escribas (sección 9.2).
- **El acceso**: que solo tú puedas entrar a la app web y usar el bot de Telegram.
- **La integridad**: que nadie pueda crear, cambiar o borrar movimientos en tu nombre.

Supuestos: un solo usuario, **sin registro público** (los usuarios se crean con `npm run user:create`), la app en
Vercel con HTTPS y la base de datos en Neon. El modelo de datos ya separa todo por `userId`, así que varios usuarios
tampoco verían los datos de los otros (sección 6).

### 1.2 Amenazas consideradas

| Amenaza | Mitigación | Dónde está |
|---|---|---|
| Alguien conoce tu contraseña | Segundo factor TOTP; los intentos quedan en Configuración → Seguridad | `modules/auth/totp.ts`, `actions.ts` |
| Fuerza bruta (contraseña o código 2FA) | 5 fallos por usuario o 20 por IP en 15 min; bcrypt costo 12 | `modules/auth/rate-limit.ts`, `password.ts` |
| Averiguar qué usuarios existen | Mismo mensaje de error y hash de relleno (mismo tiempo de respuesta) | `modules/auth/password.ts`, `actions.ts` |
| Robo de la cookie de sesión | `httpOnly`, `Secure`, `SameSite=Lax`; vence; revocable desde Sesiones activas | `modules/auth/session.ts` |
| Filtración de la base de datos | Contraseñas con bcrypt, tokens y códigos con SHA-256, secreto TOTP cifrado (AES-256-GCM) | `lib/crypto.ts`, `prisma/schema.prisma` |
| Entrar a páginas o acciones sin sesión | `proxy.ts` → `requireUser()` → filtro por `userId` | `proxy.ts`, `modules/auth/session.ts`, `lib/action.ts` |
| CSRF (otro sitio envía formularios) | Server Actions solo por POST, Next.js compara `Origin` con `Host`; `SameSite=Lax` | Next.js, `next.config.ts` |
| XSS (inyectar scripts) | React escapa todo (no hay `dangerouslySetInnerHTML`); CSP de respaldo (ver 1.4) | `next.config.ts` |
| Clickjacking (la app dentro de un iframe) | `frame-ancestors 'none'` y `X-Frame-Options: DENY` | `next.config.ts` |
| Filtración de datos de tus tarjetas | No existen campos para el número completo, el vencimiento, el CVV ni el PIN; solo últimos 4 dígitos opcionales | `prisma/schema.prisma` (`Card`), `modules/cards/schemas.ts` |
| Filtración de datos de las personas a quienes prestas o que te prestan | De la otra persona solo se guarda un nombre en texto libre (sin documento, teléfono ni dirección) | `prisma/schema.prisma` (`LoanDetails`), `modules/loans/schemas.ts` |
| Alguien le escribe a tu bot | Solo chats privados **vinculados** con un código de un solo uso de 10 minutos | `modules/telegram/bot.ts`, `service.ts` |
| Un pago de tarjeta desde el chat sin querer | Siempre un **borrador** con "✅ Pagar" / "❌ Cancelar" y después "↩️ Deshacer" | `modules/telegram/service.ts`, `bot.ts` |
| Un préstamo o un abono desde el chat sin querer (o a la persona equivocada) | Siempre un **borrador** con "✅ Registrar" / "❌ Cancelar" que muestra la persona, la cuenta y el reparto; si dos préstamos coinciden, el bot pide el nombre completo; después "↩️ Deshacer" | `modules/telegram/service.ts`, `matching.ts`, `bot.ts` |
| Alguien llama al webhook de Telegram | Secreto en `X-Telegram-Bot-Api-Secret-Token`, comparado en tiempo constante | `app/api/telegram/webhook/route.ts` |
| Alguien llama al cron | `Bearer CRON_SECRET` (503 sin secreto, 401 si no coincide); tareas idempotentes | `app/api/cron/daily/route.ts` |
| Instrucciones maliciosas a la IA | Texto delimitado, salida validada y **nunca se guarda sin confirmar** | `modules/telegram/ai.ts` |
| Fórmulas maliciosas en el CSV (Excel) | Prefijo `'` si la celda empieza por `=`, `+`, `-` o `@` (salvo números) | `app/(app)/movimientos/exportar/route.ts` |
| Pruebas automáticas que borran datos reales | Integración y E2E se niegan a correr contra una base que no sea local | `test/local-db.ts`, `scripts/e2e-user.ts` |

Las rutas son relativas a `src/` (salvo `prisma/` y `scripts/`).

### 1.3 Fuera de alcance

- **Tu computador comprometido** (malware, alguien que copie tu `.env`): quien tenga `DATABASE_URL` tiene todo.
- **Tus cuentas de Vercel, Neon, GitHub, Telegram o Anthropic**: quien entre ahí puede leer variables, la base o el
  código, o cambiar el despliegue. Protégelas con su propia verificación en dos pasos.
- **Tu celular desbloqueado** en manos de otra persona (app autenticadora, Telegram y la PWA con sesión abierta).
- **Dependencias maliciosas** (cadena de suministro): se mitiga en parte con `package-lock.json` y la lista
  `allowScripts` de `package.json`, pero no se audita cada paquete.
- **Ataques de denegación de servicio a gran escala**: quedan en manos de Vercel.

### 1.4 Limitaciones conocidas

Son decisiones o huecos conocidos, aceptados para una app personal:

- **Los datos financieros no están cifrados a nivel de aplicación**: quien lea la base los ve (sección 9).
- **La CSP permite scripts en línea** (`'unsafe-inline'`), así que es una segunda línea de defensa débil contra XSS;
  la primera es que React escapa todo lo que se muestra (sección 8).
- **Bloqueo por usuario**: quien conozca tu usuario puede fallar 5 veces y dejarte sin entrar durante 15 minutos.
- **Telegram no cifra de extremo a extremo los chats con bots**: lo que el bot responde (saldos, resúmenes, deudas,
  préstamos y recordatorios de tarjetas y de préstamos) pasa por los servidores de Telegram (secciones 7.2, 7.5 y 7.6).

---

## 2. Autenticación

Flujo completo (con diagrama) en [ARCHITECTURE.md, 6.3](ARCHITECTURE.md#63-iniciar-sesión-con-2fa).

### 2.1 Usuarios

- No hay registro: `scripts/create-user.ts` es la única forma de crear usuarios (sección 4).
- El usuario se guarda en minúsculas y el login no distingue mayúsculas (`DEMO` = `demo`).

### 2.2 Contraseñas

| Aspecto | Valor | Dónde |
|---|---|---|
| Algoritmo | bcrypt (`bcryptjs`), **costo 12** | `modules/auth/password.ts` |
| Longitud mínima | **10 caracteres** al crearla o cambiarla (en el login solo se exige que no esté vacía) | `modules/auth/schemas.ts` |
| Usuario inexistente | Se compara igual contra un **hash de relleno** y se responde "Usuario o contraseña incorrectos" | `password.ts`, `actions.ts` |
| Cambio desde la app | Pide la contraseña actual; al guardar **cierra las demás sesiones** | `changePasswordAction` |
| Cambio por script | `--reset-password`: **cierra todas** las sesiones | `scripts/create-user.ts` |

En Configuración → Seguridad → "Cambiar contraseña": "Contraseña actual", "Nueva contraseña" (pista: "Mínimo 10
caracteres. Una frase larga es más segura.") y "Confirmar nueva contraseña". Si la actual no coincide: "La contraseña
actual no es correcta"; si sale bien: "Contraseña actualizada. Se cerraron tus otras sesiones."

### 2.3 Sesiones

| Aspecto | Valor |
|---|---|
| Cookie | `fin_session`: `httpOnly`, `SameSite=Lax`, `path=/`, `Secure` en producción (`NODE_ENV=production`) |
| Contenido | Token aleatorio de 32 bytes (`randomBytes`, base64url) |
| En la base | Solo el **SHA-256** del token (`Session.tokenHash`), más IP, navegador (300 caracteres máx.) y fechas |
| Duración | 14 días (`SESSION_TTL_DAYS`) |
| Extensión | En la base: si pasó más de 1 hora desde `lastSeenAt`, `expiresAt` pasa a "ahora + 14 días". En el navegador: `proxy.ts` vuelve a escribir la cookie con vencimiento "ahora + 14 días" en cada navegación `GET` (`session-cookie.ts`) |
| Validación | En cada request `requireUser()` busca el hash en la base y revisa que no esté vencida |

**Expiración deslizante**: la sesión vence a los **14 días sin usarla**, no a los 14 días del login. Las Server Actions
(`POST`) no renuevan la cookie, para que "Cerrar sesión" (que la borra en un `POST`) no la reviva; y aunque una cookie
siga en el navegador, la que manda es la base: una sesión cerrada o vencida allí no entra. *(Hasta el 2026-12-15 la
cookie no se renovaba y la sesión duraba 14 días desde el login.)*

Formas de cerrar sesiones:

| Cómo | Qué cierra |
|---|---|
| "Cerrar sesión" (escritorio) o "Más → Salir" (celular) | La sesión actual (borra la fila y la cookie) |
| Configuración → Seguridad → "Sesiones activas" → "Cerrar" | Esa sesión ("¿Cerrar esta sesión?"); la actual no tiene botón |
| Cambiar la contraseña en la app | Todas menos la actual |
| `npm run user:create -- --username <u> --reset-password` | Todas |
| Cron diario | Borra de la base las ya vencidas |

No hay un botón de "cerrar todas las demás": para eso, cambia la contraseña.

### 2.4 Login en dos pasos

1. `/login` ("Usuario", "Contraseña", "Entrar") llama a `loginAction`: revisa el bloqueo, verifica la contraseña.
2. Sin 2FA: crea la sesión y lleva a `/resumen`.
3. Con 2FA: **no crea sesión todavía**. Escribe la cookie `fin_preauth` con el valor `userId|vencimiento` firmado con
   HMAC-SHA256 (`SESSION_SECRET`), mismos atributos que `fin_session`, válida **5 minutos**, y lleva a `/login/2fa`.
4. `/login/2fa` acepta el código TOTP o un código de recuperación (`verifyTwoFactorAction`). Si la cookie falta, está
   alterada o venció, vuelve a `/login` con "Tu verificación expiró. Ingresa de nuevo."
5. Con el código correcto: borra `fin_preauth`, crea la sesión y lleva a `/resumen`.

Nota: llegar a `/login/2fa` confirma que la contraseña era correcta; por eso el segundo paso también cuenta para el
límite de intentos.

### 2.5 Límite de intentos

Implementado en `src/modules/auth/rate-limit.ts` y persistido en la tabla `LoginAttempt` (en Vercel cada request puede
caer en una instancia distinta, así que un contador en memoria no serviría).

| Regla | Umbral |
|---|---|
| Por usuario | **5 fallos** en los últimos **15 minutos**, contando solo los posteriores al último login exitoso de esa ventana |
| Por IP | **20 fallos** desde esa IP en los últimos **15 minutos** (un login exitoso no los reinicia) |

- Cuenta como fallo una contraseña incorrecta (también para usuarios que no existen) y un código 2FA o de recuperación
  inválido.
- Bloqueado, responde "Demasiados intentos fallidos. Espera 15 minutos e intenta de nuevo." **incluso con la
  contraseña correcta**. Esos intentos bloqueados no se registran, así que la ventana se libera sola cuando el fallo más
  viejo cumple 15 minutos.
- `--reset-password` no reinicia el contador: hay que esperar.
- La IP sale del primer valor de `x-forwarded-for` (o `x-real-ip`). En Vercel ese encabezado lo pone la plataforma; si
  la app corriera detrás de otro proxy, habría que revisarlo.

### 2.6 Auditoría

- Cada intento (usuario, IP, éxito o fallo, fecha) queda en `LoginAttempt` **90 días**; luego lo borra el cron
  (`modules/auth/cleanup.ts`).
- Configuración → Seguridad → "Intentos de inicio de sesión" muestra los **10 más recientes** con tu usuario ("Si ves
  fallos que no hiciste tú, cambia la contraseña.").
- "Sesiones activas" muestra navegador y sistema, IP y "última actividad" (se actualiza como mucho una vez por hora).

---

## 3. Verificación en dos pasos (TOTP)

### 3.1 Apps compatibles

Cualquier app TOTP estándar (6 dígitos cada 30 segundos): la UI menciona Google Authenticator, Authy y 1Password;
también sirven Microsoft Authenticator, Bitwarden y similares. La cuenta aparece como **Mis Finanzas** con tu usuario.

Si tu app tiene copia de seguridad o sincronización, actívala: así un celular nuevo recupera los códigos sin pasar por
la sección 4.

### 3.2 Activarla desde la app

1. Entra a **Configuración** (pestaña **Seguridad**), tarjeta **"Verificación en dos pasos"**.
2. Escribe **"Tu contraseña"** y pulsa **"Activar verificación en dos pasos"** (se pide para que con solo una sesión
   robada nadie pueda amarrar tu cuenta a su celular; con una equivocada dice "Contraseña incorrecta" y no muestra el
   QR). Aparecen estas instrucciones:
   1. "Abre Google Authenticator (o Authy, 1Password…) y toca "+" → "Escanear código QR"."
   2. "Escanea este código. Si no puedes, ingresa la clave manualmente." (debajo del QR está la **"Clave manual:"**).
   3. "Escribe el código de 6 dígitos que aparece en la app."
3. Escribe el código y pulsa **"Activar"**.
   - Si falla: "Código inválido. Revisa la hora de tu celular e intenta de nuevo." (la hora del celular debe estar en
     automático).
   - Si sale bien: "Verificación en dos pasos activada".
4. Se muestran **"Guarda tus códigos de recuperación"**: 10 códigos que **no se volverán a mostrar**. Usa **"Copiar"**,
   guárdalos en tu gestor de contraseñas (no solo en el mismo celular) y pulsa **"Ya los guardé"**.
5. La tarjeta queda con la insignia **"Activa"** y "Códigos de recuperación disponibles: 10 de 10".

Si pulsas "Cancelar" antes de activar, no pasa nada: el secreto generado queda guardado cifrado pero inactivo, y el
siguiente intento genera uno nuevo. El QR y la clave manual son el secreto: no les tomes captura ni los compartas.

### 3.3 Entrar con 2FA

Después de la contraseña, `/login/2fa` dice "Escribe el código de 6 dígitos de Google Authenticator (o un código de
recuperación)." Al completar los 6 dígitos se envía solo. "Usar código de recuperación" cambia a un campo
`XXXX-XXXX`; "Volver" regresa al login. Un código equivocado: "Código inválido".

### 3.4 Cómo se protege el secreto

- Se genera en el servidor (`otplib`) y se guarda en `User.totpSecretEnc` cifrado con **AES-256-GCM**
  (`src/lib/crypto.ts`): IV aleatorio de 12 bytes por cifrado y etiqueta de autenticación, en el formato
  `base64url(iv).base64url(tag).base64url(cifrado)`.
- La clave es `ENCRYPTION_KEY` (32 bytes en base64), que solo existe en las variables de entorno del servidor. Con la
  base sola no se puede descifrar; con la base **y** la clave, sí.
- El secreto en claro solo viaja una vez: al mostrar el QR y la clave manual durante la activación.

### 3.5 Tolerancia y anti-replay

- Se acepta el código del intervalo actual y el de **±30 segundos** (desfase del reloj del celular).
- **Anti-replay**: se guarda el último intervalo aceptado (`User.totpLastStep`) y se rechaza cualquier código de ese
  intervalo o anteriores. Un código ya usado para entrar no sirve una segunda vez.

### 3.6 Códigos de recuperación

| Aspecto | Valor |
|---|---|
| Cantidad | **10** por activación o regeneración |
| Formato | `XXXX-XXXX`: 8 caracteres aleatorios de un alfabeto sin `0`, `O`, `1` ni `I` |
| Al escribirlo | No importan mayúsculas, minúsculas, guiones ni espacios |
| En la base | Solo el SHA-256 del código normalizado (`RecoveryCode.codeHash`) |
| Uso | **Uno solo**: al usarlo se marca `usedAt` |
| Dónde se usan | Solo en el login (`/login/2fa` → "Usar código de recuperación") |

**Regenerarlos**: "Nuevos códigos de recuperación" abre "Generar nuevos códigos de recuperación" ("Los códigos
anteriores dejarán de funcionar."); pide "Contraseña" y "Código de Google Authenticator", y con "Confirmar" muestra 10
códigos nuevos ("Códigos regenerados"). Hazlo cuando te queden pocos o si crees que alguien los vio.

Importante: regenerar y desactivar piden el código **de la app autenticadora**, no aceptan un código de recuperación
(ver 4.1).

### 3.7 Desactivarla

"Desactivar" abre "Desactivar verificación en dos pasos" ("Tu cuenta quedará protegida solo con la contraseña. No es
recomendable."), pide contraseña y código de la app, y con "Confirmar" borra el secreto y todos los códigos de
recuperación ("Verificación en dos pasos desactivada").

---

## 4. Recuperar el acceso

Todos los comandos de esta sección usan `scripts/create-user.ts` y se corren **desde tu computador**, en la carpeta del
repositorio, con las dependencias instaladas (`npm install`). Trabajan directo contra la base de datos.

### 4.1 Perdiste el celular y tienes tus códigos de recuperación

1. En `/login` entra con usuario y contraseña.
2. En `/login/2fa` pulsa **"Usar código de recuperación"**, escribe uno de tus códigos y pulsa **"Verificar"**.
3. Ya estás dentro. Ese código no vuelve a servir ("Códigos de recuperación disponibles" baja en 1).
4. Para pasar la 2FA al celular nuevo:
   - Si tu app autenticadora tenía copia de seguridad o sincronización, restáurala en el celular nuevo y listo.
   - Si no, la app **no deja** desactivar ni regenerar sin un código de la app autenticadora. Desactívala con el
     script (4.2, desde el paso 2) y vuelve a activarla con el celular nuevo (3.2).
5. Si el celular se perdió o te lo robaron, sigue también los pasos de [4.4](#44-crees-que-alguien-entró): en
   especial, cierra su sesión en "Sesiones activas" y desvincula su chat de Telegram.

### 4.2 Perdiste el celular y no tienes códigos de recuperación

Necesitas la `DATABASE_URL` **de producción** (Vercel → tu proyecto → *Settings → Environment Variables*, o la consola
de Neon). Quien tenga esa URL puede hacer esto: por eso es el secreto más importante (sección 5).

1. Copia la `DATABASE_URL` de producción.
2. Corre el script apuntando a esa base. La variable que pones en la terminal tiene prioridad sobre la de tu `.env`
   (`dotenv` no sobrescribe variables que ya existen).

   En Git Bash o macOS (`read -rs` la pide sin mostrarla y sin dejarla en el historial):

   ```bash
   read -rs DATABASE_URL && export DATABASE_URL
   npm run user:create -- --username <tu-usuario> --disable-2fa
   unset DATABASE_URL
   ```

   En PowerShell:

   ```powershell
   $env:DATABASE_URL = Read-Host "DATABASE_URL"
   npm run user:create -- --username <tu-usuario> --disable-2fa
   Remove-Item Env:DATABASE_URL
   ```

3. Debe responder: `2FA desactivado para "<tu-usuario>" y sesiones cerradas. Actívalo de nuevo desde Configuración →
   Seguridad.`
   - Si responde `El usuario "…" no existe. Revisa cómo lo escribiste…`, el usuario está mal escrito o la URL es de
     otra base. El script **nunca crea un usuario** con `--disable-2fa` o `--reset-password`.
4. Entra con usuario y contraseña (ya no pide código).
5. Vuelve a activar la 2FA con el celular nuevo (3.2) y guarda los 10 códigos nuevos.

El script borra el secreto TOTP y los códigos de recuperación y **cierra todas las sesiones**. **No** cambia la
contraseña: si el celular quedó en manos de otra persona, sigue con 4.4. No necesita `SESSION_SECRET` ni `ENCRYPTION_KEY`.

### 4.3 Olvidaste la contraseña

Con la `DATABASE_URL` de producción cargada como en 4.2:

```bash
npm run user:create -- --username <tu-usuario> --reset-password
```

1. Pide `Contraseña (mínimo 10 caracteres):` y `Confirma la contraseña:`. Lo que escribes **se ve en pantalla**
   (no queda en el historial, pero cuida quién mira).
2. Responde `Contraseña actualizada para "<tu-usuario>". Se cerraron todas sus sesiones.`
3. La 2FA sigue activa: al entrar te pedirá el código como siempre.

Notas:

- Si además perdiste el celular, usa las **dos opciones juntas** (`--disable-2fa --reset-password`): primero quita la
  2FA y luego pide la contraseña nueva.
- Si estás bloqueado por intentos fallidos, cambiar la contraseña no te desbloquea: espera 15 minutos.
- Existe `NEW_USER_PASSWORD` para pasar la contraseña sin preguntarla (sin confirmación); evítala fuera de
  automatizaciones porque queda en el historial de la terminal.
- Igual que en 4.2: si el usuario no existe, el script crea uno nuevo.

### 4.4 Crees que alguien entró

En este orden:

1. **Mira** Configuración → Seguridad: "Intentos de inicio de sesión" (fallos o IPs que no reconoces) y "Sesiones
   activas".
2. **Cierra** las sesiones que no reconozcas ("Cerrar").
3. **Cambia la contraseña** (cierra todas las demás sesiones). Si no puedes entrar, usa `--reset-password` (4.3).
4. **2FA**: si no estaba activa, actívala. Si crees que alguien vio el QR, la clave manual o tus códigos, desactívala y
   vuelve a activarla (genera secreto y códigos nuevos).
5. **Telegram**: Configuración → Telegram → "Chats vinculados" → "Desvincular" los que no reconozcas. Si perdiste el
   celular, cierra también esa sesión de Telegram desde otro dispositivo (Telegram → Ajustes → Dispositivos).
6. **Revisa los movimientos** recientes (Movimientos; el CSV incluye la columna "Origen": "Web", "Telegram" o
   "Automático").
7. **Rota los secretos** que puedan haberse expuesto (sección 5). Si la filtración fue de la base de datos: cambia la
   contraseña de la base, la contraseña de la app, y desactiva y reactiva la 2FA.
8. **Revisa tus cuentas** de Vercel, Neon, GitHub, Telegram y Anthropic (accesos y verificación en dos pasos).

---

## 5. Secretos y variables de entorno

Se validan con Zod en `src/lib/env.ts` la primera vez que se usan (no en el build). Valores vacíos cuentan como
ausentes. Plantilla: [`.env.example`](../.env.example); cómo llenarlas en local:
[DEPLOYMENT.md, 2.3](DEPLOYMENT.md#23-variables-de-entorno-env).

### 5.1 Para qué sirve cada una y cómo generarla

| Variable | Para qué | Generar |
|---|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL (en producción, la URL *pooled* de Neon) | La da Neon o la integración de Vercel |
| `SESSION_SECRET` | Firma HMAC de la cookie temporal `fin_preauth` (mínimo 32 caracteres) | `openssl rand -base64 32` |
| `ENCRYPTION_KEY` | Clave AES-256 del secreto TOTP (exactamente 32 bytes en base64) | `openssl rand -base64 32` |
| `CRON_SECRET` | Protege `/api/cron/daily` (sin ella responde 503) | `openssl rand -hex 32` |
| `TELEGRAM_BOT_TOKEN` | Token del bot (opcional) | @BotFather (`/newbot`) |
| `TELEGRAM_WEBHOOK_SECRET` | Autentica las llamadas de Telegram al webhook (solo `A-Z a-z 0-9 _ -`) | `openssl rand -hex 32` |
| `ANTHROPIC_API_KEY` | IA opcional del bot | console.anthropic.com |

`APP_URL` y `ANTHROPIC_MODEL` no son secretos. `NEW_USER_PASSWORD` (script de usuarios), `TEST_DATABASE_URL` e
`INTEGRATION_ALLOW_REMOTE` (pruebas) solo se usan en tu computador o en la CI.

### 5.2 Qué pasa si se filtra y cómo rotarla

En Vercel, un cambio de variable **solo aplica al volver a desplegar** (*Redeploy*); el proceso guarda los valores en
memoria al arrancar.

| Variable | Si se filtra | Cómo rotarla |
|---|---|---|
| `DATABASE_URL` | **Acceso total**: leer y cambiar todo, quitar tu 2FA, crear usuarios | Contraseña nueva del rol en Neon → URL nueva en Vercel → redespliegue |
| `SESSION_SECRET` | Falsificar `fin_preauth` y saltar la contraseña (falta el código 2FA) | Valor nuevo en Vercel → redespliegue |
| `ENCRYPTION_KEY` | Junto con la base, descifrar tu secreto TOTP | Procedimiento de abajo (**rompe la 2FA activa**) |
| `CRON_SECRET` | Disparar el cron (idempotente: no duplica, solo revela conteos) | Valor nuevo en Vercel → redespliegue |
| `TELEGRAM_BOT_TOKEN` | Controlar el bot: cambiar su webhook, leer y enviar mensajes | @BotFather `/revoke` → Vercel → redespliegue → `telegram:set-webhook` |
| `TELEGRAM_WEBHOOK_SECRET` | Enviar actualizaciones falsas a nombre de tu chat | Valor nuevo en Vercel → redespliegue → `telegram:set-webhook` |
| `ANTHROPIC_API_KEY` | Gastar en tu cuenta de Anthropic (no da acceso a tus datos) | Revocarla en la consola de Anthropic → Vercel → redespliegue |

Efecto real de cada cambio, según el código:

- **`DATABASE_URL`**: actualiza también tus copias locales (`.env`) si apuntaban a producción.
- **`SESSION_SECRET`**: solo firma `fin_preauth`, así que cambiarla solo invalida los logins **a medio camino** (entre
  la contraseña y el código, máximo 5 minutos): verán "Tu verificación expiró. Ingresa de nuevo.". **No cierra
  sesiones** (las sesiones no van firmadas: se validan contra la base). Si su filtración preocupa es porque permitiría
  pasar directo al paso del código conociendo tu `userId`; sin 2FA activa no sirve de nada.
- **`ENCRYPTION_KEY`**: ver el procedimiento de abajo.
- **`CRON_SECRET`**: cada despliegue usa la copia que tenía al construirse; hasta redesplegar, sigue valiendo la vieja.
- **`TELEGRAM_BOT_TOKEN`**: con el token nuevo hay que volver a registrar el webhook (`npm run telegram:set-webhook`
  con el token y el secreto de producción en la terminal; ver
  [DEPLOYMENT.md, 7](DEPLOYMENT.md#7-despliegue-en-vercel--neon-pendiente-de-validar)).
- **`TELEGRAM_WEBHOOK_SECRET`**: hasta que Vercel (redesplegado) y Telegram (`telegram:set-webhook`) tengan el mismo
  valor, el webhook responde 401 y Telegram guarda los mensajes pendientes para reintentar.

**Rotar `ENCRYPTION_KEY` sin perder el acceso**:

1. Desactiva la 2FA en la app (3.7).
2. Cambia la variable en Vercel y redespliega.
3. Vuelve a activarla (3.2). Se genera un secreto nuevo, cifrado con la clave nueva.

Si la cambias con la 2FA activa: el código de la app autenticadora deja de funcionar en `/login/2fa` y la página
explica "No se pudo verificar el código: la clave de cifrado del servidor cambió…" (con qué hacer); los **códigos de
recuperación siguen sirviendo** para entrar (solo se comparan hashes) y "Desactivar" o "Nuevos códigos" muestran el
mismo mensaje. Entra con un código de recuperación y sal con `--disable-2fa` (4.2) para reactivarla.
Lo mismo pasa si restauras un respaldo de la base con otra clave (9.4).

Reglas generales:

- `.env` está en `.gitignore` (solo se versiona `.env.example`). Nunca pegues secretos en issues, chats o capturas.
- En producción usa secretos **nuevos**, distintos a los de local. La CI genera los suyos en cada corrida.
- Para Telegram, usa un bot de pruebas en local y otro en producción (cada uno con su token).

---

## 6. Autorización y aislamiento de datos

Tres barreras, de afuera hacia adentro (D-3):

1. **`src/proxy.ts`**: sin la cookie `fin_session` redirige a `/login`. Rutas públicas: `/login`, `/api/telegram`,
   `/api/cron` y `/manifest.webmanifest` (además de estáticos e íconos). Solo mira que la cookie exista.
2. **`requireUser()`** (`src/modules/auth/session.ts`): valida la sesión contra la base. Se llama en el layout privado
   `src/app/(app)/layout.tsx`, en cada página, en la exportación CSV y dentro de cada Server Action.
3. **Filtro por `userId`**: cada consulta y escritura filtra por el usuario de la sesión (`where: { id, userId }`,
   `deleteMany({ where: { id, userId } })`). Un id ajeno se comporta como si no existiera.

**Server Actions con `authedAction(schema, handler)`** (`src/lib/action.ts`, D-13): todas las acciones de los módulos
pasan por este envoltorio, que en orden (1) exige sesión, (2) valida la entrada con Zod, (3) ejecuta el caso de uso,
(4) convierte los errores en mensajes: los `UserError` se muestran tal cual y cualquier otro error queda en el log del
servidor y el usuario solo ve "Ocurrió un error inesperado. Intenta de nuevo." (sin detalles técnicos).

Las únicas acciones fuera de `authedAction` son las del login (`loginAction`, `verifyTwoFactorAction`,
`logoutAction`), porque por definición se usan sin sesión; también validan su entrada con Zod.

**Validación**: los formularios validan con el mismo esquema Zod que el servidor (`schemas.ts`), pero el servidor
**siempre** vuelve a validar. Los módulos con acceso a datos llevan `import "server-only"` para que nunca terminen en el
navegador.

**Bot**: el usuario sale del chat vinculado (`TelegramLink`), no de lo que diga el mensaje, y todos los casos de uso de
`src/modules/telegram/service.ts` filtran por ese `userId`.

**Tarjetas**: toda operación sobre una tarjeta (editar, archivar, fechas de corte, cargos del banco, extractos y
pagos) empieza con `assertOwnedCard` o `assertCreditCard` (`src/modules/cards/service.ts`), que la buscan con
`where: { id, userId }` y responden "La tarjeta no existe" si es ajena; el detalle (`getCardDetail`) parte de
`listCards(userId)` y deshacer un pago (`undoCardPayment`) filtra por el `userId` del movimiento. Al registrar un
movimiento con tarjeta, `resolveCard` (`src/modules/transactions/service.ts`) valida que la tarjeta sea **propia,
activa y de esa cuenta** ("La tarjeta no existe", "La tarjeta está archivada", "La tarjeta no corresponde a esa
cuenta"), y el pago sale solo de una cuenta propia (`assertOwnedAccount`).

**Préstamos**: toda operación sobre un préstamo (editar, prestar más, abonar, dar por perdido, deshacer el cierre,
archivar, borrar) empieza con `assertLoan` (`src/modules/loans/service.ts`), que lo carga con `{ id, userId }` y
responde "El préstamo no existe" si es ajeno; la cuenta de donde sale o a donde llega el dinero pasa por
`assertMoneyAccount` (propia —vía `assertOwnedAccount`—, de banco, billetera, efectivo o cajita, activa y en pesos). Las
consultas (`listLoans`, `getLoanDetail`, `getLoansOverview`) filtran por `userId`, y `LoanInterestCharge`, que no
tiene `userId`, solo se lee y se escribe a través del préstamo ya validado. Un movimiento de Movimientos que toca un
préstamo solo recalcula préstamos del mismo usuario (`syncLoansAfterMovement` filtra por `userId`).

---

## 7. Entradas externas: Telegram, cron e IA

Diagramas en [ARCHITECTURE.md, 6.4](ARCHITECTURE.md#64-mensaje-al-bot-de-telegram) y
[6.5](ARCHITECTURE.md#65-cron-diario).

### 7.1 Webhook de Telegram

`POST /api/telegram/webhook` (`src/app/api/telegram/webhook/route.ts`) es pública en el proxy y se protege así:

| Caso | Respuesta |
|---|---|
| Falta `TELEGRAM_BOT_TOKEN` o `TELEGRAM_WEBHOOK_SECRET` | 503 "Bot no configurado" |
| El encabezado `X-Telegram-Bot-Api-Secret-Token` no coincide | 401 "No autorizado" (comparación en tiempo constante, `safeEqual`) |
| JSON inválido o sin `update_id` | 400 |
| Actualización válida | 200 **siempre**, aunque falle al procesarla (el error va al log): así Telegram no reintenta y no se duplican movimientos |

`npm run telegram:set-webhook` registra la URL `APP_URL/api/telegram/webhook` (exige HTTPS) con el secreto y solo pide
a Telegram los tipos `message` y `callback_query`. `-- --info` muestra el estado y el último error de entrega.

Dentro del bot (`src/modules/telegram/bot.ts`):

- **Solo chats privados**: en grupos o canales no procesa nada; a un mensaje de grupo solo responde "Solo funciono en
  chats privados".
- **Sin vincular** solo funcionan `/start`, `/ayuda` (`/help`) y `/vincular`; todo lo demás, incluidos los botones,
  responde que el chat no está vinculado.
- Los botones (deshacer, cambiar categoría, guardar un borrador, un pago o un préstamo) revalidan que el movimiento o
  borrador sea del usuario del chat. "Deshacer" y `/deshacer` solo borran movimientos, pagos de tarjeta y movimientos
  de préstamos **creados por el bot** (`source = TELEGRAM`).
- Los textos del usuario se escapan antes de mandarlos en HTML (`escapeHtml` en `messages.ts`), y los errores nunca
  muestran detalles técnicos en el chat.

### 7.2 Vinculación del chat

- En Configuración → Telegram → "Generar código" se crea un **código de un solo uso** de 8 caracteres (alfabeto de 31
  símbolos sin `0/O`, `1/I/L`, generado con `randomInt` criptográfico) que **vence en 10 minutos**. Generar otro
  invalida el anterior.
- Se usa con el enlace "Abrir el bot y vincular" (`t.me/<bot>?start=CODIGO`) o enviando `/vincular CODIGO`.
- El código se consume dentro de una transacción con borrado condicional: aunque lleguen dos mensajes a la vez, solo
  uno lo usa. Errores: "Ese código no existe o ya se usó…", "Ese código ya venció…".
- Para quitar un chat: "Desvincular" en "Chats vinculados" o `/desvincular` desde el chat.

Cuidados:

- Quien vea el código en esos 10 minutos puede vincular **su** chat a tu cuenta: no lo compartas ni le tomes captura.
  Revisa de vez en cuando la lista "Chats vinculados".
- Quien tenga acceso a tu cuenta de Telegram (celular desbloqueado, Telegram Desktop abierto) puede usar el bot:
  consultar saldos, deudas y préstamos (`/saldo`, `/resumen`, `/ultimos`, `/tarjetas`, `/prestamos`), registrar o
  deshacer movimientos y preparar y confirmar pagos de tarjeta, préstamos y abonos.
- Los chats con bots no tienen cifrado de extremo a extremo: las respuestas (saldos, resúmenes, deudas de tarjetas,
  préstamos, recordatorios de CDT, de tarjetas y de préstamos) quedan en los servidores de Telegram. También pueden
  verse en las notificaciones del celular bloqueado.

### 7.3 Cron diario

`GET /api/cron/daily` (`src/app/api/cron/daily/route.ts`, programado en `vercel.json` a las 11:00 UTC):

| Caso | Respuesta |
|---|---|
| Falta `CRON_SECRET` | 503 "CRON_SECRET no configurado" (nunca corre sin secreto) |
| `Authorization` distinto de `Bearer <CRON_SECRET>` | 401 "No autorizado" (comparación en tiempo constante) |
| Autorizado | 200 con el resultado de cada tarea, o 500 si alguna falló (las demás corren igual) |

Vercel envía el encabezado por su cuenta. Todas las tareas son idempotentes (recurrentes, cierre de extractos de
tarjetas, intereses de préstamos, recordatorios de CDT, de tarjetas y de préstamos, limpieza de códigos, borradores,
sesiones vencidas e intentos de más de 90 días): si alguien con el secreto lo llama de más, no se duplica nada.

### 7.4 Bot con IA (opcional)

`src/modules/telegram/ai.ts` solo actúa si hay `ANTHROPIC_API_KEY` **y** el parser determinista no encontró un monto
en el mensaje. Los mensajes que el parser entiende nunca salen hacia Anthropic.

Lo que se envía a la API de Anthropic en cada consulta:

- Unas instrucciones fijas (en inglés) para extraer un movimiento.
- La fecha de hoy en Bogotá.
- Los **nombres** de tus categorías activas de gasto e ingreso.
- Los **nombres** de tus cuentas activas de tipo banco, billetera, efectivo y cajita.
- Los **nombres** de tus tarjetas activas, con su tipo (crédito o débito), su franquicia y, si los registraste, sus
  últimos 4 dígitos (para entender "pagué con la visa" o "con la 4321").
- Los **nombres de las personas** con las que tienes préstamos no archivados (`loanPeople` en
  `src/modules/telegram/ai.ts`, sin repetir), para que reconozca que "le presté a Juan" o "le pagué a mamá" no es un
  gasto ni un ingreso. Solo el nombre: ni montos, ni tasas, ni si te deben o les debes.
- **Tu mensaje**, recortado a 500 caracteres y con `<` y `>` cambiados por espacios (así no puede cerrar la etiqueta
  `<message>` que lo delimita ni inyectar instrucciones fuera de ella).

No se envían saldos, deudas, cupos, extractos, préstamos (montos, tasas, cuotas), movimientos, montos guardados, ids,
tu usuario ni el id del chat. Qué conserva Anthropic de esas consultas depende de sus políticas para tu cuenta, no de
la app.

La respuesta se pide como salida estructurada y se valida otra vez con Zod (monto positivo, fecha ISO, nota de máximo
300 caracteres); una categoría, cuenta o tarjeta que no esté en tus listas se descarta. Y **nunca se guarda directo**:
se crea un borrador (`TelegramDraft`) que vence en 30 minutos y el bot pregunta con los botones "Guardar" y
"Cancelar". Al confirmar, el borrador se borra primero, así que un doble toque no duplica el movimiento. La IA **no
paga tarjetas ni registra préstamos**: sus instrucciones le dicen que un pago de tarjeta, prestar, recibir prestado o
abonar a un préstamo personal no es un movimiento, y esos solo se entienden con la sintaxis de las secciones 7.5 y 7.6
(el parser los revisa antes de que el mensaje llegue a la IA).

### 7.5 Tarjetas en el chat y recordatorios de pago

**Qué datos de tarjeta maneja el chat.** Solo los que existen en la app (9.2): para elegir una tarjeta se usan su
nombre, su franquicia (`@visa`) o sus últimos 4 dígitos (`@4321`), y las respuestas la muestran como
"Visa •••• 4321". Nunca pide ni muestra el número completo, el vencimiento, el CVV ni el PIN. Sí muestra **montos**:
`/tarjetas` lista por tarjeta la deuda (o el saldo a favor), el cupo disponible, el próximo corte, el extracto, la
fecha límite, el pago mínimo y su estado.

**Pagar una tarjeta desde el chat** (`draftCardPaymentFromText` en `src/modules/telegram/service.ts`; `pago tarjeta
visa minimo @nomina` o `/pagar …`):

- **Nunca paga directo**: crea un borrador (`TelegramDraft` con `action: "CARD_PAYMENT"`, vence en 30 minutos) y
  responde "¿Registro este pago?" con "✅ Pagar" y "❌ Cancelar".
- Al confirmar (`confirmDraft`), el borrador se borra primero (un doble toque no paga dos veces), se revalida que sea
  del usuario y del chat, y `payCard` vuelve a validar tarjeta y cuenta de origen y **recalcula** el mínimo o el total
  (por si algo cambió). La respuesta trae "↩️ Deshacer"; `/deshacer` también deshace pagos.
- La cuenta de origen solo puede ser una cuenta propia en pesos de tipo banco, billetera, efectivo o cajita (nunca
  otra tarjeta). Se rechazan fechas futuras y montos mayores que la deuda.

**Recordatorios de pago** (`sendCardReminders` en `src/modules/telegram/notifications.ts`, paso del cron diario; texto
en `cardReminderText` de `messages.ts`):

- Van a **todos los chats vinculados del usuario** (que solo pueden ser chats privados, 7.1) y a nadie más. Si el bot
  no está configurado, no se envía nada.
- Incluyen **montos**: por tarjeta, el nombre, el mínimo que falta y el total pendiente (o solo el total, si no hay
  mínimo registrado) y la fecha límite; al final, un ejemplo `pago tarjeta … minimo` y el enlace a la app.
- Se mandan solo si falta cubrir el mínimo (o el total, sin mínimo) y, como mucho, tres por extracto: N días antes de
  la fecha límite (por defecto 3), el mismo día y uno al vencer (`cardReminderKind` en `cards/domain/reminders.ts`).
- **Se pueden apagar** en Configuración → Preferencias → "Recordatorios de tarjetas" → "No enviar recordatorios"
  (`User.cardReminderDays` = null).
- Sin duplicados: cada extracto se marca (`CardStatement.lastReminderOn`) **antes** de enviar, con una actualización
  condicional (dos corridas del cron a la vez no repiten el aviso); si ningún chat lo recibió, la marca se libera para
  reintentar al día siguiente.

### 7.6 Préstamos en el chat y recordatorios de cobro y pago

**Qué datos de préstamos maneja el chat.** Solo los que existen en la app (9.2): la persona se reconoce por el nombre
que escribiste (`matchLoan` en `src/modules/telegram/matching.ts`: coincidencia difusa solo sobre la persona y dentro
del lado que corresponde, me deben o debo; los préstamos cerrados no cuentan). Sí muestra **montos**: `/prestamos`
lista "Te deben" y "Debes" con el total, y por persona el saldo (intereses incluidos), la tasa, el próximo cobro o pago
y "⚠️ Atrasado".

**Registrar desde el chat** (`draftLoanFromText` en `src/modules/telegram/service.ts`; `juan me pagó 200k @nequi`,
`le pagué a mamá 300k @nomina`, `le presté 500k a juan @nequi`, `mamá me prestó 1M al 2%`):

- **Nunca registra directo**: crea un borrador (`TelegramDraft` con `action: "LOAN"`, vence en 30 minutos) y responde
  "🤝 ¿Lo registro?" con la persona, el monto, la cuenta, el reparto intereses / capital del abono y lo que quedaría
  debiendo, y los botones "✅ Registrar" y "❌ Cancelar".
- Al confirmar (`confirmDraft`), el borrador se borra primero (un doble toque no registra dos veces), se revalida con
  `loanDraftSchema` y el servicio de préstamos (`createLoan`, `lendMore` o `recordLoanPayment`, con
  `source = TELEGRAM`) vuelve a validar el préstamo, la cuenta, la fecha y que el abono no supere lo que se debía. La
  respuesta trae "↩️ Deshacer"; `/deshacer` también deshace movimientos de préstamos. Deshacer un préstamo nuevo lo
  borra completo, y solo si aún no tiene más movimientos.
- Si el nombre coincide con dos préstamos, el bot los lista y pide el nombre completo en vez de adivinar; cada palabra
  escrita debe estar en el nombre de la persona (una palabra en común no basta). Un abono que haces a alguien sin
  préstamo se trata como un gasto normal; el dinero que recibes de alguien sin préstamo no se registra (el bot avisa).
- La cuenta solo puede ser una cuenta propia en pesos de tipo banco, billetera, efectivo o cajita. Se rechazan fechas
  futuras, fechas anteriores al préstamo y abonos mayores que lo que se debe.

**Recordatorios de cobro y de pago** (`sendLoanReminders` en `src/modules/telegram/notifications.ts`, paso del cron
diario; texto en `loanReminderText` de `messages.ts`):

- Van a **todos los chats vinculados del usuario** (que solo pueden ser chats privados, 7.1) y a nadie más; nunca a la
  otra persona del préstamo. Si el bot no está configurado, no se envía nada.
- Incluyen **montos y nombres**: por préstamo, "Cobrar a …" (me deben) o "Pagar a …" (debo), el monto de la cuota o de
  lo que falta, la fecha y, si hay atraso, cuánto está atrasado; al final, un ejemplo para registrar el abono desde el
  chat y el enlace a Préstamos.
- Solo de préstamos activos con saldo y con una fecha (cuota fija o fecha acordada): N días antes (por defecto 3), el
  mismo día y uno por cada fecha vencida nueva (`loanReminderKind` en `loans/domain/reminders.ts`). Los saldados,
  cerrados o archivados no avisan.
- **Se pueden apagar** en Configuración → Preferencias → "Recordatorios de préstamos" → "No enviar recordatorios"
  (`User.loanReminderDays` = null); son independientes de los de tarjetas.
- Sin duplicados: cada préstamo se marca (`LoanDetails.lastReminderOn`) **antes** de enviar, con una actualización
  condicional; si ningún chat recibió el mensaje, la marca se libera para reintentar en la siguiente corrida.

---

## 8. Encabezados HTTP y navegador

### 8.1 Encabezados

Definidos en `next.config.ts` y aplicados a **todas** las rutas (`/:path*`). Además `poweredByHeader: false` quita el
encabezado `X-Powered-By`.

`Content-Security-Policy` en producción (exacta):

```text
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
```

En desarrollo (`NODE_ENV` distinto de `production`), `script-src` agrega `'unsafe-eval'` para React Refresh.

| Encabezado | Valor | Para qué |
|---|---|---|
| `X-Frame-Options` | `DENY` | Nadie puede meter la app en un iframe (clickjacking), igual que `frame-ancestors 'none'` |
| `X-Content-Type-Options` | `nosniff` | El navegador no adivina tipos de archivo |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | A otros sitios solo se envía el dominio, nunca la ruta |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Bloquea cámara, micrófono y ubicación |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Solo HTTPS durante 2 años |

Sobre la CSP: solo se cargan recursos del propio dominio (las fuentes de `next/font` se sirven desde la app y el QR
de la 2FA es una imagen `data:`); el navegador no puede conectarse a otros servidores ni enviar formularios a otros
sitios. El punto débil es `'unsafe-inline'` en `script-src` y `style-src`, que la app necesita hoy (scripts en línea de
Next.js y `next-themes`, estilos en línea de Recharts y Radix). Pasar a una CSP con *nonce* es una mejora posible.

### 8.2 Navegador

- **`noindex`**: `src/app/layout.tsx` declara `robots: { index: false, follow: false }`, así que los buscadores no
  indexan la app.
- **PWA sin service worker**: el manifiesto (`src/app/manifest.ts`) permite instalarla en el celular, pero no hay
  service worker **a propósito**: no se guardan datos financieros para uso sin conexión. Sin internet, la app no abre.
- De la sesión, en el navegador solo quedan las cookies `fin_session` (y `fin_preauth` durante el login), ambas
  `httpOnly`: el JavaScript de la página no puede leerlas.
- La descarga CSV va con `Cache-Control: no-store`. El archivo descargado queda en tu equipo: trátalo como dato
  sensible.

---

## 9. Datos y respaldos

### 9.1 Dónde viven los datos

- **Neon (PostgreSQL)** en producción: todo. En local, la base de `prisma dev`.
- **Logs de Vercel**: errores del servidor (`console.error`); pueden incluir detalles del error que falló.
- **Telegram**: los mensajes que le escribes al bot y lo que te responde.
- **Anthropic**: solo lo descrito en 7.4, cuando se usa la IA.
- **Tu equipo**: las cookies y los CSV que descargues.

### 9.2 Qué se guarda y cómo

| Dato | Cómo se guarda |
|---|---|
| Contraseña | Hash bcrypt (costo 12) |
| Token de sesión | Hash SHA-256 (la cookie tiene el token; la base no) |
| Secreto TOTP | Cifrado AES-256-GCM con `ENCRYPTION_KEY` |
| Códigos de recuperación | Hash SHA-256 (se muestran una sola vez) |
| Cookie `fin_preauth` | No se guarda: va firmada con HMAC y vence en 5 minutos |
| Movimientos, cuentas, saldos, notas, CDTs, fondos, inversiones | **En claro** (sin cifrado de la app) |
| Tarjetas: nombre, franquicia, entidad, últimos 4 dígitos (opcional), cupo, fechas de corte, extractos y pagos | **En claro**, como el resto de los datos financieros |
| Número completo de la tarjeta, vencimiento del plástico, CVV, PIN | **Nunca**: no hay campos para ellos |
| Préstamos: nombre de la otra persona (texto libre), montos, tasa mensual, condiciones, abonos e intereses | **En claro**, como el resto de los datos financieros |
| Documento de identidad, teléfono, dirección o cuenta bancaria de la otra persona de un préstamo | **Nunca**: no hay campos para ellos |
| IP y navegador de sesiones e intentos de login | En claro; sesiones hasta vencer, intentos 90 días |
| Chats vinculados (id del chat y @usuario de Telegram) | En claro |
| Códigos de vinculación de Telegram | En claro; se borran al usarse o al vencer (cron) |
| Borradores de la IA, de pagos de tarjeta y de préstamos | En claro (JSON); vencen a los 30 minutos y el cron los borra |

**Datos de tarjetas (D-27).** De una tarjeta solo se guardan el nombre, la franquicia (`CardNetwork`: Visa,
Mastercard, American Express u Otra), la entidad, los **últimos 4 dígitos opcionales** (`Card.last4`, exactamente 4
números: `schemas.ts` rechaza otra cosa con "Escribe solo los últimos 4 dígitos (4 números)") y el cupo; del ciclo,
los días de corte y de pago; de cada extracto, el saldo facturado y el pago mínimo copiado del banco; y los pagos,
que son transferencias normales. **Nunca** se guarda ni se pide el número completo (PAN), la fecha de vencimiento del
plástico, el código de seguridad (CVV) ni el PIN: el modelo `Card` (`prisma/schema.prisma`) no tiene esos campos y el
diálogo "Nueva tarjeta" (`modules/cards/components/card-form-dialog.tsx`) lo dice: "Solo se guardan el nombre, la
franquicia, la entidad y, si quieres, los últimos 4 dígitos. Nunca el número completo, la fecha de vencimiento ni el
código de seguridad."

Por qué: la app no hace pagos reales ni se conecta con el banco (un pago es un registro que tú haces), así que esos
datos no sirven para nada aquí y, si la base se filtrara, no habría con qué comprar a tu nombre. Los últimos 4 dígitos
solo ayudan a reconocer la tarjeta ("•••• 4321" en Movimientos, el CSV y el chat) y a escribir `@4321` en Telegram.
Las notas de los movimientos son texto libre en claro: no escribas ahí datos de la tarjeta.

**Datos de préstamos (D-31).** De un préstamo se guardan el nombre de la otra persona tal como lo escribas
(`LoanDetails.counterparty`, hasta 60 caracteres: "Juan", "Mamá"), el nombre y las notas del préstamo, la tasa mensual,
la base del interés, el día de pago, la forma de pago (cuotas o fecha esperada) y, en el libro, los desembolsos, abonos
e intereses como movimientos normales. **No** se guarda ningún dato de identificación ni de contacto de esa persona
(documento, teléfono, correo, dirección, cuenta bancaria): el modelo no tiene esos campos, la app no le escribe ni la
contacta, y los recordatorios solo te llegan a ti (7.6). Por eso basta un nombre corto o un apodo; no hace falta el
nombre completo. Las notas del préstamo y de sus movimientos son texto libre en claro: no escribas ahí documentos ni
datos de la otra persona.

### 9.3 Exportar

Movimientos → botón **"CSV"** descarga exactamente lo que muestra el filtro actual (separador `;`, BOM UTF-8 para Excel,
protección contra fórmulas; la columna "Tarjeta" lleva el nombre y, si los hay, los últimos 4 dígitos; un préstamo
aparece por el nombre de su cuenta en "Cuenta" o "Cuenta destino", sin la persona ni las condiciones). Sirve como
copia legible de tus movimientos, pero **no es un respaldo completo**: no incluye la configuración de cuentas, CDTs,
fondos, inversiones, recurrentes, categorías, tarjetas (fechas de corte, extractos) ni préstamos (persona, tasa,
cuotas).

### 9.4 Respaldos y restauración

- El respaldo de verdad es el de **Neon**: su historial permite restaurar la base a un momento anterior
  (*point-in-time restore*), con una ventana de retención que **depende de tu plan de Neon**. Revisa en la consola de
  Neon cuánto historial tienes y cómo restaurar antes de necesitarlo.
- Si quieres una copia propia completa, puedes sacar un volcado de PostgreSQL (por ejemplo con `pg_dump` y la
  `DATABASE_URL`). Guárdalo cifrado: contiene todos tus datos y los hashes.
- Al restaurar una copia vieja vuelven también sus sesiones, su estado de 2FA y sus códigos de recuperación. El secreto
  TOTP restaurado solo se puede descifrar con la `ENCRYPTION_KEY` que había cuando se hizo la copia.
- Las pruebas que escriben en la base (integración y E2E) se niegan a correr si la base no es local
  (`src/test/local-db.ts`), salvo que se fuerce con `INTEGRATION_ALLOW_REMOTE=1`: **nunca** lo uses con la URL de
  producción. Crean un usuario temporal y lo borran al final.

---

## 10. Recomendaciones operativas (checklist)

Al publicar:

- [ ] Secretos de producción **nuevos** (`SESSION_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`, `TELEGRAM_WEBHOOK_SECRET`),
      generados con los comandos de la sección 5 y distintos a los de local.
- [ ] Contraseña larga y única (una frase de 16 o más caracteres; el mínimo de la app es 10).
- [ ] **Activar la 2FA** en producción y guardar los 10 códigos en un gestor de contraseñas, fuera del celular.
- [ ] Activar la copia de seguridad o sincronización de la app autenticadora.
- [ ] Un **bot de Telegram de pruebas** para local, distinto al de producción. No correr `npm run bot:dev -- --force`
      con el bot de producción (quita su webhook).
- [ ] Verificación en dos pasos en Vercel, Neon, GitHub, Telegram, Anthropic y en tu correo.
- [ ] Revisar en Neon la ventana de restauración de tu plan.

De vez en cuando (por ejemplo, cada mes):

- [ ] Revisar "Sesiones activas" e "Intentos de inicio de sesión" y cerrar lo que no reconozcas.
- [ ] Revisar "Chats vinculados" en Configuración → Telegram.
- [ ] Revisar cuántos códigos de recuperación te quedan; regenerarlos si son pocos.
- [ ] Exportar el CSV de movimientos y guardarlo en un lugar seguro.
- [ ] Mantener las dependencias al día (la CI corre tipos, lint, pruebas y build en cada cambio).

Siempre:

- [ ] Cerrar sesión en equipos que no son tuyos.
- [ ] No compartir capturas del QR, la clave manual, los códigos de recuperación ni el código de vinculación.
- [ ] No escribir en la app ni en el chat el número completo, el CVV ni el PIN de una tarjeta (ni en las notas).
- [ ] En los préstamos, identificar a la otra persona solo con un nombre o apodo: sin documento, teléfono ni cuenta
      bancaria (tampoco en las notas).
- [ ] No pegar secretos ni la `DATABASE_URL` en issues, chats o capturas; si pasa, rotarlos (5.2).
- [ ] Antes de cambiar `ENCRYPTION_KEY`, desactivar la 2FA (5.2).
- [ ] Bloqueo de pantalla en el celular y, si quieres, ocultar el contenido de las notificaciones de Telegram (los
      recordatorios de tarjetas y de préstamos traen montos y nombres; también puedes apagarlos en Configuración →
      Preferencias).

---

## 11. Reportar un problema de seguridad

Es un proyecto personal, así que el proceso es corto:

- Si encuentras una falla, **no la publiques con detalles** en un issue público del repositorio. Avísale directamente
  al dueño del repositorio (o usa *Security → Report a vulnerability* en GitHub, si está habilitado).
- Para tu propio registro, anota: fecha y hora, qué viste (mensaje exacto, IP, sesión), qué hiciste (sesiones
  cerradas, secretos rotados, scripts corridos) y cómo quedó. Fuentes útiles: Configuración → Seguridad, los logs de
  Vercel y `npm run telegram:set-webhook -- --info`.
- Si la falla está en el código, corrígela con su prueba y actualiza este documento si cambia algún comportamiento.
