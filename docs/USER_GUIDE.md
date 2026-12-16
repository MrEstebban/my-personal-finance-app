# Guía de uso de Mis Finanzas

> Cómo usar la app en el día a día, pantalla por pantalla. Está escrita para quien la usa, no para quien la programa.
> Para instalarla y publicarla ver [DEPLOYMENT.md](DEPLOYMENT.md); para el bot de Telegram,
> [TELEGRAM_BOT.md](TELEGRAM_BOT.md); para la seguridad de tu cuenta (y qué hacer si pierdes el celular),
> [SECURITY.md](SECURITY.md); para saber cómo se calculan intereses, retenciones y rentabilidades,
> [FINANCIAL_CALCULATIONS.md](FINANCIAL_CALCULATIONS.md).

## Índice

1. [Primeros pasos](#1-primeros-pasos)
2. [Moverte por la app](#2-moverte-por-la-app)
3. [Resumen](#3-resumen)
4. [Movimientos](#4-movimientos)
5. [Cuentas](#5-cuentas)
6. [Tarjetas](#6-tarjetas)
7. [Cajitas](#7-cajitas)
8. [CDTs](#8-cdts)
9. [Fondos](#9-fondos)
10. [Inversiones](#10-inversiones)
11. [Tableros](#11-tableros)
12. [Configuración](#12-configuración)
13. [Glosario](#13-glosario)
14. [Preguntas frecuentes](#14-preguntas-frecuentes)

---

## 1. Primeros pasos

### 1.1 Iniciar sesión

1. Abre la app. Si no tienes sesión, verás la pantalla **Iniciar sesión**.
2. Escribe tu **Usuario** y tu **Contraseña** y pulsa **Entrar**. El usuario no distingue mayúsculas de minúsculas.
3. Si todo está bien, llegas a **Resumen**.

Tu usuario y tu contraseña inicial se crean por fuera de la app (no hay registro público): la app es para una sola
persona.

Cosas que pueden pasar:

- **"Usuario o contraseña incorrectos"**: revisa lo que escribiste. El mensaje es el mismo si el usuario no existe, a
  propósito.
- **"Demasiados intentos fallidos. Espera 15 minutos e intenta de nuevo."**: después de 5 intentos fallidos seguidos
  con tu usuario, la app bloquea el ingreso durante 15 minutos (incluso con la contraseña correcta). Un ingreso
  exitoso reinicia el conteo.
- La sesión dura 14 días desde la última vez que usaste la app. Si pasa más tiempo, te pide entrar otra vez.

### 1.2 Si tienes activada la verificación en dos pasos

Si activaste la verificación en dos pasos (ver [Seguridad](#121-seguridad)), después de la contraseña aparece la
pantalla **Verificación en dos pasos**:

1. Abre Google Authenticator (o la app que uses: Authy, 1Password…) y escribe el código de 6 dígitos. Al completar
   el sexto dígito se envía solo; también puedes pulsar **Verificar**.
2. Si no tienes el celular a mano, pulsa **Usar código de recuperación** y escribe uno de tus códigos `XXXX-XXXX`.
   Cada código sirve **una sola vez**.
3. **Volver** te regresa a la pantalla de usuario y contraseña.

Tienes 5 minutos para escribir el código después de poner la contraseña. Si te demoras más, verás "Tu verificación
expiró. Ingresa de nuevo." y debes empezar otra vez.

### 1.3 Qué ver primero

Al entrar llegas a [Resumen](#3-resumen): cuánto entró y salió este mes, cuánto ahorraste y tu patrimonio de hoy. Al
principio todo está en $ 0 y cada bloque te dice qué registrar para llenarlo.

### 1.4 Orden recomendado para configurar

Tu usuario ya viene con **entidades** (Bancolombia, Nu, Nequi, Daviplata, Davivienda, Banco de Bogotá, BBVA, Lulo
Bank, Tyba y Trii) y **categorías** de gastos e ingresos (Mercado, Restaurantes, Transporte, Vivienda, Servicios,
Salud, Salario, Honorarios…). No tienes que crearlas; solo ajústalas si te falta alguna.

1. **Crea tus cuentas** en [Cuentas](#5-cuentas) → **Nueva cuenta**: tus cuentas de ahorros, billeteras (Nequi,
   Daviplata…) y el efectivo, cada una con el **saldo inicial** que tiene hoy. Sin al menos una cuenta no puedes
   registrar movimientos.
2. **Elige la cuenta predeterminada**: la primera cuenta que creas queda como predeterminada. Si prefieres otra, en
   Cuentas abre el menú **⋯** de esa cuenta → **Usar por defecto** (o en Configuración → Preferencias). Es la que
   viene elegida al registrar un movimiento, en la web y en Telegram.
3. **Registra tus tarjetas** de crédito y débito en [Tarjetas](#6-tarjetas): con la deuda que tienen hoy y sus
   fechas de corte y de pago.
4. **Agrega tus productos de ahorro e inversión** si los tienes: [Cajitas](#7-cajitas), [CDTs](#8-cdts),
   [Fondos](#9-fondos) e [Inversiones](#10-inversiones).
5. **Activa la verificación en dos pasos** en Configuración → [Seguridad](#121-seguridad). Muy recomendado: tu app
   tiene toda tu información financiera.
6. **Vincula Telegram** (opcional) en Configuración → [Telegram](#125-telegram) para registrar gastos con un mensaje.
7. **Crea tus recurrentes** (opcional) en Configuración → [Recurrentes](#124-recurrentes): salario, arriendo,
   suscripciones.

---

## 2. Moverte por la app

### 2.1 En el computador

A la izquierda está la **barra lateral** con "Mis Finanzas", tu nombre y el menú, en este orden: **Resumen,
Movimientos, Cuentas, Tarjetas, Cajitas, CDTs, Fondos, Inversiones, Tableros y Configuración**. La sección en la que estás
aparece resaltada. Abajo están **Modo oscuro** (o **Modo claro**) y **Cerrar sesión**.

Arriba a la derecha está el botón **Registrar**, para anotar un movimiento desde cualquier pantalla.

### 2.2 En el celular

- Abajo hay una **barra** con **Resumen**, **Movimientos**, **Cajitas** y **Más**.
- **Más** abre el panel **Menú** con todas las secciones, **Tema** (claro u oscuro) y **Salir** (cerrar sesión).
- El botón redondo **+** (abajo a la derecha, sobre la barra) abre **Registrar movimiento**.
- Las tablas largas (por ejemplo, la de Movimientos) se convierten en listas compactas.

### 2.3 Modo oscuro

Pulsa **Modo oscuro** en la barra lateral (en el celular: **Más → Tema**). El botón cambia a **Modo claro** para
volver. La app recuerda tu elección en ese navegador.

### 2.4 Instalar como app en el celular

Puedes "instalar" Mis Finanzas para abrirla desde un ícono en la pantalla de inicio, a pantalla completa y sin la
barra del navegador. Abre en **Resumen**.

- **iPhone (Safari)**: botón Compartir → **Agregar a inicio**.
- **Android (Chrome)**: menú **⋮** → **Instalar app** (o "Agregar a la pantalla principal").

Solo funciona con la app publicada en internet (dirección `https://`); en `http://localhost` no se puede instalar.
La app instalada **no guarda tus datos para usarlos sin conexión**: necesita internet, igual que en el navegador.

### 2.5 Montos, fechas y mensajes

- Los montos en pesos se ven sin decimales y con punto de miles: `$ 2.500.000`. Los montos en dólares sí llevan
  decimales.
- Mientras escribes un monto, la app pone los puntos de miles por ti (escribe `2500000` y verás `2.500.000`).
- En las tasas puedes usar coma o punto: `9,25` y `9.25` son lo mismo.
- Las fechas se ven como `dd/mm/aaaa`. La fecha "de hoy" siempre es la de Colombia.
- Los montos con signo llevan **+** (entradas) o **−** (salidas), no solo color.
- Después de guardar, borrar o cambiar algo aparece un aviso corto arriba de la pantalla. Los errores de un
  formulario aparecen debajo del campo que hay que corregir.
- Debajo de varias gráficas hay un **Ver como tabla** que muestra los mismos valores mes a mes.

---

## 3. Resumen

**Para qué sirve**: ver de un vistazo cómo vas en el mes y cuánto tienes en total.

**Qué muestra**

- Un saludo y el mes que estás viendo. Con las flechas cambias de mes (no se puede ir a meses futuros).
- Tarjetas del mes: **Ingresos del mes**, **Gastos del mes**, **Ahorro neto** (ingresos − gastos) y **Tasa de
  ahorro**, cada una comparada con el mes anterior. Y **Patrimonio hoy**.
- **Ingresos vs gastos**: barras de los últimos 12 meses.
- **Gastos por categoría**: dona con las categorías del mes (las más grandes y el resto en "Otros").
- **Evolución del patrimonio**: cómo ha cambiado mes a mes.
- **Distribución del patrimonio**: pestañas **Por tipo** (cuentas, cajitas, CDTs…) y **Por entidad** (bancos).
- **Tarjetas** (si tienes tarjetas de crédito): lo que debes, el **Próximo pago** (mínimo o total, con la fecha
  límite) y un aviso si tienes extractos vencidos sin cubrir el mínimo. **Ver tarjetas** lleva a Tarjetas.
- **Próximos vencimientos**: CDTs que vencen en los próximos 60 días o que ya vencieron. **Ver CDTs** lleva a CDTs.
- **Metas de ahorro**: avance de las cajitas que tienen meta. **Ver cajitas** lleva a Cajitas.
- **Últimos movimientos**: los más recientes. **Ver todos** lleva a Movimientos.

**Bueno saber**

- Los ingresos y gastos del Resumen solo cuentan movimientos de tipo **Ingreso** y **Gasto**. Los rendimientos,
  impuestos, ajustes y transferencias entre tus cuentas no cuentan como ingreso ni gasto.
- **Patrimonio hoy** suma tus cuentas, cajitas (con el estimado de hoy), CDTs (por el capital), fondos e inversiones
  (efectivo + posiciones) y **resta lo que debes en tarjetas de crédito** (la tarjeta dice "Activos … − deudas …").
  Lo que está en dólares se pasa a pesos con la TRM. En **Distribución del patrimonio** la dona reparte tus activos y
  debajo aparecen las deudas de tarjetas; la deuda de una tarjeta no le resta al banco en **Por entidad**. Si tienes CDTs activos, la tarjeta te
  dice cuántos intereses causados **no** está contando todavía.
- Si cambias a un mes anterior, las tarjetas y gráficas muestran ese mes, pero **Patrimonio hoy** sigue siendo el de
  hoy.
- Si ves el aviso "Hay montos en dólares sin TRM registrada…", registra la TRM en
  [Inversiones](#104-la-trm-dólar).

---

## 4. Movimientos

**Para qué sirve**: el historial completo de todo lo que entra, sale o se mueve entre tus cuentas, cajitas, CDTs,
fondos e inversiones. Aquí buscas, filtras, corriges y exportas.

**Qué muestra**

- Arriba, los filtros.
- Cuatro tarjetas con lo que estás viendo: **Movimientos** (cuántos), **Ingresos**, **Gastos** y **Neto (ingresos −
  gastos)**.
- La lista: **Fecha, Tipo, Categoría, Cuenta, Nota y Monto**, del más reciente al más antiguo. Las transferencias se
  ven como "Cuenta A → Cuenta B". Lo que hiciste con una tarjeta lleva una insignia con la tarjeta (por ejemplo,
  "•••• 4321"). Un ícono junto a la nota indica si el movimiento llegó por Telegram o si lo creó la
  app (automático).
- Si hay más de 50 resultados, abajo aparecen **Anterior**, "Página X de Y" y **Siguiente**.

Tipos de movimiento que puedes ver: Ingreso, Gasto, Transferencia, Rendimiento, Impuesto, Comisión, Ajuste, Compra
inversión y Venta inversión.

### 4.1 Registrar un gasto o un ingreso

1. Pulsa **Registrar** (computador) o **+** (celular). Se abre **Registrar movimiento**.
2. Elige el tipo: **Gasto** (viene marcado) o **Ingreso**.
3. Escribe el **Monto**.
4. Revisa **Pagar con** (en un gasto; viene la cuenta predeterminada y puedes elegir una de tus tarjetas, ver
   [6.2](#62-registrar-compras-con-la-tarjeta)) o la **Cuenta** (en un ingreso), y la **Fecha** (viene hoy).
5. Elige la **Categoría** (opcional; si no eliges, queda "Sin categoría"). La lista cambia según sea gasto o ingreso.
6. Si quieres, escribe una **Nota (opcional)**: te sirve después para buscar.
7. Pulsa **Guardar movimiento**. Verás "Movimiento registrado" y el saldo de la cuenta se actualiza.

### 4.2 Registrar una transferencia entre tus cuentas

Úsala cuando mueves plata de una cuenta tuya a otra (por ejemplo, de Bancolombia a Nequi). No cuenta como gasto ni
como ingreso.

1. **Registrar** → **Transferencia**.
2. Escribe el **Monto**, elige **Desde** (de dónde sale) y **Hacia** (a dónde llega). En "Hacia" no aparece la cuenta
   de origen.
3. **Guardar movimiento**.

En **Desde** y **Hacia** también aparecen tus cajitas, CDTs, fondos, cuentas de inversión y tarjetas de crédito,
agrupados por tipo. Una transferencia **hacia** una tarjeta de crédito es un pago de la tarjeta (ver
[6.5](#65-pagar-la-tarjeta)).

### 4.3 Transferencia entre monedas (pesos ↔ dólares)

Si las dos cuentas tienen moneda distinta (por ejemplo, Ahorros en COP → cuenta en USD), aparece el campo **Monto
recibido (USD)** con la pista "La cuenta destino tiene otra moneda".

1. En **Monto** escribe lo que sale, en la moneda de la cuenta de origen (por ejemplo, 400.000 COP).
2. En **Monto recibido** escribe lo que llega, en la moneda de destino (por ejemplo, 100 USD).
3. **Guardar movimiento**.

Ese campo es obligatorio: si lo dejas vacío verás "Escribe cuánto llega a la cuenta destino en USD".

### 4.4 Editar o borrar un movimiento

- **Editar** (ícono de lápiz): abre **Editar movimiento**; cambia lo que necesites y pulsa **Guardar cambios**. Solo
  se pueden editar ingresos, gastos y transferencias. Al editar no puedes convertir una transferencia en ingreso o
  gasto, ni al revés (bórrala y regístrala de nuevo).
- **Eliminar** (ícono de papelera): confirma en "¿Eliminar este movimiento?". Los saldos se recalculan solos.
- Los rendimientos, impuestos y ajustes no tienen lápiz (sí papelera).
- Las compras, ventas y dividendos de inversiones no se pueden editar ni borrar aquí: hazlo desde
  [Inversiones](#10-inversiones).
- Los movimientos que crea la app al liquidar un CDT, registrar un extracto de un fondo o abrir un producto conviene
  corregirlos desde su propia sección (por ejemplo, **Revertir** en CDTs), para que todo quede cuadrado.

### 4.5 Filtrar

Los filtros se guardan en la dirección de la página: si recargas, guardas el enlace o lo abres en otra pestaña, ves
exactamente lo mismo.

- **Fechas**: atajos **Este mes**, **Mes anterior**, **Últimos 30 días**, **Últimos 90 días**, **Este año** y
  **Todo** (el que viene por defecto). O escribe tus propias fechas en los campos **Desde** y **Hasta**.
- **Búsqueda**: escribe en **Buscar en notas, categoría…**. Busca en la nota, el nombre de la categoría y el de la
  cuenta, sin importar mayúsculas. Filtra tras una pausa corta.
- **Tipo**: marca uno o varios (Gasto, Ingreso, Transferencia, Rendimiento, Ajuste…).
- **Cuenta**: una o varias. Incluye las transferencias en las que esa cuenta es el destino.
- **Categoría**: una o varias, agrupadas en Gastos e Ingresos.
- **Tarjeta**: una o varias tarjetas, agrupadas en Crédito y Débito (también las archivadas).
- **Entidad**: **Todas las entidades** o un banco; muestra los movimientos de las cuentas de esa entidad.
- **Origen**: **Todo origen**, **Web** (lo que registraste en la app), **Telegram** o **Automático** (lo que crea la
  app: recurrentes, aperturas, liquidaciones de CDT, rendimientos de fondos).
- **Montos**: **Monto mín.** y **Monto máx.** Se aplican al salir del campo.

El botón **Limpiar** aparece cuando tienes algún filtro activo. Quita todos los filtros y la búsqueda, **pero
conserva el rango de fechas**.

### 4.6 Exportar a CSV (Excel)

Pulsa **CSV**. Se descarga `movimientos-AAAA-MM-DD.csv` **solo con lo que estás filtrando** (todas las páginas). Abre
bien en Excel en español: columnas Fecha, Tipo, Categoría, Cuenta, Entidad, Cuenta destino, Tarjeta, Monto, Moneda,
Nota y Origen; separadas por `;`, con tildes y con los gastos en negativo.

### 4.7 Montos en dólares en los totales

Las tarjetas de totales están en pesos. Los movimientos en USD se convierten con la TRM del cierre de su mes. Si ese
mes no tiene TRM registrada, no entran en los totales y verás "Hay movimientos en USD de meses sin TRM registrada: no
se incluyen en los totales". Registra la TRM en [Inversiones](#104-la-trm-dólar).

---

## 5. Cuentas

**Para qué sirve**: tus cuentas bancarias, billeteras digitales y efectivo, que es de donde sale y a donde llega el
dinero del día a día. Las tarjetas, cajitas, CDTs, fondos y cuentas de inversión tienen su propia sección.

**Qué muestra**

- Arriba, el **saldo disponible** sumando cuentas, billeteras y efectivo (solo las de pesos).
- Las cuentas agrupadas por **entidad** (las que no tienen entidad, en "Sin entidad"), con el subtotal de cada grupo
  y el saldo de cada cuenta. La predeterminada lleva la insignia **Predeterminada**.
- Si tienes tarjetas de crédito, la sección **Tarjetas de crédito (deudas)** con lo que debes en cada una (te lleva a
  la tarjeta). El total de esas deudas aparece arriba, junto al saldo disponible, y no se le resta.
- Abajo, la sección **Archivadas**, si tienes alguna.

### 5.1 Crear una cuenta

1. Pulsa **Nueva cuenta**.
2. **Tipo**: Cuenta bancaria (ahorros / corriente), Billetera digital (Nequi, Daviplata…) o Efectivo.
3. **Nombre** (por ejemplo, "Ahorros Bancolombia") y **Entidad** (o "Sin entidad").
4. **Moneda**: COP o USD.
5. **Saldo inicial** y **Fecha del saldo inicial**: lo que tenía la cuenta el día en que empiezas a registrarla en la
   app. Desde esa fecha en adelante, la app suma y resta tus movimientos.
6. **Notas (opcional)** y **Crear cuenta**.

El **Tipo** y la **Moneda** no se pueden cambiar después.

### 5.2 Acciones de cada cuenta

Junto al saldo de cada cuenta hay un botón de **balanza** (Cuadrar saldo) y un menú **⋯** con:

- **Ver movimientos**: abre Movimientos filtrado por esa cuenta.
- **Editar**: nombre, entidad, saldo inicial, fecha y notas.
- **Usar por defecto**: la vuelve la cuenta predeterminada.
- **Archivar** / **Restaurar**.
- **Eliminar**.

### 5.3 Cuadrar el saldo con el banco

Si el saldo de la app no coincide con el que muestra tu banco (olvidaste anotar algo, un cobro de cuota de manejo…):

1. Pulsa el botón de **balanza** de la cuenta. Se abre **Cuadrar saldo**, que te muestra el saldo en la app.
2. En **Saldo real** escribe lo que dice tu banco. La **Fecha** viene en hoy; si el saldo del banco es de otro día,
   cámbiala.
3. Pulsa **Registrar ajuste**.

La app crea un movimiento de tipo **Ajuste** por la diferencia (positivo o negativo, con la nota "Ajuste de saldo") y
el saldo queda igual al del banco. Si ya coincide verás "El saldo ya coincide, no hay nada que ajustar".

Consejo: antes de ajustar, busca en Movimientos si te faltó registrar algo. El ajuste no tiene categoría, así que no
aparece en tus gastos por categoría.

### 5.4 Archivar o eliminar

- **Eliminar** solo funciona con cuentas **sin movimientos** (por ejemplo, una que creaste por error). Si tiene
  historia verás "La cuenta tiene movimientos. Archívala en lugar de borrarla."
- **Archivar** la esconde de los selectores (Registrar, filtros, etc.) pero conserva toda su historia. Pasa a
  "Archivadas"; desde allí puedes **Restaurar**.
- Si archivas (o eliminas) la cuenta predeterminada, otra cuenta activa pasa a ser la predeterminada
  automáticamente. Al restaurar, la predeterminada no cambia sola.
- Si una cuenta archivada tenía recurrentes, esos recurrentes quedan en pausa.

---

## 6. Tarjetas

**Para qué sirve**: llevar tus tarjetas de crédito (cuánto debes, el cupo, las fechas de corte y de pago, los
extractos y los pagos) y de débito (cuánto gastas con cada una).

Cómo las entiende la app:

- Una **tarjeta de crédito** es una **deuda**: cada compra la sube y cada pago la baja. La compra cuenta como gasto
  **el día que compras**; pagar la tarjeta es una transferencia desde tu cuenta, así que **no** vuelve a contar como
  gasto (ver [preguntas frecuentes](#14-preguntas-frecuentes)).
- Una **tarjeta de débito** no tiene saldo propio: lo que pagas con ella sale de la cuenta que debita. La app solo
  recuerda con qué tarjeta pagaste.
- De la tarjeta solo se guardan el nombre, la franquicia, la entidad y, si quieres, los **últimos 4 dígitos**. Nunca
  el número completo, la fecha de vencimiento ni el código de seguridad.

**Qué muestra**

- Arriba: **Deuda total**, **Cupo disponible** y **Próximo pago** (el monto del mínimo, o del total, con la fecha
  límite más cercana).
- Una tarjeta por cada tarjeta de crédito con **Debes** (o **Saldo a favor**), la barra del cupo usado (en rojo y con
  "sobre el cupo" si te pasaste), el **Próximo corte**, la **Fecha límite de pago**, el **Extracto del …**, el **Pago
  mínimo** y el estado (con texto e ícono): **Pendiente**, **Pago parcial**, **Mínimo cubierto**, **Pagado**,
  **Vencido** o **Sin saldo por pagar**. Si el último corte aún no tiene extracto, verás **Estimado**.
- **Tarjetas de débito**: cada una con la cuenta que debita y lo **gastado este mes** con ella.
- Abajo, **Archivadas**, si tienes alguna.

### 6.1 Crear una tarjeta

1. **Nueva tarjeta** y elige **Crédito** o **Débito**.
2. **Nombre** (por ejemplo, "Visa Bancolombia"), **Entidad**, **Franquicia** (Visa, Mastercard, American Express u
   Otra) y, si quieres, los **Últimos 4 dígitos** (te sirven para reconocerla y para escribir `@4321` en Telegram).
3. Si es de **crédito**:
   - **Cupo (opcional)**.
   - **Deuda actual**: lo que debes hoy en la tarjeta (0 si está en cero).
   - **Registrar desde**: la fecha de esa deuda; las compras posteriores las registras como movimientos.
   - **Fechas del extracto**: el **Día de corte** y la **Fecha límite de pago**, que puede ser **Días después del
     corte** (por ejemplo, 15) o un **Día fijo del mes** (por ejemplo, el 5). Cópialas de tu extracto. Si el mes no
     tiene ese día (29, 30 o 31), el corte es el último día del mes.
4. Si es de **débito**: elige la **Cuenta que debita** (solo cuentas bancarias y billeteras).
5. **Crear tarjeta**.

No puedes tener dos tarjetas activas con el mismo nombre ("Ya tienes una tarjeta con ese nombre").

### 6.2 Registrar compras con la tarjeta

En **Registrar** → **Gasto**, el campo **Pagar con** tiene tus **Tarjetas de crédito**, tus **Tarjetas de débito**
(con la cuenta que debitan) y tus cuentas:

- Con una tarjeta de **crédito**, la deuda de la tarjeta sube y tu cuenta del banco no cambia.
- Con una de **débito**, el gasto sale de su cuenta.

En Movimientos esos gastos llevan una insignia con la tarjeta (por ejemplo, "•••• 4321") y puedes filtrarlos con
**Tarjeta**. Una compra en dólares regístrala por el **valor en pesos** que te cobró el banco. En Telegram, escribe la
tarjeta con `@` (ver [TELEGRAM_BOT.md](TELEGRAM_BOT.md)). Para cargar una suscripción a la tarjeta cada mes, crea un
[recurrente](#124-recurrentes) de gasto con la tarjeta.

### 6.3 Fechas de corte

Si el banco cambia el día de corte o la fecha límite, no edites la tarjeta: abre su detalle → **Fechas de corte** →
**Cambiar fechas** (o el menú **⋯** → **Fechas de corte**):

1. Escribe el nuevo **Día de corte** y la **Fecha límite de pago**.
2. **Aplica desde**: el día desde el que rige el cambio.
3. **Guardar fechas**.

Los extractos ya cerrados no cambian. En el historial, la regla que rige hoy dice **Vigente** y una futura,
**Programada**; puedes borrar una regla con la papelera (no la primera). No se puede aplicar un cambio antes del día en
que empezaste a registrar la tarjeta, ni en o antes de un extracto ya cerrado.

### 6.4 Registrar el extracto del banco

Después de cada corte la app cierra el extracto sola (al día siguiente del corte) con el saldo que calcula con tus
movimientos. Lo que no puede saber es el **pago mínimo**: ese lo pone el banco. Cuando te llegue el extracto:

1. **Registrar extracto**.
2. Elige la **Fecha de corte** (solo aparecen cortes que ya pasaron).
3. Copia el **Pago mínimo**. El **Saldo del extracto** viene calculado; cámbialo solo si el banco dice otra cosa (por
   ejemplo, por intereses que aún no registraste).
4. **Guardar extracto**.

Mientras el último corte no tenga extracto, la tarjeta lo muestra como **Estimado** (con el saldo calculado y sin
mínimo).

### 6.5 Pagar la tarjeta

1. **Pagar tarjeta**. Arriba ves cuánto debes y el extracto que vas a pagar con su fecha límite.
2. Elige cómo pagar (cada opción trae su monto calculado):
   - **Pago mínimo**: lo que falta del mínimo del extracto. Se habilita cuando registras el mínimo.
   - **Pago total del extracto**: lo que falta del saldo del extracto.
   - **Pago total de la deuda**: todo lo que debes, incluidas las compras después del corte.
   - **Abono**: el monto que quieras.

   Las que no aplican aparecen deshabilitadas con el motivo ("Registra el mínimo del extracto", "Ya está cubierto", "El
   extracto ya está pagado").
3. Revisa el **Monto**, la **Fecha** y **Pagar desde** (una cuenta bancaria, billetera, efectivo o cajita en pesos).
4. **Registrar pago**. Verás "Pago de $ … registrado" con **Deshacer**, por si te equivocaste.

Si un abono queda por debajo del mínimo, la app te avisa antes de pagar ("Es menos que el pago mínimo pendiente…: el
banco puede cobrar intereses de mora"); puedes pagarlo igual. El estado del extracto cambia solo según lo que pagas:
**Mínimo cubierto** cuando cubres el mínimo, **Pagado** con el total y **Vencido** si pasa la fecha límite sin cubrir
el mínimo.

También cuenta como pago una **transferencia** que registres desde tu cuenta **hacia** la tarjeta en Movimientos, y el
pago que hagas desde Telegram (`pago tarjeta visa minimo`), que siempre te pide confirmar.

### 6.6 Intereses, cuota de manejo y devoluciones

Menú **⋯** de la tarjeta → **Cargo del banco**:

- **Intereses**, **Cuota de manejo** u **Otro cargo del banco**: suben la deuda. Cuentan aparte como gasto financiero
  (tipo **Comisión**), no en los "Gastos del mes", y se ven en [Tableros](#11-tableros).
- **Devolución o reverso**: baja la deuda y entra como ingreso en la categoría **Reembolsos**.

### 6.7 Cuadrar la deuda con el banco

Si lo que debes según la app no coincide con el banco: menú **⋯** → **Cuadrar deuda** → escribe **Lo que debes según
el banco** → **Cuadrar deuda**. La app crea un ajuste por la diferencia ("La deuda subió…" o "La deuda bajó…"). Si la
diferencia son intereses o la cuota de manejo, mejor usa **Cargo del banco**: así quedan como gasto financiero.

### 6.8 Detalle de una tarjeta

Toca el nombre de la tarjeta:

- **Debes**, **Cupo disponible** y **Próximo corte** (con el periodo y la fecha límite).
- **Deuda al cierre de cada mes**: gráfica con **Ver como tabla**.
- **Próximo pago** y la barra del cupo.
- **Compras a cuotas**: las compras diferidas (ver [Compras a cuotas](#611-compras-a-cuotas)).
- **Extractos**: cada uno con su corte, fecha límite, saldo, mínimo, lo pagado y el estado (y, si hay compras a
  cuotas, **Incluye cuotas**). La fecha del corte te lleva a los movimientos de ese periodo.
- **Fechas de corte**: el historial.
- **Movimientos del periodo**: lo que va desde el último corte.

El detalle de una tarjeta de débito muestra lo gastado este mes, la cuenta que debita y los movimientos con la tarjeta.

### 6.9 Editar, archivar o eliminar

- **Editar** (menú **⋯**): nombre, franquicia, últimos 4 dígitos, entidad y cupo (en débito, también la cuenta que
  debita). Para las fechas de corte usa **Fechas de corte**.
- **Archivar**: la esconde (de "Pagar con" también) y su deuda sale del total; **Restaurar** la devuelve.
- **Eliminar** solo funciona sin movimientos ("La tarjeta tiene movimientos. Archívala en lugar de borrarla.").

### 6.10 Recordatorios de pago

Si vinculaste [Telegram](#125-telegram), el bot te avisa antes de la fecha límite (3 días antes, si no lo cambias), el
mismo día y, si se venció sin cubrir el mínimo, al día siguiente. Solo te avisa si te falta cubrir el mínimo. Cámbialo o
apágalo en Configuración → [Preferencias](#126-preferencias) → **Recordatorios de tarjetas**.

### 6.11 Compras a cuotas

Si el banco te difirió una compra a cuotas, regístralo para que el extracto de la app cuadre con el del banco:

1. Registra la compra como siempre (**Registrar** → **Gasto** → **Pagar con** la tarjeta), por el valor total.
2. En el detalle de la tarjeta, sección **Compras a cuotas** → **Diferir una compra**.
3. Elige la compra (las de los últimos 12 meses con esa tarjeta), el **Número de cuotas** (2 a 48), la **Tasa** E.A.
   del extracto (0 si es sin intereses) y la **Forma de las cuotas**: **Abono fijo a capital** (la cuota baja cada mes,
   lo usual en Colombia) o **Cuota fija** (siempre la misma). Mientras escribes ves la primera cuota y los intereses
   de toda la compra. → **Diferir**.

Qué cambia:

- **Debes** sigue mostrando toda la compra (le debes todo al banco) y avisa cuánto está **diferido a cuotas, aún sin
  facturar**. El gasto del mes también es la compra completa.
- Cada **extracto** cobra solo la cuota del mes (capital + intereses): **Pago total del extracto** paga eso, y **Pago
  total de la deuda** incluye lo diferido.
- Los **intereses** de cada cuota se registran solos al cerrar el extracto, como **Comisión** del día del corte
  ("Intereses cuota 2/6 · Televisor").

En la tabla ves cuántas cuotas van facturadas, la tasa (E.A. y mensual), la **Próxima cuota** y lo **Por facturar**.
En el menú **⋯** de cada compra:

- **Tabla de amortización**: cada cuota con su corte, capital, intereses y saldo.
- **Cambiar cuotas o tasa**: los intereses ya registrados se recalculan.
- **Ya la pagué completa**: si le pagaste al banco lo que faltaba, pon la fecha; desde ahí no se cobran más cuotas
  ni intereses. El pago regístralo con **Pagar tarjeta** (un abono o el pago total de la deuda). **Deshacer pago
  anticipado** lo revierte.
- **Dejar de diferir**: la compra vuelve a cobrarse completa y se borran sus intereses (la compra no se borra).

Si editas la compra (monto o fecha) los intereses se recalculan; si la borras, se borran también sus intereses. El
banco puede cobrar la primera cuota por los días desde la compra: si sus intereses no cuadran, borra el de la app en
Movimientos y registra el del banco con **Cargo del banco**.

---

## 7. Cajitas

**Para qué sirve**: llevar tus bolsillos de ahorro que pagan intereses todos los días (como las cajitas de Nu), con
su tasa E.A., cuánto llevas ganado y, si quieres, una meta.

**Qué muestra**

- Tarjetas arriba: **Ahorrado (registrado)**, **Estimado hoy** (con lo "causado sin registrar") y **Tasa promedio
  ponderada** de tus cajitas activas.
- Una tarjeta por cajita: saldo registrado, insignia con la tasa vigente, "≈ $ … estimado hoy", la barra de la meta
  (si tiene) y los botones **Agregar dinero**, **Retirar**, **Registrar rendimientos** y **Cambiar tasa**.

**Registrado vs. estimado**: el banco te paga intereses a diario, pero la app no se conecta con tu banco. El **saldo
registrado** es lo que tú has anotado. El **estimado hoy** es ese saldo más los intereses que la app calcula con tus
tasas desde la última vez que registraste rendimientos. Ver [FINANCIAL_CALCULATIONS.md](FINANCIAL_CALCULATIONS.md).

### 7.1 Crear una cajita

1. **Nueva cajita**.
2. **Nombre** y **Entidad**. Opcional: **Vive dentro de** (la cuenta o billetera donde está la cajita, por ejemplo tu
   cuenta Nu), **Meta**, **Fecha meta** y **Notas**.
3. **Tasa E.A. actual** y **Vigente desde**.
4. En **¿Cómo empieza?** elige:
   - **Ya tenía dinero**: escribe el **Saldo actual**. No mueve plata de ninguna cuenta.
   - **Mover desde una cuenta**: elige **Desde** (una cuenta en pesos) y el **Monto**. La app registra la
     transferencia de esa cuenta a la cajita.
5. **Fecha de apertura**: si la cajita es antigua, pon la fecha real; la tasa se aplica desde ahí. Mientras no
   cambies "Vigente desde" a mano, sigue a la fecha de apertura.
6. **Crear cajita**.

### 7.2 Agregar o retirar dinero

- **Agregar dinero**: elige **Desde** qué cuenta, el **Monto** y la **Fecha** → **Agregar dinero**.
- **Retirar**: elige **Hacia** qué cuenta → **Retirar dinero**.

Ambas son transferencias entre tus cuentas (no son ingreso ni gasto).

### 7.3 Registrar los rendimientos que te pagó el banco

Cuando tu banco te muestre los intereses (por ejemplo, a fin de mes):

1. **Registrar rendimientos**. El campo **Rendimientos recibidos** viene con el estimado de la app.
2. Cámbialo por el **valor real** que te pagó la entidad, revisa la **Fecha** y, si quieres, una **Nota**.
3. **Registrar rendimientos**.

El saldo registrado sube, aparece un movimiento de tipo **Rendimiento** y la próxima estimación arranca desde esa
fecha. Si la cajita perdió dinero (poco común), escribe el valor con signo menos. No acepta 0.

### 7.4 Cambiar la tasa

Las tasas de las cajitas cambian seguido. No edites la cajita para eso: usa **Cambiar tasa**.

1. **Cambiar tasa** → **Nueva tasa** y **Vigente desde**.
2. **Guardar tasa**.

Los días anteriores conservan la tasa que tenían, así que el estimado sigue siendo correcto. Puedes registrar una
tasa con fecha futura: queda **Programada** y empieza a contar ese día.

### 7.5 Detalle de una cajita

Pulsa el nombre de la cajita o **⋯ → Ver detalle**. Verás:

- Tarjetas **Saldo registrado**, **Estimado hoy**, **Tasa vigente** y **Rendimientos registrados** (con los de este
  año).
- **Saldo mensual** (gráfica) y **Meta**.
- **Historial de tasas**, con **Nueva tasa** y la papelera para borrar una tasa mal registrada (la cajita debe
  conservar al menos una). Con 2 o más tasas aparece la gráfica **Tasa E.A. por mes**.
- **Movimientos** de la cajita, con **Ver todos**.

### 7.6 Metas

Ponle a la cajita una **Meta** y, opcional, una **Fecha meta** (al crearla o con **⋯ → Editar**). La barra muestra
el porcentaje, cuánto falta, cuánto tendrías que ahorrar al mes para llegar a tiempo y "¡Meta alcanzada!" cuando
llegas. El avance se mide con el **saldo registrado**. Las metas también aparecen en [Resumen](#3-resumen).

### 7.7 Editar, archivar o eliminar

En el menú **⋯**: **Editar** (nombre, entidad, "Vive dentro de", meta, saldo inicial y fecha de apertura),
**Archivar** / **Restaurar** y **Eliminar**. Igual que las cuentas, solo se eliminan cajitas sin movimientos; si
tiene historia, archívala. Una cajita archivada sale de los totales.

---

## 8. CDTs

**Para qué sirve**: llevar tus certificados de depósito a término: cuándo vencen, cuánto llevas causado, cuánta
retención te van a descontar y cuánto vas a recibir.

**Qué muestra**

- Tarjetas: **Invertido en CDTs activos** (con cuándo vence el próximo), **Intereses causados a hoy** (brutos),
  **Intereses netos al vencimiento** e **Intereses ya recibidos** (de los ya liquidados).
- Si alguno ya venció, un aviso "Tienes 1 CDT vencido pendiente por liquidar".
- **Activos**: una tarjeta por CDT con su estado (**Vigente**, **Vence pronto** cuando faltan 15 días o menos, o
  **Vencido — pendiente por liquidar**), el avance del plazo ("Día N de M"), tasa, fecha de vencimiento, intereses
  causados, intereses netos al final, total a recibir y forma de pago de intereses. Si el CDT paga intereses
  mensual, trimestral o semestralmente, también **Pagos de intereses recibidos** ("N de M", con fecha y monto neto de
  cada uno) y, en vez de "Total a recibir", **Por recibir al liquidar**.
- **Liquidados**: los CDTs que ya cobraste, con la fecha, a dónde llegó la plata, el total recibido y los intereses
  netos.

### 8.1 Crear un CDT

1. **Nuevo CDT**.
2. **Banco o entidad**, **Monto invertido**, **Fecha de apertura**.
3. **Plazo en días**: escríbelo o usa los atajos **90 d**, **180 d**, **360 d**, **540 d**.
4. **Tasa E.A.** y **Pago de intereses** (Al vencimiento, Mensual, Trimestral o Semestral).
5. Mira la **vista previa**: fecha de vencimiento, intereses brutos, retención, intereses netos y "Total al
   vencimiento". Es un estimado; el valor exacto lo confirma el banco al liquidar.
6. Opcional, en **Más detalles**: **Nombre** (si lo dejas vacío se arma solo, tipo "CDT Bancolombia · 90 días"),
   **N.º de certificado**, **Retención en la fuente** (viene en 4 %, lo usual), **Renovación automática** y
   **Notas**.
7. En **¿De dónde sale el dinero?**:
   - **Ya tengo el CDT**: lo registras sin mover plata de tus cuentas (un CDT que abriste antes de usar la app).
   - **Sale de una cuenta**: elige la **Cuenta de origen** (en pesos). La app registra la transferencia en la fecha de
     apertura.
8. **Crear CDT**.

### 8.2 Liquidar un CDT (cuando el banco te paga)

Cuando el CDT vence y el banco te consigna, liquídalo para registrar los intereses y a dónde llegó la plata. Si está
vencido, el botón **Liquidar** aparece resaltado.

1. **Liquidar**.
2. **El dinero llega a**: viene tu cuenta predeterminada; puede ser otra cuenta en pesos o una cajita.
3. **Fecha de liquidación**: viene la de vencimiento (o hoy, si aún no ha vencido). No puede ser futura ni anterior a
   la apertura.
4. **Intereses brutos** y **Retención en la fuente**: vienen calculados. **Cópialos del comprobante del banco**. Si
   cambias los intereses, la retención se recalcula sola, hasta que la edites a mano.
5. Revisa el resumen (**Capital**, **Intereses netos**, **Total a recibir**) y pulsa **Liquidar CDT**.

La app registra tres movimientos: el **Rendimiento** (intereses brutos), el **Impuesto** (la retención) y la
transferencia del total a la cuenta destino. El CDT pasa a **Liquidados**.

Si liquidas antes del vencimiento, la app te avisa: los intereses sugeridos son los causados hasta esa fecha, y
muchos bancos no permiten redimir un CDT antes de tiempo.

Si vinculaste [Telegram](#125-telegram), el bot te envía cada mañana un "Recordatorio de CDTs" con los que vencen
hoy, los que vencen en 3 días y los vencidos que aún no has liquidado.

### 8.3 Registrar los intereses de un CDT con pago periódico

Si tu CDT paga los intereses cada mes, trimestre o semestre, registra cada pago cuando el banco te consigne; así la
liquidación final no los vuelve a contar.

1. En la tarjeta del CDT, **Registrar intereses**.
2. Arriba ves qué pago toca según el calendario ("el pago N es el …").
3. **Los intereses llegan a**: la cuenta en pesos (o cajita) donde te consignaron.
4. **Fecha del pago**, **Intereses brutos** y **Retención en la fuente** vienen del calendario; **cópialos del
   comprobante del banco** si son distintos.
5. **Registrar intereses**.

El pago aparece en **Pagos de intereses recibidos** con un botón para deshacerlo. Los intereses del **último
período** se registran al **liquidar** (el diálogo de liquidar ya descuenta lo que recibiste y te lo avisa).

### 8.4 Renovar un CDT

Si el banco renovó tu CDT (o lo vas a renovar):

1. En el diálogo de liquidar, activa **Renovar al liquidar** (viene activado si el CDT tenía "Renovación
   automática"). El botón cambia a **Liquidar y continuar con la renovación**.
2. Después de liquidar se abre **Renovar …** con el monto recibido, la fecha de liquidación, el mismo plazo, tasa,
   entidad y retención. **Confirma con el banco la tasa nueva**: suele cambiar.
3. **El dinero sale de**: normalmente la cuenta a la que llegó la liquidación.
4. **Renovar CDT**.

Si cierras la ventana sin renovar, el CDT queda liquidado y en **Liquidados** tiene el botón **Renovar** para hacerlo
después. Un CDT renovado muestra "Renovado en …".

### 8.5 Revertir una liquidación

Si liquidaste por error o con valores equivocados: en **Liquidados**, **Revertir** → confirma. Se borran los
intereses, la retención y la transferencia de la liquidación y el CDT vuelve a **Activos**. Si ese CDT ya se renovó,
primero elimina el CDT de la renovación.

### 8.6 Editar o eliminar

- **Editar** (solo CDTs activos): si cambias el monto o la fecha, también se ajusta la transferencia de apertura (si
  la hubo). Para editar uno liquidado, revierte primero la liquidación.
- **Eliminar**: borra el CDT y su transferencia de apertura; el dinero vuelve a la cuenta de origen. Úsalo solo si lo
  registraste por error. Un CDT liquidado no se elimina: revierte primero.

---

## 9. Fondos

**Para qué sirve**: llevar tus fondos de inversión colectiva (FIC). Su valor cambia todos los días, así que la
forma de saber cuánto rinden de verdad es **registrar el extracto cada mes**.

**Qué muestra**

- Tarjetas: **Total en fondos**, **Rendimiento último mes** (últimos 30 días) y **Rendimiento acumulado registrado**.
- Una tarjeta por fondo: saldo, insignia del **perfil de riesgo** (Conservador, Moderado o Agresivo), **Último
  extracto**, **Rentabilidad E.A.**, **Rendimiento 30 días** y **Comisión anual** (con un estimado de cuánto te cuesta
  al mes). Botones **Registrar extracto**, **Aportar**, **Retirar** y **Ver detalle**.
- **Archivados**, si tienes alguno.

### 9.1 Crear un fondo

1. **Nuevo fondo**.
2. **Nombre**, **Entidad**, **Nombre oficial del fondo (opcional)** (como aparece en el extracto), **Perfil de
   riesgo** y **Comisión anual (opcional)**.
3. En **¿Cómo entra el dinero inicial?**:
   - **Ya tengo saldo**: escribe el **Saldo actual** y **A la fecha**.
   - **Lo fondeo ahora**: elige **Desde la cuenta** (en pesos), el **Monto** y la **Fecha**. La app registra la
     transferencia.
4. **Crear fondo**.

### 9.2 Registrar el extracto del mes

1. **Registrar extracto**. El diálogo te muestra el saldo que tiene el fondo en la app.
2. **Fecha de corte**: viene sugerido el último día del mes anterior.
3. **Saldo total**: cópialo del extracto. Es el único dato obligatorio.
4. Opcionales, también del extracto: **Rentabilidad E.A.**, **Rendimientos acumulados**, **Aportes históricos** y
   **Retiros históricos**.
5. **Guardar extracto**.

La diferencia entre el saldo del extracto y el saldo de la app se registra como **Rendimiento** (puede ser negativo)
y verás, por ejemplo, "Extracto guardado · rendimiento +$ 12.000". No se pueden registrar extractos con fecha futura,
anterior a la apertura o en una fecha que ya tiene extracto.

### 9.3 Aportes y retiros

Usa **Aportar** y **Retirar** cada vez que metes o sacas plata del fondo. Así el rendimiento del extracto no se
confunde con el dinero que tú pones o sacas. Ambos son transferencias con una de tus cuentas.

### 9.4 Detalle de un fondo y descuadres

**Ver detalle** muestra tarjetas (**Saldo**, **Rentabilidad E.A.**, **Rendimientos acumulados**, **Aportes
históricos**, **Retiros históricos**, **Comisión de administración**), las gráficas **Saldo mes a mes** y
**Rentabilidad E.A.**, la tabla **Extractos** y los **Movimientos** del fondo.

- En la tabla **Extractos** puedes editar (lápiz) o eliminar (papelera) un extracto. Al cambiar o borrar uno, la app
  recalcula los rendimientos de los extractos siguientes.
- **Descuadre**: si registras un aporte o retiro con fecha **anterior** a un extracto ya guardado, el saldo de la app
  deja de coincidir con ese extracto. Verás "El saldo no cuadra con un extracto" en la tarjeta y, en el detalle, "El
  saldo de la app no cuadra con el extracto del …". Pulsa **Recalcular rendimientos** y la app ajusta los
  rendimientos para que todo vuelva a cuadrar.
- Arriba a la derecha del detalle están **Editar fondo** (lápiz), **Archivar fondo** / **Restaurar fondo** y
  **Eliminar fondo**. Solo se eliminan fondos sin aportes ni retiros (sus extractos se borran con él); si tiene
  historia, archívalo. Un fondo archivado sale de los totales.

---

## 10. Inversiones

**Para qué sirve**: llevar tus ETFs, acciones, bonos y demás en tus cuentas de broker (por ejemplo, Trii), en pesos o
en dólares. **La app no consulta precios ni la TRM en internet: los registras tú.**

**Qué muestra**

- Tarjetas: **Valor total** (posiciones + efectivo, en pesos), **Ganancia no realizada** (si vendieras hoy),
  **Ganancia realizada** (de lo que ya vendiste) y **Dividendos recibidos** (netos de retención).
- Una tarjeta por cuenta de inversión: valor total (y su equivalente en pesos si es en dólares), **Efectivo
  disponible**, la tabla de posiciones (**Instrumento, Cantidad, Costo prom., Precio, Valor, G/P no realizada**) y,
  si ya vendiste todo de algo, **Posiciones cerradas**.
- **Operaciones recientes**, con lápiz y papelera para corregirlas.
- A la derecha (abajo en el celular): **TRM (dólar)**, **Distribución** (dona en pesos por instrumento y efectivo),
  **Instrumentos y precios** y **¿Qué es un ETF?**.

### 10.1 Primeros pasos en Inversiones

1. **Nueva cuenta de inversión**: **Nombre** (por ejemplo, "Trii USD"), **Entidad (opcional)**, **Moneda de la
   cuenta** (Dólares o Pesos) y **Notas** → **Crear cuenta**. La moneda no se puede cambiar después.
2. **Agregar dinero** en la tarjeta de la cuenta: elige **Desde** qué cuenta sale la plata. Si la cuenta de inversión
   está en dólares y la de origen en pesos, escribe también el **Monto recibido (USD)**, que es lo que de verdad llegó
   al broker.
3. En **Instrumentos y precios** → **Nuevo instrumento**: **Ticker** (VOO), **Nombre**, **Tipo** (ETF, Acción, Bono,
   Cripto u Otro), **Cotiza en** (USD o COP) y **Bolsa (opcional)** → **Crear instrumento**.
4. Registra tu primera compra (siguiente punto).

### 10.2 Compras, ventas y dividendos

1. **Registrar operación** (arriba o en la tarjeta de la cuenta).
2. Elige **Compra**, **Venta** o **Dividendo**.
3. **Cuenta de inversión**, **Instrumento** (solo aparecen los que cotizan en la moneda de la cuenta) y **Fecha** (no
   puede ser futura).
4. Para compra o venta: **Cantidad** (admite fracciones, como 0,5), **Precio por unidad** y **Comisión (opcional)**.
   Para dividendo: **Dividendo bruto** y **Retención (opcional)**.
5. **Nota (opcional)**: si la dejas vacía se genera sola ("Compra 1,5 VOO").
6. Revisa la vista previa (cuánto sale o entra a la cuenta y el efectivo que queda) y pulsa **Registrar compra** /
   **Registrar venta** / **Registrar dividendo**.

Consejos:

- Si la compra deja la cuenta en negativo, la app te avisa: casi siempre es porque falta registrar el depósito al
  broker (**Agregar dinero**). Puedes guardar igual.
- Para vender rápido, usa **Vender** en la fila de la posición: viene con la cuenta y el instrumento elegidos y te
  muestra cuántas unidades tienes (con un botón para **Vender todo**). La app no te deja vender más unidades de las
  que tenías en esa fecha.
- Cada operación crea su movimiento de efectivo en Movimientos, pero se edita y se borra **solo desde aquí**.

### 10.3 Actualizar precios

Una posición se valora con el último precio que conozca la app: el que registres o, si no hay uno más reciente, el
de tu última compra o venta ("de la última operación").

Para registrar el precio de hoy: ícono de **etiqueta** (**Actualizar precio**) en la fila de la posición o en
**Instrumentos y precios** → **Precio por unidad** y **Fecha** → **Guardar precio**. Hazlo cada vez que quieras ver
tu ganancia actualizada (por ejemplo, una vez al mes).

### 10.4 La TRM (dólar)

La TRM es lo que vale un dólar en pesos. La app la usa para pasar a pesos todo lo que está en dólares: el Resumen,
el patrimonio, los totales de Movimientos y esta pantalla.

- En la tarjeta **TRM (dólar)** pulsa **Actualizar** → **1 USD =** y **Fecha** → **Guardar TRM**. Si ya había una TRM
  en esa fecha, se reemplaza.
- Si tienes cuentas en dólares y no hay TRM registrada verás "Tienes cuentas en dólares y no hay TRM registrada: los
  totales en pesos no las incluyen", con el botón **Registrar TRM**.
- Para lo de hoy se usa la TRM más reciente. Para los movimientos de un mes se usa la TRM vigente al cierre de ese mes.
  Por eso conviene registrarla al menos una vez al mes.

### 10.5 Editar, archivar o eliminar

- **Instrumentos**: lápiz para editar. Si ya tiene operaciones, "Cotiza en" queda bloqueado y no se puede eliminar.
- **Cuenta de inversión**: **Editar** (la moneda queda bloqueada), **Archivar** / **Restaurar** y **Eliminar** (solo
  sin movimientos). Si archivas una cuenta con posiciones abiertas, esas posiciones siguen contando en tu portafolio;
  lo normal es archivarla después de vender todo y retirar el efectivo.

---

## 11. Tableros

**Para qué sirve**: análisis más profundos que el Resumen: tu flujo de caja en varios meses, tus gastos más grandes,
comparaciones entre períodos y cuánto rinde cada producto.

Debajo del título hay accesos directos a cada sección: **Flujo de caja**, **Top de gastos**, **Tarjetas** (si
tienes), **Comparar por categoría** y **Rentabilidad**. Si aún no tienes datos, verás un solo mensaje "Aún no hay datos para tus tableros".

### 11.1 Rango de meses (Flujo de caja y Top de gastos)

Arriba de todo eliges el rango: atajos **Últimos 3 meses**, **Últimos 6 meses**, **Últimos 12 meses** (el que viene
por defecto), **Este año** y **Año anterior**, o tus propios meses en **Desde** y **Hasta** → **Aplicar**.

- **Flujo de caja**: **Ingresos** y **Gastos** del rango (con el promedio al mes), **Ahorro neto** con su tasa de
  ahorro y **Meses en déficit** (meses en que gastaste más de lo que entró). La gráfica muestra el ahorro neto de cada
  mes: hacia arriba si sobró, hacia abajo si faltó. **Detalle por mes** abre la tabla con Ingresos, Gastos, Neto, Tasa
  de ahorro y Acumulado.
- **Top de gastos**: los 10 gastos individuales más grandes del rango, con fecha, categoría, cuenta y qué porcentaje
  del gasto total representan.

### 11.2 Comparar por categoría

Compara tus gastos (o ingresos) por categoría entre dos períodos.

- **Mes vs mes** o **Año vs año**; **Gastos** o **Ingresos**.
- Las flechas cambian de período.
- Si el período actual no ha terminado, la comparación es justa: compara "hasta el día de hoy" contra el mismo tramo
  del período anterior.
- Verás una gráfica de barras por categoría y una tabla con la diferencia de cada una (con flecha y signo) y el total.

### 11.3 Rentabilidad de tus productos

Cuánto rinden tus **cajitas, CDTs y fondos** (las inversiones en bolsa no entran aquí):

- Un recuadro por tipo con la **E.A. promedio ponderada por saldo**, el saldo y los rendimientos, y uno **Total**.
- La gráfica **E.A. por producto**, de mayor a menor.
- Una tabla con cada producto activo (el nombre lleva a su detalle), sus rendimientos registrados y lo **causado sin
  registrar**.
- **Productos cerrados**: los CDTs ya liquidados, cuyos rendimientos siguen contando en el acumulado.

### 11.4 Tarjetas

Con el mismo rango de meses de arriba (si tienes tarjetas):

- **Gastado con tarjetas** (crédito y débito), **Intereses y cuotas de manejo** (lo que te cobró el banco) y **Deuda
  al final del rango** de tus tarjetas de crédito.
- **Gasto por tarjeta**: barras por mes, una por tarjeta.
- **Intereses y cuotas de manejo**: lo que te cobraron cada mes.
- **Deuda de las tarjetas de crédito**: cómo cambió lo que debes en cada una.

Cada gráfica tiene **Ver como tabla**, y cada tarjeta conserva su color aunque cambies el rango.

---

## 12. Configuración

Tiene seis pestañas: **Seguridad**, **Entidades**, **Categorías**, **Recurrentes**, **Telegram** y **Preferencias**.
La pestaña elegida queda en la dirección de la página, así que puedes recargar o guardar el enlace.

### 12.1 Seguridad

**Verificación en dos pasos** (muy recomendada): además de la contraseña, la app te pide un código de 6 dígitos de
tu celular al iniciar sesión.

1. Escribe **Tu contraseña** y pulsa **Activar verificación en dos pasos** (la app la pide para confirmar que eres tú).
2. En Google Authenticator (o Authy, 1Password…) toca "+" → "Escanear código QR" y escanea el código. Si no puedes,
   usa la **Clave manual**.
3. Escribe el código de 6 dígitos que muestra la app del celular y pulsa **Activar**. Si dice "Código inválido. Revisa
   la hora de tu celular…", revisa que la hora del celular esté en automático.
4. Aparecen **10 códigos de recuperación**. **Guárdalos en un lugar seguro** (por ejemplo, tu gestor de contraseñas):
   no se vuelven a mostrar. **Copiar** los copia todos. Pulsa **Ya los guardé**.

Con la verificación activa ves la insignia **Activa** y cuántos códigos de recuperación te quedan ("Códigos de
recuperación disponibles: N de 10"). Para **Nuevos códigos de recuperación** o **Desactivar** te pide tu contraseña y
un código de la app. Al generar códigos nuevos, los anteriores dejan de servir. Qué hacer si pierdes el celular: ver
"Recuperar el acceso" en [SECURITY.md](SECURITY.md).

**Cambiar contraseña**: **Contraseña actual**, **Nueva contraseña** (mínimo 10 caracteres; una frase larga es más
segura) y **Confirmar nueva contraseña**. Al cambiarla se cierran tus otras sesiones abiertas.

**Sesiones activas**: los dispositivos donde tienes la sesión abierta. La tuya dice **Esta sesión**; en las demás
puedes pulsar **Cerrar**. Cierra las que no reconozcas.

**Intentos de inicio de sesión**: los 10 más recientes con tu usuario (fecha, IP y si fue exitoso o fallido). Si ves
fallos que no hiciste tú, cambia la contraseña.

### 12.2 Entidades

Los bancos, billeteras y brokers donde tienes productos. Sirven para agrupar tus cuentas y como filtro en Movimientos.
Cada una muestra cuántos productos tiene.

- **Nueva entidad**: **Nombre** y **Color** → **Guardar**. No puede repetirse el nombre.
- Lápiz para editar; papelera para eliminar. Al eliminar una entidad, sus cuentas **no se borran**: quedan "Sin
  entidad".

### 12.3 Categorías

Clasifican tus ingresos y gastos. Hay dos pestañas: **Gastos** e **Ingresos**.

- **Nueva categoría**: **Nombre**, **Color**, **Ícono** y **Palabras clave (separadas por coma)**, por ejemplo
  "almuerzo, rappi, restaurante" → **Guardar**. Las palabras clave ayudan al bot de Telegram a adivinar la categoría
  de lo que le escribes.
- Lápiz para editar.
- Las categorías no se borran: se **archivan**. Una categoría archivada ya no aparece al registrar, pero los
  movimientos viejos la conservan. Puedes restaurarla cuando quieras.

### 12.4 Recurrentes

Ingresos y gastos que se repiten: salario, arriendo, suscripciones. La app crea los movimientos por ti cuando llega
cada fecha.

**Crear un recurrente**

1. **Nuevo recurrente** (se habilita cuando tienes al menos una cuenta, billetera, efectivo o cajita).
2. **Gasto** o **Ingreso**.
3. **Nombre** (será la nota de cada movimiento, por ejemplo "Arriendo"), **Monto**, **Cuenta** y **Categoría**. En
   un gasto el campo se llama **Cuenta o tarjeta de crédito**: elige la tarjeta para una suscripción que te cobran en
   ella (a una tarjeta solo se cargan gastos).
4. **Se repite**: Diario, Semanal, Quincenal (cada 14 días) o Mensual.
5. **Primera fecha**. En los mensuales, se repite ese día de cada mes; si es 31, en los meses cortos cae el último día
   del mes.
6. **Hasta (opcional)**: déjalo vacío si no tiene fin.
7. Revisa la vista previa con las próximas fechas y **Crear recurrente**.

Si la primera fecha ya pasó, al guardar la app crea de una vez los movimientos pendientes (la vista previa te dice
cuántos). Los movimientos que crea un recurrente tienen origen **Automático**.

**Día a día**

- Cada día la app crea los movimientos cuya fecha ya llegó. **Poner al día** lo hace en el momento. Nunca duplica
  movimientos: si todo está al día verás "Todo está al día".
- **Pausar** / **Reanudar**: mientras está en pausa no crea nada. Al reanudar, **no** crea los movimientos de las
  fechas que pasaron durante la pausa: sigue con la próxima fecha desde hoy.
- **Editar** (lápiz): los cambios (por ejemplo, un arriendo nuevo) aplican a los próximos movimientos; los ya creados
  no cambian. Al editar, el campo se llama **Próxima fecha**.
- Insignias: **En pausa**, **En pausa · cuenta archivada** (si archivaste su cuenta) y **Terminado** (cuando pasó la
  fecha final; para reactivarlo, edítalo y cambia o quita "Hasta").
- **Eliminar**: deja de crear movimientos. Los que ya creó **se conservan** en Movimientos (bórralos allí si quieres).

### 12.5 Telegram

Te permite registrar gastos e ingresos escribiéndole un mensaje a tu bot de Telegram, por ejemplo `g 25k almuerzo`.
Solo los chats vinculados pueden usarlo. Aquí solo se explica cómo vincularlo; cómo escribir los mensajes, los
comandos (`/saldo`, `/resumen`, `/ultimos`, `/tarjetas`, `/deshacer`…), cómo pagar una tarjeta y los recordatorios están en
[TELEGRAM_BOT.md](TELEGRAM_BOT.md).

Si la pestaña dice que el bot aún no está configurado, primero hay que crearlo y conectarlo (pasos técnicos en
[TELEGRAM_BOT.md](TELEGRAM_BOT.md) y [DEPLOYMENT.md](DEPLOYMENT.md)).

**Vincular tu chat**

1. **Generar código**. Aparece un código de 8 caracteres que sirve **una vez** y vence en **10 minutos**.
2. Toca **Abrir el bot y vincular** y luego **Iniciar** en Telegram. O, en el chat del bot, envía `/vincular CODIGO`
   (el botón **Copiar** lo copia).
3. El bot te confirma que el chat quedó vinculado. En la app pulsa **Ya lo vinculé: actualizar** y el chat aparece en
   **Chats vinculados**.

Si el código vence, pulsa **Generar otro código**. Para dejar de usar un chat: **Desvincular**. Los movimientos que ya
registraste por Telegram se conservan.

### 12.6 Preferencias

- **Cuenta predeterminada**: elige la cuenta que viene marcada al registrar un movimiento (en la web y en Telegram) y
  pulsa **Guardar**. Solo aparecen cuentas bancarias, billeteras y efectivo.
- **Recordatorios de tarjetas**: cuántos días antes de la fecha límite te avisa el bot de Telegram (1, 2, 3, 5 o 7) o
  **No enviar recordatorios**, y **Guardar**. También te avisa el mismo día y, si se venció sin cubrir el mínimo, al
  día siguiente (ver [6.10](#610-recordatorios-de-pago)).
- **Tu usuario**: tu usuario y tu nombre. Se definen al crear el usuario y no se cambian desde la app.

---

## 13. Glosario

| Término | Qué significa |
|---|---|
| **Abono** | Pago a una tarjeta de crédito por el monto que tú elijas (puede ser menos que el mínimo). |
| **Ajuste** | Movimiento que crea "Cuadrar saldo" para igualar el saldo al del banco. No es ingreso ni gasto. |
| **Archivar** | Esconder una cuenta, cajita, fondo o categoría sin perder su historia. Se puede restaurar. |
| **Avance** | Sacar efectivo con la tarjeta de crédito: es deuda de la tarjeta. Se registra como transferencia desde la tarjeta a tu cuenta o efectivo. |
| **Cajita** | Bolsillo de ahorro que paga intereses diarios con una tasa que puede cambiar (como las de Nu). |
| **Causado** | Interés que ya se ganó con el paso de los días, aunque todavía no te lo hayan pagado. |
| **CDT** | Certificado de depósito a término: le prestas plata al banco por un plazo fijo a una tasa fija. |
| **Cuenta predeterminada** | La que viene elegida al registrar un movimiento. |
| **Cuota de manejo** | Lo que cobra el banco por tener la tarjeta. En la app es un gasto financiero ("Cargo del banco"). |
| **Cupo** | Lo máximo que te presta la tarjeta de crédito. **Cupo disponible** = cupo − lo que debes. |
| **E.A. (efectiva anual)** | Cuánto crece tu plata en un año, con intereses sobre intereses. Sirve para comparar. |
| **Entidad** | El banco, billetera o broker donde tienes un producto. |
| **ETF** | Fondo que se compra y vende en bolsa como una acción y que reúne muchas empresas (por ejemplo, VOO). |
| **Extracto** | El reporte del fondo (su saldo a una fecha) o de la tarjeta (lo que debías al corte, el pago mínimo y la fecha límite). |
| **Fecha de corte** | El día en que la tarjeta cierra el periodo: las compras hasta ese día (inclusive) van en ese extracto. |
| **Fecha límite de pago** | Hasta cuándo puedes pagar el extracto sin mora. |
| **FIC** | Fondo de inversión colectiva: la plata de muchas personas se invierte junta; su valor cambia a diario. |
| **Ganancia no realizada** | Lo que ganarías (o perderías) si vendieras hoy, según el último precio registrado. |
| **Ganancia realizada** | Lo que ganaste (o perdiste) en lo que ya vendiste. |
| **Liquidar** | Registrar que el CDT terminó y el banco te pagó capital más intereses. |
| **Origen** | Cómo llegó un movimiento: Web, Telegram o Automático (creado por la app). |
| **Pago mínimo** | Lo menos que debes pagar del extracto para estar al día. Lo fija el banco; en la app lo copias del extracto. |
| **Pago total** | **Del extracto**: lo que debías al corte. **De la deuda**: todo lo que debes hoy, con las compras después del corte. |
| **Patrimonio** | Todo lo que tienes (cuentas, cajitas, CDTs, fondos e inversiones) menos lo que debes en tarjetas de crédito, en pesos. |
| **Recurrente** | Regla que crea sola un ingreso o gasto que se repite (salario, arriendo). |
| **Rendimiento** | Lo que te pagó una cajita, un CDT o un fondo. Se registra aparte de los ingresos. |
| **Retención en la fuente** | Impuesto que el banco descuenta de los intereses (en CDTs suele ser 4 %). |
| **Saldo a favor** | Cuando pagaste a la tarjeta más de lo que debías: el banco te lo descuenta de las próximas compras. |
| **Tarjeta de crédito** | Te presta plata: cada compra es deuda que pagas después. En la app es una cuenta de deuda. |
| **Tarjeta de débito** | Paga con la plata de tu cuenta, al momento. En la app solo dice con qué tarjeta pagaste. |
| **Tasa de ahorro** | Qué parte de tus ingresos no gastaste: (ingresos − gastos) ÷ ingresos. |
| **Transferencia** | Mover plata entre dos cuentas tuyas. No es ingreso ni gasto. |
| **TRM** | Tasa representativa del mercado: cuántos pesos vale un dólar. En la app la registras tú. |

---

## 14. Preguntas frecuentes

**¿Por qué el saldo de una cuenta no coincide con el de mi banco?**
Casi siempre falta registrar algo (una compra, una cuota de manejo, un rendimiento) o hay algo con la fecha
equivocada. Busca en Movimientos filtrando por esa cuenta (**⋯ → Ver movimientos**). Si no encuentras la diferencia,
usa **Cuadrar saldo** ([5.3](#53-cuadrar-el-saldo-con-el-banco)): la app crea un ajuste por la diferencia.

**¿Por qué un monto en dólares aparece en pesos? ¿Y por qué a veces no aparece en los totales?**
Los totales, el Resumen y el patrimonio están en pesos: lo que está en dólares se convierte con la TRM que registras
en Inversiones. Si no hay TRM registrada (o no la hay para ese mes), esos montos no se suman y la app te lo avisa.
Registra la TRM ([10.4](#104-la-trm-dólar)).

**¿Qué pasa si borro una regla recurrente?**
Deja de crear movimientos nuevos. Los movimientos que ya había creado se quedan en Movimientos; si también quieres
quitarlos, bórralos allí (filtra por origen **Automático** o busca por el nombre del recurrente).

**¿Qué pasa si pauso un recurrente y lo reanudo después?**
Al reanudar sigue con la próxima fecha desde hoy; no crea los movimientos de las fechas que pasaron durante la pausa.
Si alguno sí debía registrarse, anótalo a mano con **Registrar**.

**Edité el monto de un recurrente. ¿Cambian los movimientos que ya creó?**
No. El cambio aplica a los próximos movimientos.

**¿Por qué no puedo eliminar una cuenta (o cajita, o fondo)?**
Porque tiene movimientos: borrarla dañaría tu historia. **Archívala**: deja de aparecer en las listas pero conserva
todo.

**¿Por qué el "estimado hoy" de mi cajita no es igual a lo que dice Nu?**
El estimado lo calcula la app con las tasas que registraste. Si el banco cambió la tasa y no la actualizaste, o
redondea distinto, habrá diferencias. Lo que manda es lo que te pagó el banco: anótalo con **Registrar rendimientos**
y el estimado vuelve a arrancar desde ahí.

**¿Por qué los intereses de mi CDT en la app no son exactamente los del banco?**
La vista previa es un estimado. Al **Liquidar**, copia los intereses y la retención del comprobante del banco: esos
son los que quedan registrados. Si ya liquidaste con valores equivocados, usa **Revertir** y liquida de nuevo.

**Mi CDT ya venció pero sigue en "Activos". ¿Por qué?**
La app no sabe cuándo te pagó el banco. Queda como **Vencido — pendiente por liquidar** hasta que pulses
**Liquidar**.

**Registré un aporte a un fondo y ahora dice que el saldo no cuadra.**
Pasa cuando el aporte (o retiro) tiene fecha anterior a un extracto ya guardado. Abre el detalle del fondo y pulsa
**Recalcular rendimientos**.

**¿Por qué no puedo borrar una compra de acciones desde Movimientos?**
Las operaciones de inversión se editan y se borran desde [Inversiones](#10-inversiones), para que la app pueda revisar
que ninguna venta posterior quede vendiendo unidades que ya no tienes.

**¿Por qué el valor de mis inversiones no cambia?**
La app no consulta precios en internet. Actualízalos con **Actualizar precio** ([10.3](#103-actualizar-precios)).

**¿Por qué pagar la tarjeta no es un gasto?**
Porque el gasto ya se contó el día de la compra. Pagar la tarjeta es mover plata de tu cuenta a la deuda: si también
contara como gasto, ese mercado quedaría dos veces en tus gastos del mes. Lo que sí cuenta aparte, como gasto
financiero, es lo que cobra el banco: intereses y cuota de manejo (**Cargo del banco**).

**¿Por qué mi tarjeta dice "Estimado"?**
Porque el último corte ya pasó y la app todavía no cerró ese extracto (lo hace sola al día siguiente del corte, o al
pagar o registrar el extracto). Mientras tanto te muestra el saldo calculado con tus movimientos, sin pago mínimo.

**¿Por qué no puedo elegir "Pago mínimo"?**
Porque la app no conoce el mínimo: lo pone el banco. Cópialo con **Registrar extracto** y la opción se habilita. Si
dice "Ya está cubierto", ya pagaste el mínimo de ese extracto.

**La deuda de mi tarjeta no coincide con la del banco.**
Casi siempre falta una compra, los intereses o la cuota de manejo. Registra lo que falte (los cargos con **Cargo del
banco**). Si aun así no cuadra, usa **Cuadrar deuda** ([6.7](#67-cuadrar-la-deuda-con-el-banco)).

**Un extracto viejo sigue diciendo "Vencido" aunque ya pagué.**
Si pagaste después de que llegó el extracto siguiente, ese pago cuenta para el siguiente (que ya incluye lo que debías
del anterior). Tu deuda está bien; el estado del extracto viejo se queda como estaba en el historial.

**¿Las transferencias entre mis cuentas cuentan como gasto?**
No. Ni las transferencias, ni los rendimientos, impuestos o ajustes cuentan como ingreso o gasto en el Resumen y los
Tableros.

**¿Qué pasa si archivo una cuenta que tiene recurrentes?**
Sus recurrentes quedan **En pausa · cuenta archivada** y no crean movimientos. Restaura la cuenta o edita el
recurrente para usar otra cuenta.

**¿Puedo borrar una categoría?**
No; puedes archivarla. Deja de aparecer al registrar, pero los movimientos antiguos la conservan.

**Olvidé mi contraseña o perdí el celular con el código.**
Si perdiste el celular, entra con uno de tus **códigos de recuperación**. Si no tienes ninguno o olvidaste la
contraseña, quien administra la app puede restablecerla o desactivar la verificación en dos pasos con un comando en
el servidor. Ver "Recuperar el acceso" en [SECURITY.md](SECURITY.md).

**La app dice "Algo salió mal".**
Pulsa **Reintentar**. Si sigue fallando, pulsa **Ir al resumen** y anota el "Código del error" que aparece para
reportarlo.
