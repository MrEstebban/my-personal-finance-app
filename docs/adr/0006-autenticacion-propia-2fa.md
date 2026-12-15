# 0006. Autenticación propia con 2FA TOTP y tres barreras

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Relacionadas:** D-3, D-12

## Contexto

La app guarda información financiera de una sola persona y está publicada en internet. No hay registro público. El
usuario quiere usuario y contraseña más un segundo factor con Google Authenticator, y poder recuperar el acceso si pierde
el celular. En Vercel cada request puede caer en una instancia distinta (nada en memoria es confiable entre requests).

## Decisión

- **Autenticación propia** (sin NextAuth ni proveedores externos): contraseña con bcrypt (costo 12, comparación contra un
  hash de relleno si el usuario no existe), sesiones en la tabla `Session` con el token **hasheado** (SHA-256) y cookie
  `fin_session` `httpOnly`/`Secure`/`SameSite=Lax`, de 14 días y revocables (la BD extiende la vigencia con el uso,
  pero la cookie vence a los 14 días del login: ver [SECURITY.md](../SECURITY.md)).
- **2FA TOTP** con el secreto cifrado (AES-256-GCM, `ENCRYPTION_KEY`), anti-replay con `totpLastStep` y 10 códigos de
  recuperación hasheados. El paso intermedio del login usa una cookie `fin_preauth` firmada (HMAC, 5 minutos).
- **Límite de intentos en la BD** (`LoginAttempt`): 5 fallos por usuario o 20 por IP en 15 minutos; los intentos quedan
  como auditoría.
- **Tres barreras:** `proxy.ts` solo revisa que exista la cookie; `requireUser()` valida la sesión contra la BD en el
  layout privado, en **cada** Server Action autenticada y en las rutas privadas (el webhook y el cron se autentican con
  su propio secreto); toda consulta filtra por `userId`.
- Usuarios solo por consola (`npm run user:create`), también para recuperar el acceso (`--reset-password`, `--disable-2fa`).

## Consecuencias

- **Buenas:** control total del flujo de 2FA y recuperación; sin dependencias de terceros en lo más sensible; una cookie
  robada no sirve después de cerrar la sesión (se borra el hash); funciona igual en serverless.
- **Malas o a vigilar:** toda la responsabilidad de la seguridad es del proyecto (revisar con cuidado cualquier cambio en
  `modules/auth`); cambiar `ENCRYPTION_KEY` invalida el 2FA ya activado; no hay recuperación por correo (a propósito).

## Alternativas

- **NextAuth / Auth.js:** pensado para proveedores OAuth y muchos usuarios; el 2FA TOTP y la recuperación quedarían como
  personalización igual.
- **Proveedor gestionado** (Clerk, Auth0…): dependencia externa y datos de acceso fuera del proyecto para un solo usuario.
- **Validar la sesión solo en el proxy:** el proxy no debe consultar la BD en cada request y una sola barrera es frágil.

## Referencias

`src/modules/auth/*`, `src/lib/crypto.ts`, `src/proxy.ts`, `src/lib/action.ts`, `scripts/create-user.ts`,
[SECURITY.md](../SECURITY.md).
