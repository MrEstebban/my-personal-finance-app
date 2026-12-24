# Plan de pruebas en el navegador — Mis Finanzas

> Pruebas manuales de todo lo construido en las **Fases 0 a 13, 18 (tarjetas) y 19 (préstamos)** del [plan de desarrollo](DEVELOPMENT_PLAN.md)
> (sección 11). Las etiquetas, mensajes y reglas de este documento se verificaron contra el código el 2026-12-14
> (la sección 18, de tarjetas, el 2026-12-16; la 19, de préstamos, el 2026-12-23).
> Para instalar y arrancar la app, sigue [DEPLOYMENT.md](DEPLOYMENT.md).

## Índice

1. [Antes de empezar](#1-antes-de-empezar)
2. [Datos de prueba sugeridos](#2-datos-de-prueba-sugeridos)
3. [Cómo reportar un fallo](#3-cómo-reportar-un-fallo)
4. [Fase 0 — Entorno, arranque y páginas temporales](#4-fase-0--entorno-arranque-y-páginas-temporales)
5. [Fase 1 — Base técnica (layout, navegación, tema, formatos)](#5-fase-1--base-técnica-layout-navegación-tema-formatos)
6. [Fase 2 — Autenticación y seguridad](#6-fase-2--autenticación-y-seguridad)
7. [Fase 3 — Núcleo contable](#7-fase-3--núcleo-contable)
8. [Fase 4 — Cajitas](#8-fase-4--cajitas)
9. [Fase 5 — CDTs](#9-fase-5--cdts)
10. [Fase 6 — Fondos (FIC)](#10-fase-6--fondos-fic)
11. [Fase 7 — Inversiones](#11-fase-7--inversiones)
12. [Fase 8 — Configuración](#12-fase-8--configuración)
13. [Fase 9 — Resumen](#13-fase-9--resumen)
14. [Fase 10 — Tableros](#14-fase-10--tableros)
15. [Fase 11 — Recurrentes](#15-fase-11--recurrentes)
16. [Fase 12 — Telegram](#16-fase-12--telegram)
17. [Fase 13 — Cron diario](#17-fase-13--cron-diario)
18. [Fase 18 — Tarjetas](#18-fase-18--tarjetas)
19. [Fase 19 — Préstamos](#19-fase-19--préstamos)
20. [Pruebas transversales](#20-pruebas-transversales)
21. [Resumen por fase](#21-resumen-por-fase)
22. [Registro de resultados](#22-registro-de-resultados)

---

## 1. Antes de empezar

- [x] La base de datos local está corriendo (`npm run db:dev`) y las migraciones aplicadas (`npm run db:deploy`).
- [x] Existe un usuario de prueba (`npm run user:create -- --username demo --name "Demo"`, contraseña de al menos
      10 caracteres).
- [x] La app corre con `npm run dev` en <http://localhost:3000>.
- [x] Navegador de escritorio con las herramientas de desarrollo a mano (DevTools: consola, red, cookies y modo
      responsive).
- Recomendado: empezar con la base vacía (`npx prisma migrate reset` **borra todo**; luego vuelve a crear el
  usuario) para que los montos esperados coincidan.

**Convenciones**

- **H** = la fecha de hoy. **H−60** = hace 60 días, etc.
- Los montos en pesos se muestran sin decimales y con punto de miles (`$ 2.500.000`).
- Los mensajes de confirmación aparecen como avisos (toasts) arriba en el centro.
- Marca `[x]` cuando el caso pase. Si falla, anota el ID y repórtalo (sección 3) y regístralo en la sección 22.

---

## 2. Datos de prueba sugeridos

Crea estos datos en el orden de las secciones; los resultados esperados los usan.

| Dato | Valor |
|---|---|
| Cuenta 1 | **Ahorros Bancolombia** · Cuenta bancaria · entidad Bancolombia · COP · saldo inicial $ 5.000.000 · fecha H−90 |
| Cuenta 2 | **Nequi** · Billetera digital · entidad Nequi · COP · saldo inicial $ 350.000 · fecha H−90 |
| Cuenta 3 | **Efectivo** · Efectivo · sin entidad · COP · saldo inicial $ 200.000 |
| Cuenta 4 | **Cuenta USD** · Cuenta bancaria · USD · saldo inicial 0 (para la transferencia multimoneda) |
| Gasto | $ 45.000 · Restaurantes · Ahorros Bancolombia · H · nota "Almuerzo" |
| Ingreso | $ 6.667.000 · Salario · Ahorros Bancolombia · H |
| Cajita A | **Viaje** · $ 1.000.000 "Ya tenía dinero" · apertura H−60 · tasa 9,25 % E.A. (vigente desde H−60) · luego "Cambiar tasa" a 8,5 % vigente desde H−30 → estimado ≈ **+$ 14.075** |
| Cajita B | **Emergencias** · "Mover desde una cuenta" Ahorros Bancolombia $ 500.000 · tasa 9 % · meta $ 2.000.000 |
| CDT 1 | Bancolombia · $ 10.000.000 · apertura H−90 · 90 días · 12 % E.A. · "Ya tengo el CDT" → vence **hoy**: bruto ≈ $ 283.382, retención $ 11.335, neto $ 272.047, total $ 10.272.047 |
| CDT 2 | Davivienda (o cualquier entidad) · $ 2.000.000 · apertura H · 180 días · 10 % E.A. · "Sale de una cuenta" Ahorros Bancolombia |
| Cuenta de inversión | **Trii USD** · moneda USD · "Agregar dinero" desde Ahorros Bancolombia: 4.000.000 COP → 1.000 USD · TRM 4.000 |
| Instrumento | **VOO** · Vanguard S&P 500 ETF · ETF · USD |
| Fondo | **Renta Fija** · riesgo Conservador · comisión 1,5 % · "Ya tengo saldo" $ 1.000.000 a H−60 |

> Ejemplo de la vista previa del CDT 1: la tarjeta y la vista previa redondean sobre centavos (neto $ 272.046,
> total $ 10.272.046); el diálogo de liquidar sugiere pesos enteros (neto $ 272.047). La diferencia de $ 1 es
> esperada.

---

## 3. Cómo reportar un fallo

Para cada fallo anota:

1. **ID del caso** (p. ej. `CDT-07`) y la fecha.
2. **Pasos exactos** y datos usados (montos, fechas).
3. **Qué esperabas** y **qué pasó** (texto exacto del mensaje o captura de pantalla).
4. **Dónde**: escritorio o celular (ancho de pantalla), modo claro u oscuro, navegador.
5. **Errores técnicos**: consola del navegador (DevTools → Console) y la terminal de `npm run dev`.

Guárdalos en un issue de GitHub o en una lista y pásalos al siguiente paso de corrección.

---

## 4. Fase 0 — Entorno, arranque y páginas temporales

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| ENT-01 | [x] | Abrir <http://localhost:3000> sin sesión. | Redirige a `/login` ("Iniciar sesión"). |
| ENT-02 | [x] | Iniciar sesión y abrir `/`. | Redirige a `/resumen`. |
| ENT-03 | — | Ver `/resumen` sin datos. | Retirado: probaba el `/resumen` temporal (pasó en la ronda 1), reemplazado en la Fase 9 → ver RES-01 a RES-14. |
| ENT-04 | — | En `/resumen`, revisar "Accesos rápidos" y pulsar cada uno. | Retirado: probaba el `/resumen` temporal (pasó en la ronda 1), reemplazado en la Fase 9 → ver RES-01 a RES-14. |
| ENT-05 | — | Después de crear los datos de la sección 2, volver a `/resumen`. | Retirado: probaba el `/resumen` temporal (pasó en la ronda 1), reemplazado en la Fase 9 → ver RES-01 a RES-14. |
| ENT-06 | — | Abrir `/tableros`. | Retirado: probaba la página "en construcción" (pasó en la ronda 2); `/tableros` se construye en la Fase 10 → ver TAB-01 a TAB-07. |
| ENT-07 | [x] | Abrir una ruta inexistente (`/no-existe`). | Página 404 de Next.js (la personalizada llega en la Fase 14). |

---

## 5. Fase 1 — Base técnica (layout, navegación, tema, formatos)

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| BASE-01 | [x] | Escritorio (≥ 1024 px): mirar la barra lateral. | Barra oscura con "Mis Finanzas" y: Resumen, Movimientos, Cuentas, Tarjetas (desde la Fase 18), Préstamos (desde la Fase 19), Cajitas, CDTs, Fondos, Inversiones, Tableros, Configuración. La sección actual aparece resaltada. Abajo: "Modo oscuro" y "Cerrar sesión". |
| BASE-02 | [x] | Escritorio: botón "Registrar" arriba a la derecha. | Abre el diálogo "Registrar movimiento". |
| BASE-03 | [x] | Celular (DevTools, ~390 px): mirar la barra inferior. | Barra con Resumen, Movimientos, Cajitas y "Más". El encabezado muestra "Mis Finanzas". No hay barra lateral. |
| BASE-04 | [x] | Celular: pulsar "Más". | Se abre un panel "Menú" desde abajo con todas las secciones, "Tema" y "Salir". Al elegir una sección, el panel se cierra y navega. |
| BASE-05 | [x] | Celular: botón flotante **+** (abajo a la derecha). | Visible por encima de la barra inferior, también al hacer scroll. Abre "Registrar movimiento". |
| BASE-06 | [x] | Pulsar "Modo oscuro" (escritorio) o "Tema" (celular). | Cambia a modo oscuro; el botón pasa a decir "Modo claro". Al recargar la página se conserva el tema elegido. |
| BASE-07 | [x] | Revisar montos y fechas en cualquier lista. | Montos en pesos como `$ 1.234.567` (sin decimales); USD con decimales; fechas como `dd/mm/aaaa`. Los montos con signo llevan "+" verde o "−" rojo (no solo color). |
| BASE-08 | [x] | Escribir montos en cualquier campo de dinero: `2500000`. | Se muestra `2.500.000` mientras escribes. |
| BASE-09 | [x] | Campos de tasa: escribir `9,25` y luego `9.25`. | Ambos se aceptan como 9,25 %. |
| BASE-10 | [x] | Registrar un movimiento cerca de la medianoche (o revisar que el campo Fecha trae hoy). | La fecha por defecto es la de hoy en hora de Colombia. |

---

## 6. Fase 2 — Autenticación y seguridad

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| AUTH-01 | [x] | En `/login`, pulsar "Entrar" con los campos vacíos. | "Ingresa tu usuario" e "Ingresa tu contraseña" bajo cada campo (no el aviso del navegador "Completa este campo"). Con solo uno vacío, solo su mensaje. |
| AUTH-02 | [x] | Usuario correcto, contraseña incorrecta. | "Usuario o contraseña incorrectos". |
| AUTH-03 | [x] | Usuario inexistente. | El mismo mensaje "Usuario o contraseña incorrectos" (no revela si el usuario existe). |
| AUTH-04 | [x] | Usuario en MAYÚSCULAS (`DEMO`) con la contraseña correcta. | Entra (el usuario no distingue mayúsculas). |
| AUTH-05 | [x] | Credenciales correctas. | Llega a `/resumen`. |
| AUTH-06 | [x] | Con sesión iniciada, abrir `/login`. | Redirige a `/resumen`. |
| AUTH-07 | [x] | Cerrar sesión ("Cerrar sesión" en escritorio o "Más → Salir" en celular). | Vuelve a `/login`. Al pulsar "Atrás" o abrir `/movimientos`, vuelve a pedir login. |
| AUTH-08 | [x] | Sin sesión, abrir directamente `/movimientos`, `/cajitas/cualquier-id` y `/movimientos/exportar`. | Las tres redirigen a `/login`. |
| AUTH-09 | [x] | Sesión inválida: en DevTools → Application → Cookies, cambiar el valor de `fin_session` por texto cualquiera y recargar. | Redirige a `/login` (sin bucles de redirección); se puede volver a entrar. |
| AUTH-10 | [ ] | Límite de intentos: con otro usuario o en una base de pruebas, fallar la contraseña **5 veces** seguidas y luego intentar con la correcta. | Desde el 6.º intento: "Demasiados intentos fallidos. Espera 15 minutos e intenta de nuevo." (también con la contraseña correcta). Tras 15 minutos se puede entrar. |
| AUTH-11 | [x] | Fallar 3 veces, entrar bien, cerrar sesión y fallar 3 veces más. | No se bloquea: un login exitoso reinicia el conteo por usuario. |
| AUTH-12 | [x] | Abrir `/login/2fa` directamente sin haber puesto la contraseña. | Redirige a `/login` con el aviso "Tu verificación expiró. Ingresa de nuevo." |
| AUTH-13 | [x] | Revisar en DevTools → Application → Cookies la cookie `fin_session`. | Marcada como HttpOnly y SameSite=Lax (Secure solo en producción). |
| AUTH-14 | [x] | Cambiar la contraseña por script: `npm run user:create -- --username demo --reset-password`, y entrar con la nueva. | La contraseña anterior ya no sirve; las sesiones abiertas se cierran (hay que volver a entrar). |

**Desde Configuración → Seguridad** (página de la Fase 8). Ten a mano Google Authenticator (o Authy) en el celular.

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| AUTH-15 | [x] | `/configuracion` → "Verificación en dos pasos" → escribir **Tu contraseña** (primero una incorrecta: "Contraseña incorrecta" y no aparece el QR) → "Activar verificación en dos pasos". Escanear el QR (o usar la "Clave manual"), escribir un código incorrecto y luego el correcto → "Activar". | Con el incorrecto: "Código inválido. Revisa la hora de tu celular e intenta de nuevo." Con el correcto: aviso "Verificación en dos pasos activada" y se muestran 10 códigos `XXXX-XXXX` (copiar → "Códigos copiados"). Se quedan en pantalla hasta pulsar "Ya los guardé"; después se ve la insignia "Activa" y "Códigos de recuperación disponibles: 10 de 10". |
| AUTH-16 | [x] | Cerrar sesión y entrar con usuario y contraseña. | Pasa a la pantalla del código (`/login/2fa`). Un código incorrecto: "Código inválido". El código de la app: entra a `/resumen`. Volver a usar ese mismo código en otro login dentro de los mismos 30 s: rechazado. |
| AUTH-17 | [x] | En `/login/2fa` → "Usar código de recuperación" y escribir uno de los 10. | Entra. Ese código ya no sirve una segunda vez. En Seguridad: "9 de 10". |
| AUTH-18 | [x] | "Nuevos códigos de recuperación": primero con contraseña incorrecta, luego con código incorrecto, luego bien. | "Contraseña incorrecta" / "Código inválido". Bien: 10 códigos nuevos (se muestran una vez); los anteriores dejan de funcionar. |
| AUTH-19 | [ ] | "Desactivar" con contraseña y código. Volver a activarlo y probar la recuperación por script: `npm run user:create -- --username demo --disable-2fa`; luego con un usuario mal escrito (`--username dmeo --disable-2fa`). | Al desactivar, el login vuelve a pedir solo la contraseña. El script lo desactiva sin la app y cierra las sesiones. Con el usuario mal escrito: "El usuario "dmeo" no existe…" y no crea nada. |
| AUTH-20 | [x] | "Cambiar contraseña": con la actual incorrecta; luego bien (nueva de 10+ caracteres y confirmación igual). | "La contraseña actual no es correcta". Bien: "Contraseña actualizada. Se cerraron tus otras sesiones." y la nueva sirve para entrar. |
| AUTH-21 | [x] | Entrar también desde otro navegador (o una ventana privada). En "Sesiones activas", "Cerrar" esa otra sesión. Revisar "Intentos de inicio de sesión". | La actual dice "Esta sesión" y no tiene botón "Cerrar". La otra: "Sesión cerrada" y ese navegador vuelve al login al recargar. Los intentos muestran fecha, IP y si fue exitoso. |

---

## 7. Fase 3 — Núcleo contable

### 7.1 Cuentas (`/cuentas`)

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| CTA-01 | [x] | Abrir `/cuentas` sin cuentas. | Estado vacío "Aún no tienes cuentas" con botón "Nueva cuenta". |
| CTA-02 | [x] | "Nueva cuenta" → guardar con el nombre vacío. | Error "Ponle un nombre" bajo el campo; no se crea. |
| CTA-03 | [x] | Crear la Cuenta 1 (sección 2). | Aviso "Cuenta creada". Aparece agrupada bajo "Bancolombia" con su saldo. La insignia **Predeterminada** (es la primera) va debajo del nombre, junto al tipo; con un nombre largo no se corta ni queda detrás del saldo. |
| CTA-04 | [x] | Crear Cuentas 2, 3 y 4. | Cada una en el grupo de su entidad ("Sin entidad" para Efectivo). La predeterminada sigue siendo la Cuenta 1. El encabezado suma solo las cuentas en COP; el subtotal de cada grupo también. |
| CTA-05 | [x] | Menú **⋯** de Nequi → "Usar por defecto". | Aviso "Cuenta predeterminada actualizada"; la insignia pasa a Nequi. El registro rápido trae Nequi como cuenta. Vuelve a dejar Ahorros Bancolombia como predeterminada. |
| CTA-06 | [x] | **⋯** → "Editar" en Efectivo: cambiar nombre y saldo inicial. | Aviso "Cuenta actualizada"; el campo Tipo está bloqueado; el saldo cambia. |
| CTA-07 | [x] | Botón de balanza ("Cuadrar saldo") en Ahorros Bancolombia: poner un saldo real $ 10.000 mayor al mostrado. | Aviso "Ajuste de $ 10.000 registrado"; el saldo queda igual al real; en Movimientos aparece un "Ajuste" de +$ 10.000. |
| CTA-08 | [x] | "Cuadrar saldo" con el mismo saldo que ya muestra. | Error "El saldo ya coincide, no hay nada que ajustar". |
| CTA-09 | [x] | **⋯** → "Ver movimientos". | Abre Movimientos filtrado por esa cuenta (`?accounts=…`). |
| CTA-10 | [x] | Crear una cuenta "Temporal" sin movimientos y eliminarla (**⋯** → "Eliminar" → confirmar). | Aviso "Cuenta eliminada"; desaparece. |
| CTA-11 | [x] | Intentar eliminar Ahorros Bancolombia (tiene movimientos). | Error "La cuenta tiene movimientos. Archívala en lugar de borrarla." |
| CTA-12 | [x] | **⋯** → "Archivar" en Efectivo. | Aviso "Cuenta archivada"; pasa a la sección "Archivadas" (atenuada) y ya no aparece en los selectores de cuenta. |
| CTA-13 | [x] | Archivar la cuenta **predeterminada** y luego mirar las demás. | Otra cuenta activa (la más antigua) pasa a ser la Predeterminada automáticamente. |
| CTA-14 | [x] | En "Archivadas", **⋯** → "Restaurar". | Aviso "Cuenta restaurada"; vuelve a su grupo. La predeterminada no cambia sola. |

### 7.2 Registrar movimientos (botón "Registrar" / **+**)

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| REG-01 | [x] | Sin ninguna cuenta creada, abrir "Registrar". | Mensaje "Primero crea una cuenta en la sección **Cuentas**." |
| REG-02 | [x] | Abrir "Registrar". | Tipo "Gasto" seleccionado, "Pagar con" (desde la Fase 18; antes "Cuenta") = la predeterminada, fecha = hoy, foco en Monto. "Fecha" va debajo de "Cuenta" (en transferencias, "Monto recibido" debajo de "Hacia"); con nombres de cuenta largos nada se encima. |
| REG-03 | [x] | Guardar sin monto. | Error bajo Monto ("Monto inválido" o "El monto debe ser mayor a 0"); no se guarda. |
| REG-04 | [x] | Registrar el Gasto de la sección 2 ("Guardar movimiento"). | Aviso "Movimiento registrado"; el diálogo se cierra (texto corregido en 17.4: el formulario no se limpia para otro, se cierra); el saldo de la cuenta baja $ 45.000. |
| REG-05 | [x] | Pestaña "Ingreso": la lista de categorías cambia a categorías de ingreso. Registrar el Ingreso. | Aviso "Movimiento registrado"; el saldo sube. |
| REG-06 | [x] | "Transferencia" de $ 100.000 de Ahorros Bancolombia ("Desde") a Nequi ("Hacia"). | En "Hacia" no aparece la cuenta de origen. Baja Ahorros, sube Nequi; los ingresos/gastos del mes no cambian. |
| REG-07 | [x] | Transferencia multimoneda: de Ahorros Bancolombia (COP) a Cuenta USD. | Aparece "Monto recibido (USD)" con la pista "La cuenta destino tiene otra moneda". Con 400.000 COP y 100 USD: Ahorros baja $ 400.000 y Cuenta USD sube US$ 100. |
| REG-09 | [x] | Transferencia de Ahorros Bancolombia (COP) a Cuenta USD dejando vacío "Monto recibido (USD)". | Error "Escribe cuánto llega a la cuenta destino en USD" bajo ese campo; no se guarda nada. (Antes acreditaba US$ 400.000 por 400.000 COP: bug D-2, corregido.) |
| REG-08 | [x] | Registrar un gasto con fecha de otro mes (H−40). | Se guarda; aparece en Movimientos con esa fecha y no cuenta en "Gastos del mes" de `/resumen` (salvo que H−40 sea del mes actual). |

### 7.3 Movimientos (`/movimientos`)

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| MOV-01 | [x] | Abrir `/movimientos` sin parámetros. | Preset "Todo" resaltado; tarjetas: Movimientos (conteo), Ingresos, Gastos, Neto (ingresos − gastos). Tabla en escritorio con Fecha, Tipo, Categoría, Cuenta, Nota, Monto; el más reciente arriba. |
| MOV-02 | [x] | Pulsar cada preset: Este mes, Mes anterior, Últimos 30 días, Últimos 90 días, Este año, Todo. | La URL cambia (`?from=…&to=…`), el preset queda resaltado y la lista/totales se ajustan. |
| MOV-03 | [x] | Escribir fechas en "Desde" y "Hasta". | Filtra por ese rango; ningún preset queda resaltado (salvo que coincida). |
| MOV-04 | [x] | Filtro "Tipo": elegir Gasto; luego también Ingreso. | Solo muestra esos tipos (selección múltiple). Rendimientos, ajustes, impuestos y traslados también se pueden filtrar. |
| MOV-05 | [x] | Filtro "Cuenta": elegir Nequi. | Muestra los movimientos de Nequi, incluidas las transferencias donde Nequi es destino. |
| MOV-06 | [x] | Filtro "Categoría" (agrupado en Gastos/Ingresos): elegir Restaurantes. | Solo movimientos de esa categoría. |
| MOV-07 | [x] | Filtro de entidad ("Todas las entidades" → Bancolombia). | Movimientos de cuentas de esa entidad (como origen o destino). |
| MOV-08 | [x] | Filtro de origen ("Todo origen" → Web / Telegram / Automático). | "Automático" muestra lo creado por la app (traslados de apertura, liquidaciones de CDT, rendimientos de fondos). |
| MOV-09 | [x] | "Monto mín." 40000 y "Monto máx." 50000 (se aplican al salir del campo). | Solo movimientos entre esos montos. |
| MOV-10 | [x] | Buscar "almu" en "Buscar en notas, categoría…". | Tras una pausa breve filtra por nota, categoría o nombre de cuenta (sin distinguir mayúsculas). |
| MOV-11 | [x] | Con varios filtros activos, pulsar "Limpiar". | Se quitan todos los filtros y la búsqueda, **excepto el rango de fechas**; el botón "Limpiar" desaparece. |
| MOV-12 | [x] | Escribir una búsqueda e inmediatamente pulsar "Limpiar". | La búsqueda no "revive" los filtros borrados. |
| MOV-13 | [x] | Copiar la URL con filtros, abrirla en otra pestaña. | Se ven exactamente los mismos filtros y resultados. |
| MOV-14 | [x] | Abrir una URL con basura: `/movimientos?types=FOO&min=abc&page=-3`. | La página carga sin error 500; los valores inválidos se ignoran. |
| MOV-15 | [x] | Filtro sin resultados (p. ej. búsqueda "zzzz"). | "No hay movimientos con estos filtros" con la sugerencia de cambiar el rango o limpiar. |
| MOV-16 | [ ] | Paginación: con más de 50 movimientos (créalos o usa un rango amplio). | Abajo: "Anterior", "Página X de Y", "Siguiente". En la primera página "Anterior" está deshabilitado; en la última, "Siguiente". Cambiar un filtro vuelve a la página 1. |
| MOV-17 | [x] | Editar (lápiz) el gasto de $ 45.000 → $ 48.500. | Diálogo "Editar movimiento", botón "Guardar cambios"; aviso "Movimiento actualizado"; el saldo de la cuenta se ajusta. Al editar no se puede cambiar entre transferencia e ingreso/gasto. |
| MOV-18 | [x] | Movimientos que no son ingreso/gasto/transferencia (Ajuste, Rendimiento, Impuesto). | No tienen botón de editar (sí de eliminar). |
| MOV-19 | [x] | Eliminar (papelera) un movimiento → confirmar. | "¿Eliminar este movimiento?" → aviso "Movimiento eliminado"; los saldos se recalculan. |
| MOV-20 | [x] | Celular (~390 px). | La tabla se convierte en lista compacta; los filtros caben sin scroll horizontal. |
| MOV-21 | [x] | Pulsar "CSV" con filtros activos. | Descarga `movimientos-AAAA-MM-DD.csv` solo con lo filtrado. |
| MOV-22 | [x] | Abrir el CSV en Excel o Numbers. | Columnas Fecha;Tipo;Categoría;Cuenta;Entidad;Cuenta destino;Tarjeta;Monto;Moneda;Nota;Origen (la columna Tarjeta, desde la Fase 18). Tildes correctas (archivo con BOM UTF-8), separador `;`, decimales con coma; gastos con signo negativo. La columna Origen dice Web, Telegram o Automático (D-4, corregido: antes salía WEB/SYSTEM). |
| MOV-23 | [x] | Registrar un gasto con nota `=1+1` y exportar. | En la hoja la nota aparece como texto `'=1+1` (no se ejecuta como fórmula). |
| MOV-25 | [ ] | Registrar un gasto en la Cuenta USD (sin TRM registrada) y mirar los totales de Movimientos. | Los totales no incluyen el monto en USD y aparece el aviso "Hay movimientos en USD de meses sin TRM registrada…" (D-3, corregido: antes sumaba dólares como pesos). Con TRM registrada (tarjeta "TRM (dólar)" → "Actualizar" en Inversiones) el monto se convierte con la TRM al cierre de su mes y el aviso cambia a "Totales en pesos…". |
| MOV-24 | [x] | Tras registrar una compra en Inversiones (INV-07), buscarla en Movimientos ("Compra inversión"). | No tiene botón de eliminar ni de editar en Movimientos: se gestiona desde Inversiones. |

---

## 8. Fase 4 — Cajitas

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| CAJ-01 | [x] | Abrir `/cajitas` sin cajitas. | Estado vacío "Aún no tienes cajitas" con botón "Nueva cajita". |
| CAJ-02 | [x] | "Nueva cajita" → guardar sin nombre ni tasa. | Errores visibles ("Ponle un nombre", tasa inválida). |
| CAJ-03 | [x] | Crear la Cajita A con "Ya tenía dinero" y "Fecha de apertura" H−60, sin tocar "Vigente desde". | "Vigente desde" sigue a la fecha de apertura (H−60). Aviso "Cajita creada". La tarjeta muestra $ 1.000.000, la insignia de la tasa y "≈ $ … estimado hoy" con intereses desde la apertura. |
| CAJ-04 | [x] | En la tarjeta de la Cajita A, "Cambiar tasa": "Nueva tasa" 8,5, "Vigente desde" H−30. | Aviso "Tasa guardada". El estimado queda en ≈ **$ 1.014.075** (+$ 14.075). |
| CAJ-05 | [x] | "Cambiar tasa" con una fecha futura (H+10). | Se guarda; en el detalle aparece en el historial con la insignia "Programada"; el estimado de hoy no cambia. |
| CAJ-06 | [x] | Crear la Cajita B con "Mover desde una cuenta" (Desde: Ahorros Bancolombia, Monto $ 500.000) y meta $ 2.000.000. | Ahorros Bancolombia baja $ 500.000; en Movimientos aparece la transferencia (origen Automático). La tarjeta muestra la barra de meta con 25 % y "Faltan $ 1.500.000". |
| CAJ-07 | [x] | "Mover desde una cuenta" sin elegir cuenta o sin monto. | Errores "Elige la cuenta de origen" / "Escribe el monto a mover". |
| CAJ-08 | [x] | "Agregar dinero" en la Cajita B: Desde Nequi, $ 50.000. | Aviso "Dinero agregado"; la cajita sube y Nequi baja. |
| CAJ-09 | [x] | "Retirar" de la Cajita B hacia Ahorros Bancolombia, $ 20.000. | Aviso "Retiro registrado"; saldos ajustados. |
| CAJ-10 | [x] | "Registrar rendimientos" en la Cajita A. | "Rendimientos recibidos" viene pre-llenado con el estimado (≈ 14.075). Cambiar a 14.000 y guardar: aviso "Rendimientos registrados"; el saldo registrado sube y la estimación vuelve a empezar desde esa fecha. En Movimientos aparece un "Rendimiento" con origen Web. |
| CAJ-11 | [x] | "Registrar rendimientos" con monto 0. | Error "El monto no puede ser 0". Con un valor negativo (−500) se acepta (pista sobre el signo menos). |
| CAJ-12 | [x] | Abrir el detalle (**⋯** → "Ver detalle"). | Botón "← Cajitas", título con entidad y "Abierta el …", insignia de la tasa vigente, acciones rápidas; tarjetas Saldo registrado, Estimado hoy, Tasa vigente, Rendimientos registrados; tarjetas "Saldo mensual" (gráfica) y "Meta"; "Historial de tasas" (con insignia "Vigente"), "Tasa E.A. por mes" y "Movimientos" con "Ver todos". |
| CAJ-13 | [x] | En el historial de tasas, eliminar una tasa → confirmar. | "¿Eliminar esta tasa?" → aviso "Tasa eliminada"; la estimación se recalcula. Al intentar borrar la única tasa: "La cajita debe tener al menos una tasa". |
| CAJ-14 | [x] | **⋯** → "Editar": cambiar nombre, "Vive dentro de" (Nequi) y la meta. | Aviso "Cajita actualizada"; el formulario recuerda usar "Cambiar tasa" para la tasa. El subtítulo del detalle muestra "<entidad> · en Nequi". |
| CAJ-15 | [x] | Crear una cajita sin movimientos (con "Ya tenía dinero") y eliminarla. | Aviso "Cajita eliminada". Eliminar una con movimientos (Cajita B): "La cajita tiene movimientos. Archívala en lugar de borrarla." |
| CAJ-16 | [x] | **⋯** → "Archivar" en la Cajita B; luego "Restaurar" desde "Archivadas". | Pasa a "Archivadas" y sale de los totales; su detalle dice "· Archivada" y no muestra las acciones rápidas. Al restaurar vuelve. |
| CAJ-17 | [x] | Tarjetas superiores de `/cajitas`. | "Ahorrado (registrado)", "Estimado hoy" (con "… causados sin registrar") y "Tasa promedio ponderada" con valores coherentes con las cajitas activas. |

---

## 9. Fase 5 — CDTs

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| CDT-01 | [x] | Abrir `/cdts` sin CDTs. | "Aún no tienes CDTs" con el botón "Nuevo CDT". |
| CDT-02 | [x] | "Nuevo CDT" sin llenar nada. | Plazo por defecto 180 días, retención 4 %, pago "Al vencimiento". La vista previa dice "Completa el monto, la fecha, el plazo y la tasa para ver cuánto vas a recibir." |
| CDT-03 | [x] | Pulsar los atajos de plazo 90 d / 180 d / 360 d / 540 d. | El campo "Plazo en días" cambia y el atajo queda marcado; al escribir otro número (p. ej. 120) ningún atajo queda marcado. |
| CDT-04 | [x] | Llenar el CDT 1 (sección 2). | Vista previa en vivo: como vence hoy, "Venció el <fecha de hoy en letras> — quedará pendiente por liquidar"; intereses brutos $ 283.382, retención (4 %) −$ 11.335, intereses netos +$ 272.046, "Total al vencimiento" $ 10.272.046. Con una apertura más reciente dice "Vence el …". |
| CDT-05 | [x] | Cambiar "Pago de intereses" a Mensual. | La vista previa agrega "N pagos de $ … netos cada 30 días" y explica que el total es algo menor. Volver a "Al vencimiento". |
| CDT-06 | [x] | Borrar la tasa y pulsar "Crear CDT". | Error "Tasa inválida" (vacía no significa 0 %). Plazo 4000 → "El plazo máximo es de 10 años"; tasa 150 → "Revisa la tasa (máx. 100 %)". |
| CDT-07 | [x] | Crear sin elegir "Banco o entidad". | Error "Elige la entidad" bajo el campo (D-1, corregido). Lo mismo en Registrar sin cuenta: "Elige una cuenta". |
| CDT-08 | [x] | Abrir "Más detalles". | Muestra Nombre (placeholder automático tipo "CDT Bancolombia · 90 días"), N.º de certificado, Retención en la fuente (pista "Lo usual es 4 %…"), Renovación automática y Notas. |
| CDT-09 | [ ] | Crear el CDT 1 con "Ya tengo el CDT". | Aviso "CDT creado". No baja ninguna cuenta. Aparece en "Activos" con la insignia "Vencido — pendiente por liquidar", "Vence hoy", "Día 90 de 90" y el aviso arriba "Tienes 1 CDT vencido pendiente por liquidar: …". |
| CDT-10 | [ ] | Crear el CDT 2 con "Sale de una cuenta" (Cuenta de origen: Ahorros Bancolombia). | Ahorros Bancolombia baja $ 2.000.000; en Movimientos aparece "Apertura de CDT …" como transferencia (Automático). La tarjeta dice "Vigente", "Faltan 180 días", "Día 0 de 180". |
| CDT-11 | [ ] | Crear un CDT de 30 días con apertura H−20. | Insignia "Vence pronto" (faltan ≤ 15 días). |
| CDT-12 | [ ] | Tarjetas superiores. | "Invertido en CDTs activos" (con "N CDTs · el próximo vence el …"), "Intereses causados a hoy" (brutos), "Intereses netos al vencimiento", "Intereses ya recibidos". |
| CDT-13 | [ ] | "Editar" el CDT 2: plazo 360 días y monto $ 2.500.000. | Aviso "CDT actualizado". La tarjeta muestra el nuevo vencimiento; si el nombre era automático, pasa a "… · 360 días"; Ahorros Bancolombia baja $ 500.000 más (se ajusta el traslado de apertura). |
| CDT-14 | [ ] | "Eliminar" un CDT activo fondeado desde una cuenta → confirmar. | Aviso "CDT eliminado"; la cuenta de origen recupera el dinero. |
| CDT-15 | [ ] | "Liquidar" el CDT 1 (botón destacado por estar vencido). | Diálogo "Liquidar …": "El dinero llega a" = cuenta predeterminada; fecha = hoy (pista "Vence el …"); intereses brutos 283.382; retención (4 %) 11.335; resumen con Capital, Intereses netos (+272.047) y Total a recibir $ 10.272.047. |
| CDT-16 | [ ] | En ese diálogo, cambiar los intereses brutos a 280.000. | La retención se recalcula sola a 11.200. Si luego editas la retención a mano, ya no se recalcula. |
| CDT-17 | [ ] | Cambiar el destino a la Cajita A y pulsar "Liquidar CDT". | Aviso "CDT liquidado: $ … a Viaje". El CDT sale de Activos y aparece en "Liquidados" con fecha, "→ Viaje", total recibido e intereses netos. La cajita sube por el total. En Movimientos: Rendimiento (+bruto), Impuesto (retención) y la transferencia "Liquidación de …". |
| CDT-18 | [ ] | "Liquidar" un CDT vigente (no vencido), p. ej. el CDT 2. | La fecha por defecto es hoy y aparece el aviso "Liquidas antes del vencimiento…"; los intereses sugeridos son los causados a hoy. Cancelar. |
| CDT-19 | [ ] | En el diálogo de liquidar, poner una fecha futura (escribiéndola) o anterior a la apertura. | Rechazo: "La fecha de liquidación no puede ser futura" / "…no puede ser anterior a la apertura del CDT". |
| CDT-20 | [ ] | "Revertir" el CDT 1 en Liquidados → confirmar. | Aviso "Liquidación revertida"; vuelve a Activos como vencido; la cajita baja lo que había recibido y se borran los 3 movimientos de la liquidación. |
| CDT-21 | [ ] | Liquidar de nuevo el CDT 1 con "Renovar al liquidar" activado (el botón dice "Liquidar y continuar con la renovación"). | Tras liquidar, la URL pasa a `/cdts?renovar=…` y se abre "Renovar …" con: monto = lo recibido, fecha = la de liquidación, mismo plazo, tasa, entidad y retención, "El dinero sale de" = la cuenta destino. Recuerda confirmar la nueva tasa. |
| CDT-22 | [ ] | En la renovación, cambiar la tasa a 11 % y pulsar "Renovar CDT". | Aviso "CDT renovado"; la URL vuelve a `/cdts`; hay un CDT nuevo en Activos y el liquidado muestra "Renovado en …" (sin botón "Renovar"). La cuenta destino baja por el monto del nuevo CDT. |
| CDT-23 | [ ] | Liquidar otro CDT con "Renovar al liquidar" y cerrar la ventana de renovación sin guardar. | El CDT queda liquidado; la URL vuelve a `/cdts`. En Liquidados tiene el botón "Renovar", que abre el mismo formulario. |
| CDT-24 | [ ] | "Revertir" el CDT que se renovó (CDT-22). | Error "Este CDT se renovó en "…". Elimina primero ese CDT para revertir la liquidación." Tras eliminar el renovado, revertir funciona. |
| CDT-25 | [ ] | Crear un CDT con "Renovación automática" activada y liquidarlo. | El interruptor "Renovar al liquidar" viene activado por defecto. La tarjeta mostraba "Renovación automática". |
| CDT-26 | [ ] | Tarjeta: insignias y barra del plazo. | El estado usa ícono + texto; la barra tiene etiqueta accesible "Avance del plazo: N %". |
| CDT-27 | [ ] | Crear un CDT con "Pago de intereses" Mensual y fecha de apertura de hace 2 meses. En su tarjeta: **Registrar intereses** → confirmar los valores sugeridos. Repetir con el pago siguiente. | Los valores vienen del calendario (fecha, bruto, retención) y el neto llega a la cuenta elegida. La tarjeta muestra "Pagos de intereses recibidos 2 de N", "Por recibir al liquidar" y los intereses causados bajan. El CDT sigue con su capital. |
| CDT-28 | [ ] | Deshacer el segundo pago (botón junto a su monto). Luego **Liquidar** el CDT. | El pago desaparece y la cuenta baja ese neto. Al liquidar, aviso "Ya registraste $ … de intereses brutos en pagos periódicos" y los intereses sugeridos solo incluyen lo que falta. Liquidar en una fecha igual o anterior al último pago da error. |

---

## 10. Fase 6 — Fondos (FIC)

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| FIC-01 | [ ] | Abrir `/fondos` sin fondos. | "Aún no tienes fondos" con "Nuevo fondo". |
| FIC-02 | [ ] | Crear el Fondo (sección 2) con "Ya tengo saldo" ($ 1.000.000 "A la fecha" H−60). | Tarjeta con el saldo, insignia "Riesgo conservador", "Último extracto: Sin registrar", comisión "1,50 % · ≈ $ …/mes". |
| FIC-03 | [ ] | Crear otro fondo con "Lo fondeo ahora" (Desde la cuenta: Nequi, Monto $ 100.000). | Nequi baja $ 100.000; en Movimientos aparece la transferencia (Automático). Sin cuenta o monto: "Elige la cuenta de origen" / "Escribe el monto". |
| FIC-04 | [ ] | "Registrar extracto" en el Fondo. | "Fecha de corte" sugerida = último día del mes anterior. Saldo total $ 1.012.000 → aviso "Extracto guardado · rendimiento +$ 12.000". |
| FIC-05 | [ ] | Registrar un segundo extracto (fecha posterior, saldo $ 1.020.000). | Rendimiento +$ 8.000. En Movimientos aparecen los dos "Rendimiento" (Automático). |
| FIC-06 | [ ] | En el detalle, editar el **primer** extracto a $ 1.010.000. | El primero queda en +$ 10.000 y el segundo se recalcula a +$ 10.000; el saldo final sigue en $ 1.020.000. |
| FIC-07 | [ ] | Registrar un extracto con fecha futura, otro anterior a la apertura y otro en una fecha que ya tiene extracto. | Errores: "La fecha del extracto no puede ser futura", "…no puede ser anterior a la apertura del fondo", "Ya hay un extracto registrado en esa fecha". |
| FIC-08 | [ ] | Detalle del fondo (`Ver detalle`). | Tarjetas: Saldo, Rentabilidad E.A., Rendimientos acumulados, Aportes históricos, Retiros históricos, Comisión de administración. Dos gráficas separadas ("Saldo mes a mes" y "Rentabilidad E.A."), tabla "Extractos" y "Movimientos". |
| FIC-09 | [ ] | Descuadre: "Aportar" $ 50.000 al Fondo con fecha **anterior** al primer extracto. | Aparece el aviso "El saldo de la app no cuadra con el extracto del …" en el detalle y "El saldo no cuadra con un extracto" en la tarjeta de `/fondos`. |
| FIC-10 | [ ] | Pulsar "Recalcular rendimientos". | Aviso "Rendimientos recalculados"; el aviso desaparece y el saldo vuelve a coincidir con el último extracto. |
| FIC-11 | [ ] | "Retirar" del Fondo hacia Ahorros Bancolombia. | Aviso "Retiro registrado"; saldos ajustados. |
| FIC-12 | [ ] | Eliminar un extracto (papelera en la tabla). | "¿Eliminar el extracto del …?" → aviso "Extracto eliminado"; se borra su rendimiento y se recalculan los posteriores. |
| FIC-13 | [ ] | Editar el fondo (lápiz "Editar fondo" en el detalle): perfil y comisión. | Los cambios se ven en la tarjeta y el detalle. |
| FIC-14 | [ ] | Eliminar el fondo con aportes (botón de papelera "Eliminar fondo"). | Error "El fondo tiene aportes o retiros. Archívalo en lugar de borrarlo." Un fondo creado con "Ya tengo saldo" y solo extractos sí se elimina ("Fondo eliminado") y su página redirige a `/fondos`. |
| FIC-15 | [ ] | "Archivar fondo" → confirmar; luego "Restaurar". | Aviso "Fondo archivado": sale de los totales y aparece en "Archivados" en `/fondos`; el detalle dice "· Archivado". Al restaurar ("Fondo restaurado") vuelve. |
| FIC-16 | [ ] | Tarjetas superiores de `/fondos`. | "Total en fondos", "Rendimiento último mes" (últimos 30 días) y "Rendimiento acumulado registrado". |

---

## 11. Fase 7 — Inversiones

Usa la Cuenta de inversión y el Instrumento de la sección 2. Los montos esperados suponen que empiezas sin TRM.

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| INV-01 | [ ] | Abrir `/inversiones` sin cuentas de inversión. | "Aún no tienes cuentas de inversión" con "Nueva cuenta de inversión" y la tarjeta "¿Qué es un ETF?". |
| INV-02 | [ ] | "Nueva cuenta de inversión": Trii USD, moneda "Dólares (USD)". | Aviso "Cuenta de inversión creada". Tarjeta con "Efectivo disponible" US$ 0,00 y "Sin posiciones abiertas…". Arriba aparece "Registrar operación". |
| INV-03 | [ ] | Mirar la página sin TRM registrada. | Aviso "Tienes cuentas en dólares y no hay TRM registrada…" con "Registrar TRM"; la tarjeta de la cuenta dice "Sin TRM para pasar a pesos"; la tarjeta TRM dice "Sin registrar". |
| INV-04 | [ ] | En la cuenta, "Agregar dinero" desde Ahorros Bancolombia: 4.000.000 y monto recibido 1.000 USD. | Efectivo disponible US$ 1.000,00; Ahorros Bancolombia baja $ 4.000.000. Sin "Monto recibido" sale el error de REG-09. |
| INV-05 | [ ] | Tarjeta "TRM (dólar)" → "Actualizar": 4.000, hoy. | Aviso "TRM actualizada"; desaparece el aviso de INV-03; "Valor total" $ 4.000.000 y la cuenta muestra "≈ $ 4.000.000". |
| INV-06 | [ ] | "Instrumentos y precios" → "Nuevo instrumento": VOO, Vanguard S&P 500 ETF, ETF, USD. Luego intentar crear otro VOO. | Aviso "Instrumento creado"; aparece con "Sin precio registrado". El duplicado: "Ya tienes el instrumento VOO". |
| INV-07 | [ ] | "Registrar operación" → Compra, Trii USD, VOO, cantidad 1,5, precio 500, comisión 1. | El instrumento solo lista los de USD. Vista previa: "Sale de la cuenta" −US$ 751,00 y "Efectivo después" US$ 249,00. Aviso "Operación registrada". Posición: 1,5 VOO, costo prom. US$ 500,67, precio "de la última operación", valor US$ 750,00. |
| INV-08 | [ ] | Abrir otra compra de 1 VOO a 600. | Aviso en rojo "La cuenta quedaría en negativo…" (se puede guardar igual). Cancelar. |
| INV-09 | [ ] | Ícono de etiqueta ("Actualizar precio") en la fila de VOO: 550, hoy. | Aviso "Precio guardado"; precio "al <hoy>"; valor US$ 825,00; G/P no realizada +US$ 74,00 (+9,9 %). La tarjeta "Ganancia no realizada" muestra el equivalente en pesos (+$ 296.000). |
| INV-10 | [ ] | "Vender" en la fila de VOO. | Viene con Venta, Trii USD y VOO elegidos; "Tienes 1,5 unidades" y "Vender todo (1,5)". Con cantidad 2: aviso "Solo tienes 1,5 unidades" y al guardar "No tienes suficientes VOO…". |
| INV-11 | [ ] | Vender 0,5 VOO a 560 con comisión 0,5. | Entra +US$ 279,50. Ganancia realizada de la cuenta +US$ 29,17; quedan 1 VOO. |
| INV-12 | [ ] | "Registrar operación" → Dividendo VOO, bruto 3, retención 0,45. | Entra +US$ 2,55; "Dividendos recibidos" lo incluye (en pesos). |
| INV-13 | [ ] | "Operaciones recientes": editar la compra (lápiz) cambiando la cantidad a 2; luego borrar esa compra. | La edición se guarda ("Operación actualizada") y su nota se regenera ("Compra 2 VOO"). El borrado se rechaza si deja la venta sin unidades ("No tienes suficientes VOO…"). |
| INV-14 | [ ] | Vender todo lo que queda de VOO. | La fila desaparece de la tabla y aparece en "Posiciones cerradas (1)" con su ganancia realizada. |
| INV-15 | [ ] | Tarjeta "Distribución". | Dona con VOO y Efectivo (en pesos), leyenda con montos y porcentajes, tooltip al pasar el mouse. |
| INV-16 | [ ] | Editar VOO (lápiz en "Instrumentos y precios"). Crear un instrumento "PRUEBA" sin operaciones y eliminarlo. | En VOO "Cotiza en" está bloqueado ("Tiene operaciones…") y no hay botón de eliminar. PRUEBA se elimina ("Instrumento eliminado"). |
| INV-17 | [ ] | En la cuenta: "Editar" (moneda bloqueada), "Archivar" (con posiciones avisa que seguirán contando) y "Eliminar". | Eliminar una cuenta con movimientos: "La cuenta tiene movimientos. Archívala en lugar de borrarla." Archivada aparece con la insignia "Archivada" si aún tiene efectivo o posiciones. |
| INV-18 | [ ] | Celular (~390 px). | La tabla de posiciones pasa a lista compacta con "Vender" y "Actualizar precio"; las tarjetas laterales (TRM, Distribución, Instrumentos, ETF) van debajo. |

---

## 12. Fase 8 — Configuración

Seguridad (contraseña, 2FA, sesiones) está en la Fase 2 (AUTH-15 a 21). Aquí: pestañas, entidades, categorías y preferencias.

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| CFG-01 | [ ] | Abrir `/configuracion`, cambiar entre pestañas y recargar. Abrir `/configuracion?tab=xyz`. | Abre en "Seguridad". Al cambiar de pestaña la URL pasa a `?tab=entidades`, `categorias`, `recurrentes`, `telegram` o `preferencias` y al recargar se conserva. Con un valor inválido abre "Seguridad". En celular las 6 pestañas se ven en 2 filas. |
| CFG-02 | [ ] | "Entidades" → "Nueva entidad" (nombre y color). Luego otra con el mismo nombre. Editar una (lápiz). | "Entidad creada" / "Ya existe una entidad con ese nombre" / "Entidad actualizada". Cada entidad muestra cuántos productos (cuentas) tiene. |
| CFG-03 | [ ] | Eliminar una entidad que tiene cuentas. | "Entidad eliminada"; en `/cuentas` esas cuentas pasan al grupo "Sin entidad" (no se borran). |
| CFG-04 | [ ] | "Categorías": pestañas Gastos / Ingresos. "Nueva categoría" con ícono, color y palabras clave. Luego una con el mismo nombre. | "Categoría creada" y aparece con su ícono; el duplicado: "Ya existe una categoría con ese nombre". Al registrar un movimiento, la nueva aparece en la lista. |
| CFG-05 | [ ] | Archivar una categoría usada (botón de archivar) y luego restaurarla. | Archivada: ya no aparece al registrar, pero los movimientos viejos la conservan. Restaurada: vuelve a la lista. |
| CFG-06 | [ ] | "Preferencias" → cambiar "Cuenta predeterminada" a Nequi → "Guardar". | "Cuenta predeterminada actualizada"; "Guardar" se deshabilita si no cambias nada. "Registrar" trae Nequi y en `/cuentas` la insignia "Predeterminada" pasa a Nequi. Solo aparecen bancos, billeteras y efectivo. |
| CFG-07 | [ ] | "Preferencias" → "Tu usuario". | Muestra el usuario y el nombre con el que se creó. |

---

## 13. Fase 9 — Resumen

Página principal (`/resumen`). Con los datos de la sección 2 registrados este mes: ingreso 6.667.000 y gasto 45.000.

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| RES-01 | [x] | Con una base vacía (solo el usuario), abrir `/resumen`. | "Hola, \<tu nombre\>" y "Así van tus finanzas en \<mes\>". Tarjetas en $ 0 y cada bloque con su mensaje vacío ("Registra ingresos y gastos…", "No hay gastos registrados este mes.", "Crea tus cuentas…", "Aún no hay saldos para repartir.", "Ningún CDT vence…", "Ninguna cajita tiene meta…", "Aún no hay movimientos."). |
| RES-02 | [ ] | Selector de mes: flecha izquierda, luego derecha. Abrir `/resumen?mes=2099-01` y `/resumen?mes=abc`. | La URL pasa a `?mes=AAAA-MM` y todo cambia a ese mes; en el mes actual la flecha derecha está deshabilitada. Los valores inválidos o futuros muestran el mes actual. |
| RES-03 | [ ] | Tarjetas del mes con los datos de la sección 2. | Ingresos $ 6.667.000, Gastos $ 45.000, Ahorro neto +$ 6.622.000, Tasa de ahorro 99,3 %. Cada tarjeta compara con el mes anterior con signo y texto ("+12 % vs nov 26", "Igual que…", "+5 pts vs…"). |
| RES-04 | [ ] | Comparar con Movimientos → "Este mes". | Ingresos y gastos coinciden con las tarjetas del Resumen (rendimientos, impuestos y traslados no cuentan). |
| RES-05 | [ ] | "Ingresos vs gastos". | Barras de 12 meses: ingresos en morado y gastos en naranja, con leyenda y tooltip al pasar el mouse. "Ver como tabla" muestra los mismos valores por mes. |
| RES-06 | [ ] | "Gastos por categoría". | Dona con máximo 6 categorías + "Otros", lista con montos y porcentajes y el total en el centro (igual a "Gastos del mes"). |
| RES-07 | [ ] | "Patrimonio hoy" y "Evolución del patrimonio". | Patrimonio = cuentas + cajitas (estimado de hoy) + CDTs + fondos + inversiones (efectivo + posiciones × TRM). El último punto de la gráfica es ese mismo valor. Con un CDT activo, la tarjeta dice "Sin contar $ … causados en CDTs". |
| RES-08 | [ ] | "Distribución del patrimonio": pestañas "Por tipo" y "Por entidad". | Las dos donas suman el mismo total; "Sin entidad" agrupa, por ejemplo, Efectivo. |
| RES-09 | [ ] | "Próximos vencimientos" con el CDT 1 (vence hoy) y el CDT de 30 días (CDT-11). | El CDT 1 dice "Vencido — pendiente por liquidar" (con ícono); el otro "Vence el … · faltan N días", con el total y los intereses netos. "Ver CDTs" lleva a `/cdts`. |
| RES-10 | [ ] | "Metas de ahorro" con la Cajita B (meta $ 2.000.000). | Barra con porcentaje y "Faltan $ …"; ordenadas de menor a mayor avance; el nombre enlaza a la cajita. |
| RES-11 | [ ] | "Últimos movimientos". | Los 8 más recientes; los gastos con "−" y los ingresos con "+"; las transferencias como "Cuenta A → Cuenta B". "Ver todos" lleva a Movimientos. |
| RES-12 | [ ] | Con una cuenta en USD y sin TRM (MOV-25 o INV-03). | Aviso "Hay montos en dólares sin TRM registrada…" con enlace a Inversiones; al registrar la TRM desaparece. |
| RES-13 | [ ] | Ir a un mes anterior con datos. | Tarjetas y dona de ese mes; la evolución dice "hasta \<mes\>" y termina en ese mes; "Patrimonio hoy" sigue siendo el de hoy. |
| RES-14 | [ ] | Celular (~390 px) y modo oscuro. | Tarjetas apiladas, gráficas legibles (sin texto encimado), selector de mes usable; colores de las gráficas visibles en modo oscuro. |

---

## 14. Fase 10 — Tableros

`/tableros` → "Comparar por categoría" (paso 10.1), "Rentabilidad de tus productos" (paso 10.2), el filtro de rango con "Flujo de caja" y "Top de gastos" (paso 10.3) y la página final con navegación por secciones (paso 10.4). Para verificar montos, registra en la Cuenta 1: Mercado 100.000 el día 5
de este mes, Mercado 80.000 el día 10 del mes anterior, Mercado 50.000 el día 20 del mes anterior y Restaurantes 30.000 el
día 3 del mes anterior (los ejemplos suponen que hoy es día 15 o después; si no, ajusta las fechas).

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TAB-01 | [ ] | Abrir `/tableros`. | "Comparar por categoría" en "Mes vs mes" y "Gastos": mes actual contra el anterior, ambos "· hasta el \<día de hoy\>" (aviso de período en curso). La flecha "siguiente" está deshabilitada. |
| TAB-02 | [ ] | Con los datos de arriba, mirar Mercado y Restaurantes en la tabla. | Mercado: este mes $ 100.000 vs $ 80.000 (el gasto del día 20 no cuenta porque se corta en el mismo día), diferencia +$ 20.000 (+25 %). Restaurantes: anterior $ 30.000. Cada diferencia lleva flecha y signo (sin verde/rojo). Fila Total al final. |
| TAB-03 | [ ] | Flecha "anterior" (mes pasado). | Meses completos (sin "hasta el"): ahora el Mercado del mes anterior incluye el gasto del día 20 ($ 130.000). La URL queda con `?comparar=mes&tipo=gastos&periodo=AAAA-MM`. |
| TAB-04 | [ ] | "Año vs año". | Año actual "· hasta el dd/mm" contra el mismo tramo del año anterior; Mercado incluye los tres gastos de arriba ($ 230.000). La flecha "anterior" compara años completos. |
| TAB-05 | [ ] | "Ingresos". | La misma comparación con categorías de ingreso (Salario, etc.). Sin datos: "No hay ingresos registrados en …". |
| TAB-06 | [ ] | Gráfica de barras. | Barras horizontales por categoría: período actual en morado y anterior en gris, con leyenda y tooltip. Con más de 8 categorías, muestra las 8 mayores y el aviso "la tabla tiene las N". |
| TAB-07 | [ ] | Abrir `/tableros?periodo=2099-01` y `/tableros?comparar=anio&periodo=1999`. Revisar en celular (~390 px). | Los valores inválidos o futuros muestran el período actual. En celular los controles se acomodan en varias filas y la tabla se desplaza horizontalmente sin romper la página. |
| TAB-08 | [ ] | Sección "Rentabilidad de tus productos" sin cajitas, CDTs ni fondos. | "Aún no tienes cajitas, CDTs ni fondos…". |
| TAB-09 | [ ] | Con los datos de la sección 2 (Cajitas A y B, CDT 1 y Fondo). | Un recuadro por tipo (Cajitas, CDTs, Fondos) con la E.A. promedio ponderada por saldo, el saldo y los rendimientos, y uno "Total". CDTs con solo el CDT 1: 12,00 %. Cajitas: promedio entre la tasa vigente de A (8,5 %) y B (9 %) según sus saldos. |
| TAB-10 | [ ] | Gráfica "E.A. por producto". | Barras de mayor a menor E.A., coloreadas por tipo (cajitas morado, CDTs verde, fondos naranja) con leyenda si hay 2+ tipos; tooltip "x % E.A.". |
| TAB-11 | [ ] | Tabla de productos activos. | El nombre enlaza a su detalle (cajita o fondo) o a `/cdts`. "Rendimientos registrados" de la Cajita A = lo registrado en CAJ-10 (+$ 14.000); "Causado sin registrar" ≈ el estimado de las cajitas y el interés causado de los CDTs activos. |
| TAB-12 | [ ] | Liquidar el CDT 1 (CDT-17) y volver a `/tableros`. | Sale de la tabla de activos y aparece en "Productos cerrados (1)" con +$ 272.047 (intereses − retención); ese valor sigue sumando en los rendimientos de CDTs y del Total. |
| TAB-13 | [ ] | Filtro de rango (arriba de todo): pulsar cada atajo; luego "Desde" / "Hasta" + "Aplicar" con fechas invertidas o futuras. | Atajos: Últimos 3, 6 y 12 meses, Este año, Año anterior; el activo queda resaltado y la URL lleva `desde=AAAA-MM&hasta=AAAA-MM`. Por defecto: últimos 12 meses. Invertidas se ordenan; lo futuro se acota al mes actual; más de 60 meses se recorta. |
| TAB-14 | [ ] | Elegir "Año vs año" e "Ingresos" en la comparación y luego cambiar el rango (y al revés). | Cada sección conserva lo elegido en la otra (la URL mantiene ambos grupos de parámetros). |
| TAB-15 | [ ] | "Flujo de caja" con un rango que incluya los datos de la sección 2. | Recuadros: Ingresos y Gastos del rango (con "≈ … al mes"), Ahorro neto con signo y su tasa de ahorro, y "Meses en déficit" (N de M). Coinciden con sumar los meses del Resumen. |
| TAB-16 | [ ] | Gráfica de ahorro neto. | Una barra por mes: morado hacia arriba si sobró, naranja hacia abajo si faltó, con línea en cero, leyenda y tooltip con signo (+/−). |
| TAB-17 | [ ] | "Detalle por mes". | Tabla con Ingresos, Gastos, Neto, Tasa de ahorro y Acumulado; el último acumulado es igual al Ahorro neto total. Viene abierta si el rango es de 6 meses o menos. |
| TAB-18 | [ ] | "Top de gastos". | Los 10 gastos individuales más grandes del rango, de mayor a menor, con fecha · categoría · cuenta y su % del gasto total. Un gasto en USD se ordena por su valor en pesos (TRM al cierre de su mes) y muestra también el monto en USD. |
| TAB-19 | [ ] | Con un usuario sin ingresos, gastos, cajitas, CDTs ni fondos, abrir `/tableros`. | Un solo estado vacío "Aún no hay datos para tus tableros" con accesos a Cajitas, CDTs y Fondos (sin secciones vacías). |
| TAB-20 | [ ] | Navegación "Secciones de la página" (debajo del título) en escritorio y celular (~390 px). | Los botones Flujo de caja, Top de gastos, Comparar por categoría y Rentabilidad llevan a su sección sin que el encabezado fijo tape el título; en celular la fila se desplaza horizontalmente y todas las secciones se apilan sin scroll horizontal de la página. |

---

## 15. Fase 11 — Recurrentes

`/configuracion?tab=recurrentes`. Ejemplos con la Cuenta 1 (Ahorros Bancolombia).

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| REC-01 | [ ] | Abrir la pestaña "Recurrentes" sin reglas. | "Aún no tienes recurrentes…" y el botón "Nuevo recurrente" (deshabilitado si no hay cuentas de banco, billetera, efectivo o cajitas). |
| REC-02 | [ ] | "Nuevo recurrente": Gasto, "Arriendo", $ 1.500.000, Ahorros Bancolombia, Mensual, primera fecha = el día 31 de hace 2 meses. | La vista previa dice "Al guardar se crearán 2 movimientos pendientes (desde el …)" y muestra las próximas 3 fechas. Al guardar: "Recurrente creado · 2 movimientos creados"; en Movimientos aparecen 2 gastos "Arriendo" con origen Automático y la cuenta baja $ 3.000.000. |
| REC-03 | [ ] | Guardar sin nombre; luego con "Hasta" anterior a la próxima fecha. | "Ponle un nombre (ej. Arriendo)" / "La fecha final no puede ser anterior a la próxima fecha". La categoría solo ofrece las del tipo elegido (Gasto o Ingreso). |
| REC-04 | [ ] | "Poner al día" dos veces seguidas. | Con todo al día: "Todo está al día"; nunca se duplican movimientos. |
| REC-05 | [ ] | "Pausar" el Arriendo; luego "Reanudar". | En pausa: insignia "En pausa" y sin "Próximas". Al reanudar, la próxima fecha queda desde hoy: no se crean los movimientos del tiempo en que estuvo en pausa. |
| REC-06 | [ ] | Editar (lápiz) el Arriendo: monto $ 1.600.000. | "Recurrente actualizado"; los movimientos ya creados siguen en $ 1.500.000; los siguientes saldrán por $ 1.600.000. |
| REC-07 | [ ] | Crear uno Semanal con primera fecha hace 3 semanas y "Hasta" hace 1 semana. Luego editarlo dejando "Hasta" vacío y una próxima fecha futura. | Crea los movimientos hasta la fecha final y queda con la insignia "Terminado" (sin botón Pausar/Reanudar). Al editarlo sin fin vuelve a estar activo. |
| REC-08 | [ ] | Eliminar un recurrente → confirmar. | "Recurrente eliminado"; los movimientos que ya creó siguen en Movimientos. |
| REC-09 | [ ] | Archivar la cuenta de un recurrente activo y pulsar "Poner al día". | Aviso "… en pausa porque su cuenta está archivada" e insignia "En pausa · cuenta archivada". |
| REC-10 | [ ] | Mensual con primera fecha el 31 de un mes próximo. | "Próximas" muestra el 31, el último día de febrero (28/29) o del mes de 30 días, y vuelve al 31. |
| REC-11 | [ ] | Ingreso "Salario" con frecuencia "Quincenal (cada 14 días)". | Las próximas fechas van cada 14 días (no los días 15 y 30). |

---

## 16. Fase 12 — Telegram

Necesitas un bot de pruebas y `npm run bot:dev` corriendo (ver [DEPLOYMENT.md](DEPLOYMENT.md), sección 4.3). Pestaña
`/configuracion?tab=telegram`.

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TG-01 | [ ] | Sin `TELEGRAM_BOT_TOKEN` en `.env`, abrir la pestaña "Telegram". | Explica cómo activarlo (BotFather, token, `npm run bot:dev` o `telegram:set-webhook`). |
| TG-02 | [ ] | Con el token y `npm run bot:dev` corriendo, abrir la pestaña. | "Bot: @tu_bot" con "Abrir en Telegram". Sin `TELEGRAM_WEBHOOK_SECRET` aparece un aviso de que en producción hace falta. "Aún no hay chats vinculados". |
| TG-03 | [ ] | "Generar código". Esperar a que venza (o revisar la cuenta regresiva). | Código de 8 caracteres en grande, botón para copiar `/vincular CODIGO` y "Vence en 9:59…". Al vencer vuelve el botón "Generar otro código". |
| TG-04 | [ ] | "Abrir el bot y vincular" → en Telegram, "Iniciar". Luego "Ya lo vinculé: actualizar". | El bot responde "¡Listo, \<tu nombre\>! ✅ Este chat quedó vinculado." con la ayuda. En la app el chat aparece en "Chats vinculados" (@usuario y fecha). |
| TG-05 | [ ] | En otro chat o tras desvincular: enviar `/vincular CODIGO` a mano; repetir con el mismo código; enviar `/vincular ABC`. | Vincula. Repetido: "Ese código no existe o ya se usó…". Inválido: "Ese código no es válido. Revisa que tenga 8 caracteres." |
| TG-06 | [ ] | Enviar `g 25k almuerzo`. | Responde con el resumen ($ 25.000, Restaurantes por la palabra "almuerzo", la cuenta predeterminada, hoy) y botones "↩️ Deshacer" y "🏷️ Cambiar categoría". En Movimientos aparece con origen Telegram. |
| TG-07 | [ ] | `gasto 18.500 uber #transporte @nequi` y `i 1,5M freelance ayer`. | El primero: Transporte en Nequi. El segundo: ingreso de $ 1.500.000 con fecha de ayer. |
| TG-08 | [ ] | En un movimiento: "Cambiar categoría" → elegir otra; luego "Deshacer". Registrar otro y enviar `/deshacer`. | La categoría cambia en la app; deshacer lo borra (desaparece de Movimientos). |
| TG-09 | [ ] | `/saldo`, `/resumen`, `/ultimos`, `/cuentas`, `/categorias`, `/ayuda`; abrir el menú "/" del chat. | Cada uno responde con sus datos; el menú lista los comandos con su descripción. Un texto sin monto ("hola"): sin `ANTHROPIC_API_KEY`, "No entendí el monto 🤔…"; con la IA activa, "Solo sé registrar gastos, ingresos y pagos de tarjeta 🙂…" (texto de la Fase 18). |
| TG-10 | [ ] | En la app, "Desvincular" el chat → confirmar. Escribir al bot. | "Chat desvinculado"; el bot responde "Este chat no está vinculado 🔒…" y no registra nada. |
| TG-11 | [ ] | Agregar el bot a un grupo y escribirle. | "Solo funciono en chats privados 🔒." |
| TG-12 | [ ] | `npm run telegram:set-webhook -- --info` con el bot de pruebas; luego `npm run telegram:set-webhook` con `APP_URL=http://localhost:3000`. | `--info` muestra "Webhook actual: (ninguno…)". Sin `TELEGRAM_WEBHOOK_SECRET`: "✗ Falta TELEGRAM_WEBHOOK_SECRET…"; con el secreto y sin HTTPS: "✗ Telegram exige HTTPS…". Necesita conexión con Telegram. (El registro real se prueba al publicar, Fase 16.) |

---

## 17. Fase 13 — Cron diario

Con `npm run dev` corriendo. En otra terminal: `source .env` (carga `CRON_SECRET`). Ver
[DEPLOYMENT.md](DEPLOYMENT.md), sección 4.4.

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| CRON-01 | [ ] | `curl -s -w " %{http_code}" localhost:3000/api/cron/daily` (sin encabezado) y con `-H "Authorization: Bearer otro"`. | `{"ok":false,"error":"No autorizado"} 401` en ambos. |
| CRON-02 | [ ] | Crear o editar una regla la pone al día en el acto, así que hay que simular el paso del tiempo: `npm run db:studio` → tabla **RecurringRule** → en una regla activa cambiar `nextDate` a una fecha pasada sin movimiento de esa regla (p. ej. hace 3 días) → guardar. Correr `curl -s -H "Authorization: Bearer $CRON_SECRET" localhost:3000/api/cron/daily` dos veces. | 1.ª: `"ok":true` y `recurring.data.created` ≥ 1; el movimiento aparece en Movimientos con origen "Automático" y la próxima fecha de la regla avanzó. 2.ª: `created` 0 (no duplica). |
| CRON-03 | [ ] | Con el bot vinculado (`npm run bot:dev` no es necesario) y un CDT activo que venza hoy, en 3 días o ya vencido: correr el cron. | Llega "🔔 Recordatorio de CDTs" con el CDT en el bloque que corresponde y el enlace a /cdts. `cdtReminders.data.messagesSent` 1. Correrlo otra vez el mismo día: no llega otro mensaje (`alreadySent` 1). |
| CRON-04 | [ ] | Generar un código de vinculación en Configuración → Telegram, esperar a que venza (10 min) y correr el cron. | `cleanup.data.expiredCodes` ≥ 1. |

---

## 18. Fase 18 — Tarjetas

Tarjetas de crédito y débito: pantalla `/tarjetas`, registrar con tarjeta, extractos, pagos, Resumen, Tableros,
Telegram y cron. Para los casos de extracto, crea una tarjeta de crédito "registrada desde" hace dos meses con un día
de corte ya pasado este mes o el anterior (así hay un corte cerrado). La prueba automática `e2e/cards.spec.ts`
cubre el camino crear → gasto → extracto → pago mínimo; estos casos revisan el resto a mano.

### 18.1 Pantalla Tarjetas (`/tarjetas`)

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TAR-01 | [ ] | Mirar el menú en escritorio y en el celular ("Más"). Sin tarjetas, abrir `/tarjetas`. | "Tarjetas" aparece después de "Cuentas". Sin tarjetas: "Aún no tienes tarjetas" con el botón "Nueva tarjeta". |
| TAR-02 | [ ] | "Nueva tarjeta" → Crédito: escribir `12a4` en los últimos 4 dígitos, día de corte `0`, "Día fijo del mes" con `32`; luego datos válidos (nombre, Visa, `4321`, cupo $ 5.000.000, deuda actual $ 800.000, corte 15, pago 15 días después) → "Crear tarjeta". | Solo se pueden escribir números en los 4 dígitos y con menos de 4 sale "Escribe solo los últimos 4 dígitos (4 números)"; "El día de corte debe estar entre 1 y 31"; el día fijo 32 da error. Válida: "Tarjeta creada"; la tarjeta muestra "Debes $ 800.000", la barra "16 % de $ 5.000.000", el próximo corte y la fecha límite. El diálogo dice que nunca se guarda el número completo, la fecha de vencimiento ni el código de seguridad. |
| TAR-03 | [ ] | "Nueva tarjeta" → Débito: abrir "Cuenta que debita". Crearla. | Solo ofrece cuentas de banco y billeteras activas. Queda en "Tarjetas de débito" con "debita de \<cuenta\>" y "gastado este mes". |
| TAR-04 | [ ] | Crear otra tarjeta con el mismo nombre (con otra mayúscula o sin tilde). | "Ya tienes una tarjeta con ese nombre". |
| TAR-05 | [ ] | Menú "⋯" → Editar: cambiar el nombre y el cupo. | "Tarjeta actualizada"; cambian el nombre (también en Cuentas → "Tarjetas de crédito (deudas)") y el porcentaje usado. Con una deuda mayor al cupo, la barra se pone roja y dice "sobre el cupo". |
| TAR-06 | [ ] | Detalle de la tarjeta → "Fechas de corte" → "Cambiar fechas": corte 20, "Día fijo del mes" 5, aplica desde mañana. Luego intentar una fecha anterior al registro de la tarjeta y otra en o antes de un extracto cerrado. Borrar la regla nueva (papelera). | La regla nueva queda "Programada" y la actual "Vigente" (cambia mañana). Errores: "La tarjeta se registra desde el …" y "Ya hay un extracto cerrado el …: la nueva fecha debe aplicar después". La primera regla no tiene papelera. |
| TAR-07 | [ ] | Menú "⋯" → Archivar; luego Restaurar. Intentar Eliminar una tarjeta con movimientos y otra recién creada sin movimientos. | Archivada: pasa a "Archivadas" y su deuda sale del total. Con movimientos: "La tarjeta tiene movimientos. Archívala en lugar de borrarla."; sin movimientos se elimina (la de crédito, con su cuenta). |
| TAR-08 | [ ] | Detalle de una tarjeta de crédito con movimientos de varios meses. Abrir "Ver como tabla" bajo "Deuda al cierre de cada mes" y tocar la fecha de un extracto en "Extractos". | La tabla repite los valores de la gráfica. La fecha lleva a Movimientos filtrado por la cuenta de la tarjeta y las fechas del periodo. "Movimientos del periodo" lista lo del periodo abierto. |
| TAR-09 | [ ] | Detalle de una tarjeta de débito. | "Gastado este mes con la tarjeta", "Cuenta que debita" y "Movimientos con la tarjeta". |

### 18.2 Registrar con tarjeta y Movimientos

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TAR-10 | [ ] | "Registrar" → Gasto → abrir "Pagar con". Elegir la tarjeta de crédito y guardar. | Grupos "Tarjetas de crédito", "Tarjetas de débito" (con su cuenta) y las cuentas; la cuenta de la tarjeta de crédito no se repite como cuenta. La deuda de la tarjeta sube y el saldo del banco no cambia. |
| TAR-11 | [ ] | Gasto con la tarjeta de débito. Cambiar el tipo a Ingreso y a Transferencia. | Sale de la cuenta del banco. En Ingreso y Transferencia el campo vuelve a ser "Cuenta" / "Desde" (sin tarjetas de débito). |
| TAR-12 | [ ] | Movimientos: buscar las filas anteriores; filtro "Tarjeta"; editar una; descargar el CSV. | Insignia "•••• 4321" (o el nombre) en la fila. El filtro agrupa Crédito y Débito (también archivadas). Al editar, "Pagar con" trae la tarjeta. El CSV tiene la columna "Tarjeta". |
| TAR-13 | [ ] | Movimientos → Registrar una transferencia de una cuenta hacia la tarjeta de crédito. Luego editarla hacia otra cuenta. | Cuenta como abono: baja la deuda y el estado del extracto cambia. Al cambiar el destino deja de contar como pago de la tarjeta. |
| TAR-14 | [ ] | Cuentas. | Sección "Tarjetas de crédito (deudas)" con "Debes $ X" de cada una (enlaza a su pantalla) y en el encabezado "· Debes $ X en tarjetas de crédito"; el saldo disponible no la resta. |
| TAR-15 | [ ] | Configuración → Recurrentes → "Nuevo recurrente": Gasto "Streaming" con la tarjeta de crédito; cambiar a Ingreso. | El campo dice "Cuenta o tarjeta de crédito" y ofrece la tarjeta; al pasar a Ingreso la tarjeta desaparece de la lista (y se quita si estaba elegida). Los movimientos que crea llevan la tarjeta. |

### 18.3 Extractos y pagos

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TAR-16 | [ ] | Tarjeta con un corte ya pasado y sin extracto registrado. Mirar la tarjeta y abrir "Registrar extracto". | La tarjeta muestra "Extracto del \<corte\>" con la insignia "Estimado" y "Pago mínimo: Sin registrar". El diálogo lista solo cortes ya pasados (nunca el de hoy) con su saldo; con un mínimo mayor al saldo: "El pago mínimo no puede ser mayor que el saldo del extracto". |
| TAR-17 | [ ] | "Pagar tarjeta" antes de registrar el mínimo. | "Pago mínimo" deshabilitado con "Registra el mínimo del extracto". "Pago total del extracto" y "Pago total de la deuda" con sus montos; el texto aclara que pagar la tarjeta es una transferencia, no un gasto. |
| TAR-18 | [ ] | Registrar el mínimo del banco → "Pagar tarjeta" → "Pago mínimo" desde una cuenta → "Registrar pago". | Monto prellenado; aviso "Pago de $ X registrado" con "Deshacer". La tarjeta queda "Mínimo cubierto" y la insignia "Estimado" desaparece. |
| TAR-19 | [ ] | "Abono" por menos del mínimo pendiente. | Antes de pagar aparece "Es menos que el pago mínimo pendiente (…): el banco puede cobrar intereses de mora"; se puede pagar igual y el estado queda "Pago parcial". |
| TAR-20 | [ ] | "Pago total del extracto"; luego "Pago total de la deuda" con compras después del corte; luego abrir "Pagar tarjeta" otra vez. | Estado "Pagado"; "Pago mínimo" y "Pago total del extracto" quedan deshabilitados ("Ya está cubierto", "El extracto ya está pagado"). Sin deuda: "La tarjeta no tiene deuda por pagar." |
| TAR-21 | [ ] | "Deshacer" en el aviso de un pago; otro pago borrado desde Movimientos. | "Pago deshecho": la deuda vuelve a subir y el estado del extracto se recalcula. Igual al borrarlo en Movimientos. |
| TAR-22 | [ ] | Menú "⋯" → "Cargo del banco": Intereses $ 28.000; luego "Devolución o reverso" $ 50.000 (con la categoría "Reembolsos" creada). | "Registrado". Los intereses suben la deuda, salen en Movimientos como "Comisión" ("Intereses · \<tarjeta\>") y no suman a "Gastos del mes". La devolución baja la deuda y es ingreso en "Reembolsos". |
| TAR-23 | [ ] | Menú "⋯" → "Cuadrar deuda": escribir lo que dice el banco (más y luego menos). | "La deuda subió $ X" / "La deuda bajó $ X"; queda un ajuste en Movimientos. El diálogo recomienda "Cargo del banco" para intereses o cuota de manejo. |

### 18.4 Resumen y Tableros

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TAR-24 | [ ] | Resumen con una tarjeta de crédito con deuda. | Widget "Tarjetas": "Debes en 1 tarjeta" (solo cuenta las que tienen deuda), "Próximo pago" con "Pago mínimo antes del …" (o "Total del extracto") y, si hay vencidos, "1 extracto vencido sin cubrir el mínimo" con ícono. |
| TAR-25 | [ ] | Resumen: "Patrimonio hoy" y "Distribución del patrimonio" (Por tipo y Por entidad), con el banco y la tarjeta de la misma entidad. | "Activos $ … − deudas $ …"; el centro de la dona dice "Activos" y debajo "Deudas de tarjetas de crédito: −$ X · Patrimonio: $ Y". La entidad del banco muestra su saldo completo (la deuda no lo achica). La evolución del patrimonio termina en el mismo valor. |
| TAR-26 | [ ] | Mes con una compra con tarjeta de crédito, el pago de la tarjeta e intereses. Comparar "Gastos del mes" y Tableros → "Flujo de caja". | Cuenta la compra una sola vez; el pago (transferencia) y los intereses no suman a los gastos. |
| TAR-27 | [ ] | Tableros → "Tarjetas" (también en la barra de secciones). Abrir "Ver como tabla" de las tres gráficas y cambiar el rango de meses. | "Gastado con tarjetas", "Intereses y cuotas de manejo" y "Deuda al final del rango"; gráficas "Gasto por tarjeta", "Intereses y cuotas de manejo" y "Deuda de las tarjetas de crédito" con sus tablas. Al cambiar el rango, cada tarjeta conserva su color. Los ejes no mezclan "K" y "k". |

### 18.5 Telegram y cron

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TAR-28 | [ ] | En el bot: `g 25k almuerzo @4321` (débito), `g 80k mercado @visa` (crédito), `10000 pan @<cuenta del banco>`. | Los dos primeros responden con "💳 \<tarjeta\> •••• …" (el de débito sale de su cuenta; el de crédito sube la deuda). El tercero usa la cuenta, aunque haya una tarjeta de débito con un nombre parecido. |
| TAR-29 | [ ] | `/tarjetas` y `/ayuda`; abrir el menú "/". | Cada tarjeta de crédito con "Debes", "Cupo disponible", "Próximo corte", el extracto (o "(estimado)"), "Fecha límite", "Pago mínimo" y su estado; las de débito aparte. La ayuda tiene la sección "Tarjetas" y el menú incluye /tarjetas y /pagar. |
| TAR-30 | [ ] | `pago tarjeta visa minimo @<cuenta>` → "✅ Pagar"; en el mensaje de confirmación, "↩️ Deshacer". Repetir y usar `/deshacer`. | "💳 ¿Registro este pago?" con tipo, monto, cuenta de origen, fecha y extracto; nada se paga hasta tocar "✅ Pagar". Luego "✅ Pago registrado" y la deuda baja en la app; "Deshacer" y `/deshacer` lo eliminan ("↩️ Pago eliminado"). |
| TAR-31 | [ ] | `pago tarjeta visa`, `pago tarjeta visa minimo` sin mínimo registrado, `pago tarjeta visa 9 millones`, y con dos tarjetas de crédito `pago tarjeta deuda`. | La ayuda de pagos; "Registra el pago mínimo del extracto del …"; "El pago supera la deuda de la tarjeta (…)"; la lista de tarjetas para elegir. `pagué 12000 parqueadero` sigue siendo un gasto. |
| TAR-32 | [ ] | Tarjeta con un corte pasado sin extracto (ver CRON-02 para simular fechas con `db:studio`). Correr el cron dos veces. | 1.ª: `statements.data.created` ≥ 1 y el extracto aparece (sin "Estimado"). 2.ª: `created` 0 (recalcula, no duplica). Un extracto con datos del banco no cambia. |
| TAR-33 | [ ] | Configuración → Preferencias → "Recordatorios de tarjetas": elegir "3 días antes" → "Guardar". Con el bot vinculado y una tarjeta cuya fecha límite sea en ≤ 3 días (mínimo sin cubrir), correr el cron dos veces; luego "No enviar recordatorios" y repetir otro día. | "Recordatorios actualizados". Llega "🔔 Recordatorio de tarjetas" con "Vencen pronto" (o "Vencen hoy" / "Vencidos sin cubrir el mínimo"), el monto y el ejemplo `pago tarjeta … minimo`; la 2.ª corrida no envía otro. Apagado: "Recordatorios apagados" y no llega nada. |

### 18.6 Celular, modo oscuro y datos sensibles

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TAR-34 | [ ] | A ~390 px: `/tarjetas`, el detalle y los diálogos "Nueva tarjeta", "Pagar tarjeta" y "Fechas de corte". | Sin scroll horizontal; las opciones de pago se leen completas; los diálogos tienen scroll interno y el botón **+** no tapa "Registrar pago". |
| TAR-35 | [ ] | Modo oscuro en `/tarjetas`, el detalle, Resumen y Tableros. | Estados con ícono y texto legibles (Pendiente, Mínimo cubierto, Pago parcial, Pagado, Vencido, Estimado); barra del cupo visible (roja sobre el cupo); gráficas y tablas con buen contraste. |
| TAR-36 | [ ] | Revisar todos los formularios de tarjetas. | En ninguno se pide el número completo de la tarjeta, la fecha de vencimiento del plástico ni el código de seguridad; los últimos 4 dígitos son opcionales. |

### 18.7 Compras a cuotas (paso 18.13)

Usa una tarjeta con corte el 15 y una compra de $ 1.200.000 con fecha del mes anterior (antes del corte), más una
compra normal de $ 150.000 en el mismo periodo. La prueba de integración `src/modules/cards/installments.int.test.ts`
cubre el libro (intereses, extractos, editar y borrar); estos casos revisan la pantalla.

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TAR-37 | [ ] | Detalle de la tarjeta → "Compras a cuotas" → "Diferir una compra": elegir la de $ 1.200.000, 6 cuotas, tasa 26,8242, "Abono fijo a capital". Probar también tasa 0 y "Cuota fija" antes de guardar → "Diferir". | La vista previa cambia al escribir: "Primera cuota: $ 224.000 (capital $ 200.000 + intereses $ 24.000)", "Última cuota", "Intereses de toda la compra: $ 84.000 · 2,0000 % M.V."; con 0 "Sin intereses"; con cuota fija una sola cuota igual. Al guardar: "Compra diferida a cuotas" y la fila con "1 de 6 facturadas", "26,82 % E.A. / 2,0000 % M.V.", la próxima cuota y "Por facturar $ 1.000.000". |
| TAR-38 | [ ] | Mirar **Debes**, el extracto del último corte y Movimientos de la tarjeta. | **Debes** = las dos compras + los intereses causados, con "Incluye $ … diferido a cuotas, aún sin facturar". El extracto = compra normal + cuota 1 ("Incluye cuotas: $ 224.000"). En Movimientos, "Intereses cuota 1/6 · …" como Comisión automática el día del corte. "Pago total del extracto" sugiere solo lo facturado. |
| TAR-39 | [ ] | Menú ⋯ de la compra → "Tabla de amortización"; luego "Cambiar cuotas o tasa" a 12 cuotas. | La tabla muestra cada cuota con corte, capital, intereses, cuota y saldo, las ya facturadas marcadas y los totales. Tras el cambio: "Cuotas actualizadas", "de 12" y los intereses en Movimientos dicen "…/12" con los montos nuevos. |
| TAR-40 | [ ] | Menú ⋯ → "Ya la pagué completa" con la fecha de hoy; después "Deshacer pago anticipado". | "Compra marcada como pagada"; la fila dice "Pagada por anticipado", "Por facturar $ 0" y sin próxima cuota; en la tabla las cuotas siguientes salen tachadas. Al deshacer: "Las cuotas siguen vigentes" y vuelve como antes. |
| TAR-41 | [ ] | Menú ⋯ → "Dejar de diferir" → confirmar. Diferirla otra vez y borrar la compra desde Movimientos. | "La compra ya no está diferida": el extracto vuelve a cobrar la compra completa y desaparecen sus intereses. Al borrar la compra se borran también sus intereses y la fila. `/tarjetas` en el bot muestra "Diferido a cuotas" solo mientras haya algo por facturar. |

---

## 19. Fase 19 — Préstamos

Préstamos entre personas: lo que te deben y lo que debes, con o sin interés mensual, pagados cuando se pueda o en cuotas
fijas. La prueba automática `e2e/loans.spec.ts` cubre el camino prestar con interés → saldo y patrimonio → abono con
su reparto; las pruebas de integración de `src/modules/loans/` cubren el libro (intereses, recálculos, cierres, cron).
Estos casos revisan el resto a mano.

**Fechas:** **M−2/01** = el día 1 de hace dos meses (si hoy es 23/12/2026: 01/10/2026); **M/01** = el día 1 de este
mes. Usa la cuenta **Nómina** (o tu cuenta principal en pesos) para mover el dinero.

| Dato | Valor |
|---|---|
| Juan | **Presté** $ 1.000.000 · fecha M−2/01 · sale de Nómina · 2 % mensual sobre el saldo · cuando se pueda → al registrarlo ya cerraron dos periodos (M−1/01 y M/01): debe **$ 1.040.000** |
| Ana | **Presté** $ 1.000.000 · fecha M−3/01 · sale de Nómina · 2 % mensual sobre el saldo · abono de $ 520.000 con fecha M−2/10 |
| Mamá | **Me prestaron** $ 900.000 · fecha M−2/15 · llega a Nómina · sin interés · 3 cuotas fijas, primera cuota M−1/01 → cuotas de $ 300.000 |
| Pedro | **Presté** $ 200.000 · "Ya existía" · fecha H−30 · sin interés · fecha esperada de pago H−1 |

### 19.1 Pantalla Préstamos y nuevo préstamo (`/prestamos`)

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| PRE-01 | [ ] | Mirar el menú en escritorio y en el celular ("Más"). Sin préstamos, abrir `/prestamos`. | "Préstamos" aparece después de "Tarjetas". Sin préstamos: "Aún no tienes préstamos" con el botón "Nuevo préstamo". |
| PRE-02 | [ ] | "Nuevo préstamo" con monto 100.000 → "Registrar préstamo" sin persona. Escribir la persona y probar, uno a uno: tasa `60`; "Fecha esperada de pago" igual a la fecha del préstamo; "Cuotas fijas" sin número de cuotas; con 3 cuotas y sin "Primera cuota"; primera cuota un día 10 con "Día de pago (opcional)" 5. | "Escribe el nombre de la persona"; "Revisa la tasa: es mensual en porcentaje (máximo 50 %)"; "La fecha esperada de pago debe ser después de la fecha del préstamo"; "El número de cuotas debe estar entre 1 y …"; "Escribe la fecha de la primera cuota"; "La primera cuota debe caer el día de pago del mes". Cada error va bajo su campo y el diálogo no se cierra. |
| PRE-03 | [ ] | Crear a **Juan** (sección de datos): "Presté", "¿A quién?" Juan, monto, "Fecha del préstamo", "Sale de la cuenta" Nómina, "Tasa mensual" 2. Mirar la vista previa antes de guardar. | El campo "Interés" (Sobre el saldo / Sobre el monto prestado) aparece solo con tasa > 0. Vista previa: "Interés del primer mes: $ 20.000, el \<M−1/01\>; luego cada mes el día 1." Al guardar: "Préstamo registrado". En "Me deben": "Préstamo a Juan" · "Juan · desde el …", saldo **$ 1.040.000** con "incluye $ 40.000 de intereses", "2 % mensual sobre el saldo" / "Cuando se pueda", próximo "—" y "Al día". Nómina baja $ 1.000.000 (no $ 1.040.000). |
| PRE-04 | [ ] | Crear a **Mamá**: "Me prestaron", tasa 0, "Forma de pago" "Cuotas fijas", 3 cuotas, primera cuota M−1/01. | Las etiquetas cambian a "¿Quién te prestó?" y "Llega a la cuenta". Vista previa: "3 cuotas de $ 300.000, desde el \<M−1/01\>." En "Debo": "Deuda con Mamá", "Sin interés" / "3 cuotas fijas, el día 1", próximo "$ 300.000 · Cuota 1 · \<M−1/01\>" y **"Atrasado"**. Arriba: "1 préstamo atrasado." y "Próximo cobro / pago" con "Pagar · Deuda con Mamá · …". Nómina sube $ 900.000. |
| PRE-05 | [ ] | Crear a **Pedro** con "Ya existía (no mover dinero)". | Desaparece "Sale de la cuenta" y el texto dice que el monto entra como saldo inicial, sin intereses. Pedro queda "Atrasado" con "Se espera el \<H−1\>"; ninguna cuenta cambia; arriba, "2 préstamos atrasados." |
| PRE-06 | [ ] | "Nuevo préstamo" de $ 1.000.000 al 2 % con "Cuotas fijas", 4 cuotas y una primera cuota; alternar "Interés" entre "Sobre el saldo" y "Sobre el monto prestado". Cerrar sin guardar. | Sobre el saldo (cuota fija): "4 cuotas de $ 262.624" (sin "la última": se ve igual en pesos) e "Intereses en total: $ 50.495". Sobre el monto prestado: "4 cuotas de $ 270.000" e "Intereses en total: $ 80.000". |
| PRE-07 | [ ] | Abrir el detalle de Juan (enlace o menú "⋯" → "Ver detalle"). | Encabezado "Me deben · Juan · desde el …" con "Al día" y el menú; botones "Registrar abono" y "Prestar más". Tarjetas: "Juan te debe $ 1.040.000" (Capital $ 1.000.000 · intereses $ 40.000), "Prestado $ 1.000.000" (Abonado $ 0 · intereses causados $ 40.000) y "Condiciones". Gráfica "Lo que te debía al cierre de cada mes" con "Ver como tabla"; "Intereses causados" con dos periodos de $ 20.000 sobre $ 1.000.000; "Abonos": "Aún no hay abonos."; en "Movimientos", "Prestado desde Nómina" y dos "Intereses al … · Juan" automáticos. |

### 19.2 Abonos, prestar más e intereses

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| PRE-08 | [ ] | Detalle de Juan → "Registrar abono": escribir 2.000.000 y "Registrar abono"; luego 100.000 con "Llega a la cuenta" Nómina. | Título "Juan te abona · Préstamo a Juan" y "Te debe $ 1.040.000 (incluye $ 40.000 de intereses)…". Con 2.000.000: "Supera lo que se debe en $ 960.000." y al guardar "El abono supera lo que se debe ($ 1.040.000)". Con 100.000, la vista previa "A intereses: $ 40.000 · a capital: $ 60.000" y el aviso "Abono registrado: $ 40.000 a intereses y $ 60.000 a capital" con "Deshacer". Queda **$ 940.000** (intereses $ 0) y la fila en "Abonos". |
| PRE-09 | [ ] | Registrar otro abono de $ 10.000 y tocar "Deshacer" en el aviso. Abrir otra vez "Registrar abono" y tocar "Saldar todo (…)"; cerrar sin guardar. | "Movimiento deshecho": el saldo vuelve a $ 940.000 y el abono desaparece de "Abonos" y de Movimientos. "Saldar todo" llena el monto con lo que se debe ($ 940.000). |
| PRE-10 | [ ] | "Registrar abono" con una fecha anterior a la del préstamo y otra futura (si el navegador la deja escribir). | "El préstamo empezó el …: usa esa fecha o una posterior" y "La fecha no puede ser futura". No se registra nada. |
| PRE-11 | [ ] | Crear a **Ana** y registrarle el abono de $ 520.000 con fecha M−2/10. | Aviso "Abono registrado: $ 20.000 a intereses y $ 500.000 a capital" (el reparto real a esa fecha; la vista previa usa lo de hoy). Ana debe **$ 530.000**; "Intereses causados": $ 20.000, $ 20.000 y $ 10.000 (el interés usa el capital al empezar cada periodo: el abono del día 10 baja el del periodo siguiente). |
| PRE-12 | [ ] | Ana → menú "⋯" → "Editar condiciones" → "Interés": "Sobre el monto prestado" → "Guardar". | El diálogo avisa que los intereses se recalculan desde el inicio. "Préstamo actualizado": Ana debe **$ 540.000** y los tres periodos son de $ 20.000 (también en Movimientos). Volver a "Sobre el saldo" lo deja otra vez en $ 530.000. |
| PRE-13 | [ ] | Juan → "Prestar más" $ 200.000 desde Nómina; luego "Deshacer" en el aviso. | Título "Prestar más a Juan". "Préstamo actualizado" con "Deshacer": "Prestado" sube a $ 1.200.000 y el saldo a $ 1.140.000 (el interés lo cuenta desde el periodo siguiente). Al deshacer vuelve a $ 940.000. |
| PRE-14 | [ ] | Mamá → detalle → "Cuotas". Luego "Registrar abono" de $ 300.000 desde Nómina. | Título "Abonar a Mamá · Deuda con Mamá" y "Sale de la cuenta". Tabla con 3 cuotas de $ 300.000 (intereses $ 0) y su estado con ícono: las de fecha pasada "Vencida", la futura "Pendiente". Tras el abono, la cuota 1 "Pagada" (Abonado $ 300.000) y el próximo pago pasa a la cuota 2; sigue "Atrasado" mientras la cuota 2 esté vencida. |

### 19.3 Cerrar, saldar, archivar y eliminar

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| PRE-15 | [ ] | Pedro → menú "⋯" → "Dar por perdido" → fecha de hoy → "Dar por perdido". Mirar Movimientos y "Gastos del mes" en Resumen. Luego "⋯" → "Deshacer cierre". | El diálogo dice que lo que Pedro te debía se registra como gasto en «Préstamos incobrables» y que se puede deshacer. "Préstamo cerrado por $ 200.000"; estado "Dado por perdido", saldo $ 0; aparece un gasto de $ 200.000 en "Préstamos incobrables" que sí suma a "Gastos del mes". "Cierre deshecho": vuelve a "Atrasado" y el gasto desaparece. |
| PRE-16 | [ ] | Crear "Me prestaron" a Tío por $ 150.000 con "Ya existía" → "⋯" → "Me la perdonaron" → "Cerrar la deuda". | Ingreso de $ 150.000 en "Deudas perdonadas"; estado "Perdonada" y saldo $ 0 (sigue en la tabla "Debo", pero ya no suma al total de arriba). |
| PRE-17 | [ ] | Juan → "Registrar abono" → "Saldar todo" → "Registrar abono". Abrir el menú "⋯". | Estado "Saldado", saldo $ 0; sin "Registrar abono" en el detalle ni "Dar por perdido" en el menú; aparece "Archivar". |
| PRE-18 | [ ] | Abrir el menú "⋯" de Ana (con saldo); luego "Archivar" a Juan y después "Restaurar". | Ana no tiene "Archivar" (solo sin saldo). "Préstamo archivado": Juan pasa a "Archivados", al final de la página. "Préstamo restaurado" lo devuelve a "Me deben". |
| PRE-19 | [ ] | "⋯" → "Eliminar" en Juan (con abonos). Luego crear un préstamo de prueba desde Nómina y eliminarlo. | "El préstamo ya tiene abonos o más movimientos: archívalo cuando esté saldado". El de prueba: "Préstamo eliminado"; su transferencia desaparece de Movimientos y Nómina recupera el saldo. |

### 19.4 Cuentas, Movimientos, Resumen y Tableros

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| PRE-20 | [ ] | Cuentas. | Encabezado con "· Debes $ X en préstamos" y "· Te deben $ Y". Secciones "Préstamos que debo (deudas)" y "Préstamos que me deben", cada préstamo enlazado a su detalle; no suman al saldo disponible. |
| PRE-21 | [ ] | "Registrar" → Gasto e Ingreso: abrir "Pagar con" / "Cuenta". Luego Transferencia: "Desde" Nómina, "Hacia" Préstamo a Ana, $ 50.000. En Movimientos, filtrar por la cuenta "Préstamo a Ana" y descargar el CSV. | Gasto e Ingreso no ofrecen préstamos. La transferencia sí: Ana sube $ 50.000 (cuenta como prestar más y recalcula los intereses). El filtro y el CSV incluyen la cuenta del préstamo. |
| PRE-22 | [ ] | Resumen. | Widget "Préstamos": "Te deben", "Debes", "N préstamos atrasados" con ícono, "Próximo cobro" / "Próximo pago" ("Cuota 1 vencida el …" o "Fecha esperada el …"). "Patrimonio hoy": prestar y abonar no lo cambian (solo suben los intereses a favor y bajan los a cargo). Distribución "Por entidad" con el grupo "Préstamos que me deben"; bajo la dona, "Deudas de préstamos" (o "de tarjetas de crédito y préstamos"). "Gastos del mes" e "Ingresos del mes" no cambian al prestar ni al abonar. |
| PRE-23 | [ ] | Tableros → "Préstamos" (también en la barra de secciones). Abrir "Ver como tabla" de las dos gráficas y cambiar el rango. Mirar "Rentabilidad de tus productos" y "Flujo de caja". | "Intereses a tu favor", "Intereses a tu cargo", "Te deben" y "Debes" (al final del rango); gráficas "Intereses por mes" y "Saldo al cierre de cada mes" con sus tablas. En rentabilidad, "Préstamos" con la tasa de los préstamos con interés que te deben llevada a E.A. (2 % mensual ≈ 26,82 % E.A.); los sin interés no cuentan. El flujo de caja no incluye prestar ni abonar. |

### 19.5 Telegram

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| PRE-24 | [ ] | `/prestamos`, `/ayuda` y el menú "/". | "🤝 Tus préstamos" con "Te deben · $ …" y "Debes · $ …"; cada persona con su saldo ("incluye … de intereses" si hay), la tasa, "Próximo: … (cuota N) el …" y "⚠️ Atrasado"; al final un ejemplo para registrar un abono. La ayuda tiene la sección "Préstamos" y el menú incluye /prestamos. |
| PRE-25 | [ ] | `ana me pagó 50k @nomina` → "✅ Registrar"; en la confirmación, "↩️ Deshacer". | "🤝 ¿Lo registro?" con "💵 Ana te abona: $ 50.000", "🏦 Llega a Nómina", "📅 …", "🧮 … a intereses · … a capital", "💰 Ana te quedaría debiendo $ …" y "Prestar y abonar no son gasto ni ingreso: es una transferencia." Nada se registra hasta "✅ Registrar". Luego "✅ Abono registrado" y el abono aparece en la app con origen Telegram; "Deshacer" lo tacha con "↩️ Movimiento eliminado". |
| PRE-26 | [ ] | `le presté 300k a carlos @nomina` → "✅ Registrar". Luego `/deshacer`. | Borrador con "🤝 Le prestas a Carlos", "🏦 Sale de Nómina" y "📄 Préstamo nuevo: Sin interés, cuando se pueda". Al registrar: "✅ Préstamo registrado" y "Préstamo a Carlos" en la app. `/deshacer` borra el préstamo entero ("↩️ Préstamo eliminado") y Nómina recupera el dinero. |
| PRE-27 | [ ] | `le pagué a mamá 300k @nomina` y `mamá me prestó 100k al 3%` (en los dos, "❌ Cancelar"). | "💵 Le abonas a Mamá", "🏦 Sale de Nómina" y "💰 Le quedarías debiendo a Mamá $ …". El segundo: "🤝 Mamá te presta más" con "⚠️ La tasa no cambia: el préstamo ya existe (cámbiala en la app)." Al cancelar no se registra nada. |
| PRE-28 | [ ] | `le presté 500k`, `ana me pagó 9M`, `ana me pagó 10k @noexiste`, `le pagué a la señora 20k` y `me pagaron 500k`. Con dos préstamos a personas llamadas igual, `juan me pagó 10k`. | La ayuda "Dime la persona y el monto 🤝…"; "😕 El abono supera lo que se debe (…)"; "😕 No encontré la cuenta “@noexiste”."; los dos últimos no se toman como préstamo (no hay préstamo con "la señora" ni persona en el segundo): siguen el camino normal de gastos e ingresos. Con dos préstamos iguales: "¿Cuál préstamo? 🤝 Escribe el nombre completo de la persona:" con la lista. |

### 19.6 Cron y recordatorios

Con `npm run dev` corriendo y `source .env` (ver la sección 17).

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| PRE-29 | [ ] | Simular un día sin cron: `npm run db:studio` → tabla **LoanInterestCharge** → borrar el último periodo de Ana y, en **Transaction**, su "Intereses al … · Ana". Abrir el detalle de Ana. Correr `curl -s -H "Authorization: Bearer $CRON_SECRET" localhost:3000/api/cron/daily` dos veces. | Antes del cron: el periodo con "Por registrar" y el aviso "Incluye $ … de intereses ya causados que aún no aparecen en Movimientos…" (el saldo ya los cuenta). 1.ª corrida: `loanInterest.data.created` 1 y el interés vuelve a Movimientos como automático. 2.ª: `created` 0. |
| PRE-30 | [ ] | Configuración → Preferencias → "Recordatorios de préstamos": abrir las opciones, elegir "3 días antes de cada cobro o pago" → "Guardar". Con el bot vinculado, crear un préstamo con fecha esperada en 2 días y correr el cron dos veces. | Opciones de 1, 2, 3, 5 y 7 días y "No enviar recordatorios"; "Recordatorios actualizados". Llega "🔔 Recordatorio de préstamos" con "Pronto" ("• Cobrar a … · el … (en 2 días)"), "⚠️ Atrasados" (Mamá: "• Pagar a Mamá: $ … (1 cuota) · venció el …", o en "Pronto" con "⚠️ Además hay … atrasados" si su próxima cuota cae en esos días; Pedro: "• Cobrar a Pedro…"), el ejemplo para registrar el abono y el enlace a /prestamos. `loanReminders.data.messagesSent` 1; la 2.ª corrida no envía otro. |
| PRE-31 | [ ] | Elegir "No enviar recordatorios" → "Guardar". En `db:studio`, vaciar `lastReminderOn` en **LoanDetails** y correr el cron. | "Recordatorios apagados"; no llega ningún mensaje de préstamos (`loanReminders.data.users` 0). |

### 19.7 Celular y modo oscuro

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| PRE-32 | [ ] | A ~390 px: `/prestamos`, el detalle y los diálogos "Nuevo préstamo", "Registrar abono" y "Editar condiciones". | Sin scroll horizontal de la página (las tablas se desplazan dentro de su tarjeta); los diálogos tienen scroll interno y el botón **+** no tapa "Registrar préstamo" ni "Registrar abono". |
| PRE-33 | [ ] | Modo oscuro en `/prestamos`, el detalle, Resumen y Tableros. | Estados con ícono y texto legibles (Al día, Atrasado, Saldado, Dado por perdido, Perdonada; cuotas Pagada, Parcial, Pendiente, Vencida); gráficas y tablas con buen contraste. |

---

## 20. Pruebas transversales

| ID | ✓ | Pasos | Resultado esperado |
|---|---|---|---|
| TRV-01 | [ ] | Recorrer todas las pantallas a ~390 px de ancho. | Sin scroll horizontal; tarjetas apiladas; diálogos con scroll interno y botones visibles; el botón **+** no tapa botones importantes. |
| TRV-02 | [ ] | Recorrer todas las pantallas en modo oscuro. | Texto legible, tarjetas con fondo oscuro de marca, gráficas visibles, insignias y montos (+ verde / − rojo) con buen contraste. |
| TRV-03 | [ ] | Navegar solo con el teclado (Tab, Shift+Tab, Enter, Espacio, Esc) por login, registrar movimiento y un diálogo de CDT. | Foco siempre visible; los diálogos atrapan el foco y se cierran con Esc; los selects y menús se abren con teclado. |
| TRV-04 | [ ] | Estados con color. | Todos llevan ícono o texto además del color (insignias de CDT, riesgo de fondos, avisos de descuadre/vencimiento, montos con signo). |
| TRV-05 | [ ] | Errores de validación en cualquier formulario. | Aparecen bajo el campo correspondiente (anunciados a lectores de pantalla) y el formulario no se cierra. |
| TRV-06 | [ ] | Abrir y cerrar varias veces el mismo diálogo de edición. | Se reabre con los datos actuales (sin valores "pegados" de un intento anterior sin guardar). |
| TRV-07 | [ ] | Tras cada acción (crear, editar, borrar), revisar otras pantallas abiertas. | Los saldos y totales están actualizados al navegar (sin recargar a mano). |
| TRV-08 | [ ] | Consola del navegador durante todo el recorrido. | Sin errores rojos (en especial de hidratación o de CSP). |
| TRV-09 | [ ] | Menús "⋯" (Cuentas, Cajitas) tras guardar un diálogo abierto desde ellos. | Problema conocido: el menú queda abierto tras guardar. Anotar si molesta. |
| TRV-10 | [ ] | `npm run build` y `npm start`, repetir un recorrido corto (login, registrar, CDT). | Igual que en desarrollo (es lo que correrá en Vercel). |
| TRV-11 | [ ] | En cualquier pantalla, recargar y presionar Tab una vez; luego Enter. Seguir con Tab. | Aparece "Saltar al contenido" arriba a la izquierda; con Enter el foco pasa al contenido (sin recorrer el menú). Cada elemento con foco tiene un contorno morado visible (en la barra lateral, azul claro) y no queda tapado por el header ni la barra inferior. |
| TRV-12 | [ ] | En Resumen, una cajita y un fondo: "Ver como tabla" bajo cada gráfica. Con Tab sobre una gráfica, usar las flechas. | La tabla muestra mes a mes los mismos valores de la gráfica (en %, si es una tasa; en US$, si la cuenta es en dólares). Las flechas recorren los puntos y muestran el tooltip. |
| TRV-13 | [ ] | Con lector de pantalla (VoiceOver: Cmd+F5): Movimientos (buscador, Entidad, Origen, atajos de fecha) y Configuración → Categorías → editar (íconos). | Cada control se anuncia con su nombre ("Buscar movimientos", "Entidad", "Origen"; el atajo activo como "seleccionado"); los íconos se anuncian en español ("Comida", "Mercado"…). El botón de cerrar los diálogos dice "Cerrar". |
| TRV-14 | [ ] | Con sesión, abrir `/esto-no-existe`, `/cajitas/abc` y `/fondos/abc`. | "No encontramos esta página" con la barra lateral visible y el botón "Ir al resumen". |
| TRV-15 | [ ] | Navegar entre secciones con la red lenta (DevTools → Network → "Slow 4G"). | Mientras carga se ve el esqueleto gris en el contenido (la barra lateral no desaparece). |
| TRV-16 | [ ] | Con la app abierta, detener la base (Ctrl+C en la terminal de `npm run db:dev`) y entrar a otra sección. Volver a levantarla y tocar "Reintentar". | "Algo salió mal" en español con "Reintentar", "Ir al resumen" y un "Código del error"; no aparecen detalles técnicos. Con la base arriba, "Reintentar" carga la página. |
| TRV-17 | [ ] | Mirar la pestaña del navegador (login y app) y abrir `/manifest.webmanifest`. En Chrome: DevTools → Application → Manifest. | Ícono morado con la billetera blanca (no el triángulo de Next). El manifest muestra "Mis Finanzas", inicio `/resumen`, íconos 192/512 y maskable sin errores ni advertencias. |
| TRV-18 | [ ] | **Al publicar (Fase 16):** instalar en el celular (iPhone: Compartir → Agregar a inicio; Android: ⋮ → Instalar app) y abrirla. | Ícono de la marca en la pantalla de inicio (en Android, recortado sin cortar la billetera); abre en Resumen a pantalla completa, sin barra del navegador. |

---

## 21. Resumen por fase

| Fase | Sección | Casos | Bloqueados | Estado |
|---|---|---|---|---|
| 0 — Entorno y páginas temporales | 4 | 3 | 0 | ✅ Completa |
| 1 — Base técnica | 5 | 10 | 0 | ✅ Completa |
| 2 — Autenticación y seguridad | 6 | 21 | 0 | 🟡 11 de 21 pasan · AUTH-01 por volver a probar |
| 3 — Núcleo contable | 7 | 48 | 0 | 🟡 41 de 48 pasan · repetir MOV-22 (columna Origen) · MOV-20 por aclarar |
| 4 — Cajitas | 8 | 17 | 0 | ⬜ Pendiente |
| 5 — CDTs | 9 | 28 | 0 | ⬜ Pendiente |
| 6 — Fondos | 10 | 16 | 0 | ⬜ Pendiente |
| 7 — Inversiones | 11 | 18 | 0 | ⬜ Pendiente |
| 8 — Configuración | 12 | 7 | 0 | ⬜ Pendiente |
| 9 — Resumen | 13 | 14 | 0 | ⬜ Pendiente |
| 10 — Tableros | 14 | 20 | 0 | ⬜ Pendiente |
| 11 — Recurrentes | 15 | 11 | 0 | ⬜ Pendiente |
| 12 — Telegram | 16 | 12 | 0 | ⬜ Pendiente |
| 13 — Cron diario | 17 | 4 | 0 | ⬜ Pendiente |
| 18 — Tarjetas | 18 | 41 | 0 | ⬜ Pendiente · por cambios de la Fase 18, repetir BASE-01, REG-02 y MOV-22 |
| 19 — Préstamos | 19 | 33 | 0 | ⬜ Pendiente · por cambios de la Fase 19, repetir BASE-01 |
| Transversales | 20 | 18 | 0 | ⬜ Pendiente |
| **Total** | | **321** | **0** | **65 pasan** |


### Discrepancias detectadas al escribir este plan (posibles bugs, sin corregir)

| ID | Dónde | Detalle |
|---|---|---|
| D-1 | Nuevo CDT sin entidad | ✅ **Corregido el 2026-12-14** (CDT-07). Antes salía el mensaje genérico de Zod en inglés; también afectaba a otros selectores obligatorios (cuenta, destino, instrumento). |
| D-2 | Transferencia entre monedas | ✅ **Corregido el 2026-12-14** (caso REG-09). Antes, si se dejaba vacío "Monto recibido", la cuenta destino recibía el mismo número en su moneda (400.000 COP → US$ 400.000). |
| D-3 | Totales de Movimientos | ✅ **Corregido el 2026-12-14** (MOV-25). Ahora se convierten a pesos con la TRM al cierre de cada mes. |
| D-4 | CSV | ✅ **Corregido el 2026-12-14** (MOV-22). La columna "Origen" dice Web, Telegram o Automático. |

---

## 22. Registro de resultados

### Ronda 1 — 2026-12-14 (Mac, escritorio y celular)

Hecha con la lista de pruebas anterior de `DEPLOYMENT.md`; aquí cada punto se asocia a su caso equivalente.

| Caso | Resultado | Nota |
|---|---|---|
| ENT-01, AUTH-02, AUTH-05 | ✅ Pasa | Login limpio; contraseña incorrecta muestra el error; la correcta lleva a `/resumen`. |
| BASE-01, BASE-03, BASE-05 | ✅ Pasa | Barra lateral en escritorio; barra inferior y botón **+** en celular. |
| BASE-02 | ✅ Pasa | Botón "Registrar" del encabezado. |
| ENT-03, ENT-04 | ✅ Pasa | `/resumen` temporal con sus tarjetas y accesos rápidos (casos retirados en la Fase 9). |
| CTA-03 | ❌ Falló → 🔧 corregido → ✅ Pasa (ronda 2) | La insignia "Predeterminada" se cortaba detrás del saldo con nombres largos; ahora va debajo del nombre, junto al tipo de cuenta. |
| CTA-04 | ✅ Pasa (confirmado en la ronda 2) | La insignia se queda en la primera cuenta al crear las demás. |
| CTA-06 | ✅ Pasa | Editar el saldo inicial (2.500.000 → 2.600.000). |
| CTA-12 | ✅ Pasa | Archivar la segunda cuenta. |
| REG-04 | ❌ Falló → 🔧 corregido → ✅ Pasa (ronda 2) | "Cuenta" y "Fecha" se encimaban en escritorio; ahora "Fecha" va debajo de "Cuenta" (y ningún formulario de dos columnas se encima). |
| REG-05 | ✅ Pasa | Ingreso de $ 1.000.000; el saldo sube. |
| MOV-02, MOV-03 | ✅ Pasa | Presets ("Últimos 30 días", "Este mes") y rango personalizado. |
| MOV-04, MOV-10, MOV-11 | ✅ Pasa | Filtro por tipo, búsqueda "almuerzo" y "Limpiar". |
| MOV-17 | ✅ Pasa | Editar el gasto a $ 48.500; el saldo se ajusta. |
| MOV-21, MOV-22 | ✅ Pasa | El botón **CSV** descarga el archivo; abre bien en Excel con `;` y tildes. Después se corrigió la columna Origen (D-4): repetir MOV-22 para verlo. |

### Ronda 2 — 2026-12-14 (Mac)

Marcados con `[x]` en las tablas: Fase 0 completa (ENT-01 a 07), Fase 1 completa (BASE-01 a 10), Fase 2 salvo
AUTH-01, AUTH-10 y AUTH-14, y Cuentas completo (CTA-01 a 14). Se confirmaron CTA-03, CTA-04 y REG-04.

| Caso | Resultado | Nota |
|---|---|---|
| AUTH-01 | ✅ Pasa  | Con los campos vacíos salía el aviso del navegador "Completa este campo" en vez de los mensajes propios. Ahora el formulario valida antes de enviar y muestra "Ingresa tu usuario" / "Ingresa tu contraseña" bajo cada campo. |
| AUTH-10, AUTH-14 | ⬜ Pendientes | Límite de intentos y cambio de contraseña por script. |

### Ronda 3 — 2026-12-14 (Mac)

La Fase 3 pasó de 24 a 41 casos aprobados (Registrar y Movimientos), según las marcas `[x]` del commit `0517223`.

| Caso | Resultado | Nota |
|---|---|---|
| MOV-20 | ✅ Pasa  | "La opción de Limpiar los filtros no aparece en la vista de celular". En el código el botón no se oculta en celular: aparece (al final de la segunda fila de filtros, después de "Monto máx.") cuando hay algún filtro activo **distinto del rango de fechas**, porque "Limpiar" conserva las fechas (MOV-11). Falta saber qué filtros tenías activos cuando no apareció. |
