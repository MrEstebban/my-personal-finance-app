# 0016. Tarjetas de crédito y débito dentro del libro contable

- **Estado:** Aceptada
- **Fecha:** 2026-12-15
- **Relacionadas:** D-27 a D-30; [0003](0003-libro-contable-unificado.md), [0004](0004-saldos-calculados-en-sql.md),
  [0011](0011-bot-parser-determinista-ia-opcional.md), [0012](0012-cron-diario-idempotente.md); Fase 18 del plan

## Contexto

El usuario tiene varias tarjetas de crédito y débito y quiere registrar las tarjetas y los gastos hechos con cada una.
Las de crédito se pagan con **pago mínimo, pago total o abono**, tienen **fecha de corte** y **fecha límite de pago** que
el banco define (y a veces cambia) y generan intereses y cuota de manejo. Todo debe integrarse con lo que ya existe:
Movimientos, Cuentas, Recurrentes, Resumen, Tableros, el cron y el bot de Telegram.

Las preguntas abiertas se respondieron el 2026-12-15:

| # | Pregunta | Respuesta del usuario |
|---|---|---|
| 1 | ¿El gasto con tarjeta de crédito cuenta el día de la compra o al pagar la tarjeta? | El día de la compra |
| 2 | ¿El pago mínimo lo calcula la app o se toma del extracto? | Del extracto del banco |
| 3 | ¿Intereses y cuota de manejo cuentan en "Gastos del mes"? | Aparte, como gasto financiero (D-9), visibles en Tableros |
| 4 | ¿Compras diferidas a cuotas desde el inicio? | No (paso opcional 18.13 para después) |
| 5 | ¿Fecha límite como día fijo del mes o N días después del corte? | Permitir las dos |
| 6 | ¿Compras en dólares? | El valor en pesos que cobra el banco; cupo en USD al backlog |
| 7 | ¿Extracto automático el día de corte o solo a mano? | Automático e idempotente, editable a mano |
| 8 | ¿Pagar la tarjeta desde Telegram? | Sí, siempre con borrador y confirmación |

## Decisión

- **Tarjeta de crédito = una cuenta de tipo `CREDIT_CARD`** en el mismo libro contable. Su saldo es **negativo cuando
  hay deuda** (saldo inicial negativo para la deuda que ya existe al empezar). Tiene una ficha `Card` con nombre,
  franquicia, entidad, cupo y, opcionalmente, los **últimos 4 dígitos**.
- **Tarjeta de débito = medio de pago** de una cuenta de banco o billetera: una ficha `Card` enlazada a esa cuenta. El
  gasto sale de la cuenta y el movimiento guarda qué tarjeta se usó (`Transaction.cardId`).
- **Movimientos con tarjeta de crédito** (todos sobre la cuenta de la tarjeta):

  | Qué pasa | Movimiento | Efecto |
  |---|---|---|
  | Compra | `EXPENSE` en la **fecha de la compra**, con su categoría | Cuenta como gasto de ese mes; la deuda sube |
  | Pago (mínimo, total o abono) | `TRANSFER` desde la cuenta de origen hacia la tarjeta | No es gasto; la deuda baja |
  | Intereses y cuota de manejo | `FEE` | Gasto financiero aparte de "Gastos del mes" (D-9); visible en Tableros |
  | Devolución o reverso | `INCOME` (categoría "Reembolsos") | La deuda baja |
  | Avance en efectivo | `TRANSFER` desde la tarjeta hacia la cuenta o el efectivo | La deuda sube |
  | Compra en dólares | `EXPENSE` por el **valor en pesos** que cobra el banco | Igual que una compra |

- **Ciclo de facturación con historial** (`CardCycle`, como las tasas de las cajitas): día de corte (1–31; en meses
  cortos, el último día) y fecha límite como **día fijo del mes o N días después del corte**, cada uno con "aplica
  desde". Cambiar las fechas no reescribe extractos cerrados.
- **Extractos** (`CardStatement`): el cron diario los **crea al pasar la fecha de corte** con el saldo calculado
  (idempotente, recupera cortes perdidos); el usuario los **edita** con los datos del banco. El **pago mínimo se toma del
  extracto del banco**.
- **Pagos con tipo** (`CardPayment`): *Pago mínimo*, *Pago total* del extracto, *Pago total* de la deuda o *Abono*,
  enlazados al extracto que pagan. El estado del extracto (pendiente, mínimo cubierto, parcial, pagado, vencido) se
  **deriva** de esos pagos y de la fecha límite; no se guarda.
- **Telegram**: registrar con `@tarjeta` (nombre, últimos 4 dígitos o franquicia), consultar con `/tarjetas` y **pagar
  siempre con borrador y confirmación**; recordatorios de pago con el mismo esquema idempotente que los de CDT.
- **Datos sensibles**: nunca se guardan el número completo, la fecha de vencimiento del plástico ni el CVV.
- **Fuera del alcance inicial**: compras diferidas a cuotas (paso opcional 18.13) y cupo internacional en USD (backlog).
  *Adenda (18.13, 2026-12-16):* las cuotas se hicieron sin cambiar la decisión: la compra sigue siendo un `EXPENSE`
  completo en su fecha; `CardInstallmentPlan` define las cuotas, el extracto resta el capital aún sin facturar y los
  intereses de cada cuota son un `FEE` del sistema el día del corte (`CardInstallmentCharge` evita duplicarlos).

## Consecuencias

- **Buenas:** historial, filtros, CSV, saldos, patrimonio (que ya resta saldos negativos) y la mayoría de reportes
  funcionan sin casos especiales; el gasto se ve cuando ocurre y el pago no lo duplica; los extractos coinciden con el
  banco porque el mínimo y, si hace falta, el saldo se toman de él; cambiar la fecha de corte es una operación normal.
- **Malas o a vigilar:** el tipo nuevo `CREDIT_CARD` debe entrar de forma explícita en cada lista de tipos (formularios,
  recurrentes, bot, Cuentas, Resumen); un saldo negativo es la **deuda**, así que la UI debe mostrarlo como "Debes
  $ X" y no como un saldo en rojo confuso; la `TRANSFER` de pago debe enlazarse al extracto correcto (también la que se
  haga desde Movimientos); una compra diferida se debe registrar como tal (paso 18.13) o su saldo queda completo en el
  extracto del mes de la compra.

## Alternativas

- **Tarjeta de crédito como simple "medio de pago"** de una cuenta, sin cuenta propia: no hay dónde guardar la deuda ni
  el saldo del extracto; el gasto solo aparecería al pagar.
- **Registrar el gasto al pagar la tarjeta:** el mes de la compra se vería sin gastos y el del pago con todo junto; se
  pierde la categoría de cada compra.
- **Calcular el pago mínimo en la app:** depende de cuotas, intereses y reglas de cada banco; daría cifras distintas a
  las del extracto.
- **Tabla de movimientos aparte para tarjetas:** rompe el libro unificado (ADR 0003) y obliga a casos especiales en
  saldos, historial y patrimonio.

## Referencias

Fase 18 de [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md), `src/modules/transactions/domain/ledger.ts`,
`src/modules/dashboard/domain/net-worth.ts` (saldos negativos), `src/modules/telegram/notifications.ts` (patrón de
recordatorios idempotentes), `src/modules/pockets` (patrón de historial con "aplica desde").
