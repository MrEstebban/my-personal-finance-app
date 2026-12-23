# 0017. Préstamos entre personas dentro del libro contable

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Relacionadas:** D-31 a D-34; [0003](0003-libro-contable-unificado.md), [0004](0004-saldos-calculados-en-sql.md),
  [0011](0011-bot-parser-determinista-ia-opcional.md), [0012](0012-cron-diario-idempotente.md),
  [0016](0016-tarjetas-en-el-libro-contable.md); Fase 19 del plan

## Contexto

El usuario le presta dinero a otras personas y a veces le prestan a él. Quiere saber cuánto le deben y cuánto debe,
con o sin **interés mensual**, y registrar los abonos. Hoy se puede simular con una cuenta de efectivo por préstamo y
transferencias, pero la deuda no se ve como deuda en el patrimonio, no hay resumen de "me deben / debo", el interés se
registra a mano y no hay recordatorios (ver la Fase 19 del plan).

Las preguntas abiertas se respondieron el 2026-12-23:

| # | Pregunta | Respuesta del usuario |
|---|---|---|
| 1 | ¿El interés se calcula sobre el saldo que queda o sobre el monto inicial? | Las dos; por defecto sobre el saldo que queda |
| 2 | ¿Cuotas fijas o se paga cuando se puede? | Las dos; por defecto cuando se puede |
| 3 | ¿Los intereses cuentan en "Ingresos del mes" / "Gastos del mes"? | No: aparte, como rendimiento o gasto financiero |
| 4 | ¿Cómo se calcula el interés de un mes en que cambió el capital? | Sobre el capital al inicio del periodo |
| 5 | ¿Un abono paga primero intereses o capital? | Primero los intereses pendientes |
| 6 | ¿Intereses sobre intereses atrasados? | No |
| 7 | ¿Qué pasa si un préstamo no se paga o me perdonan una deuda? | "Dar por perdido" (gasto) / "Me la perdonaron" (ingreso) |
| 8 | ¿Préstamos en dólares? | Solo pesos; dólares al backlog |
| 9 | ¿Qué se puede hacer desde Telegram? | Consultar y registrar, con borrador y confirmación |
| 10 | ¿Recordatorios? | De cobro y de pago, configurables o apagados en Preferencias |

## Decisión

- **Cada préstamo es una cuenta** del libro contable con un tipo nuevo: `LOAN_RECEIVABLE` (*me deben*: activo, saldo
  positivo) o `LOAN_PAYABLE` (*debo*: pasivo, saldo **negativo**, en `LIABILITY_TYPES` como las tarjetas). Una ficha
  `LoanDetails` (1:1 con la cuenta) guarda la persona y las condiciones. Solo en pesos.
- **Movimientos de un préstamo** (todos tocan la cuenta del préstamo):

  | Qué pasa | Movimiento | Efecto |
  |---|---|---|
  | Presto dinero (o presto más) | `TRANSFER` de mi cuenta al préstamo que me deben | No es gasto; el patrimonio no cambia |
  | Me prestan dinero (o más) | `TRANSFER` del préstamo que debo a mi cuenta | No es ingreso; el patrimonio no cambia |
  | Un préstamo que ya existía | Saldo inicial de la cuenta (como la deuda inicial de una tarjeta) | — |
  | Me abonan / abono | `TRANSFER` en sentido contrario | Baja lo que se debe |
  | Interés del mes (me deben) | `YIELD` en el préstamo, `source = SYSTEM` | Rendimiento aparte de "Ingresos del mes" (D-9) |
  | Interés del mes (debo) | `FEE` en el préstamo, `source = SYSTEM` | Gasto financiero aparte de "Gastos del mes" (D-9, D-30) |
  | Dar por perdido (me deben) | `EXPENSE` por lo que falta, categoría "Préstamos incobrables" | Pérdida real: cuenta como gasto; saldo en 0 |
  | Me la perdonaron (debo) | `INCOME` por lo que falta, categoría "Deudas perdonadas" | Ganancia real: cuenta como ingreso; saldo en 0 |

- **Interés mensual** (tasa en %, 0 = sin interés) que se **causa solo** cada mes en el día pactado, **sobre el capital
  pendiente** (por defecto) o **sobre el monto prestado**, usando el capital **al inicio del periodo** (un cambio cuenta
  desde el mes siguiente). **Nunca sobre intereses atrasados.** `LoanInterestCharge`, único por préstamo y periodo,
  evita duplicarlo (como `CardInstallmentCharge`); un abono, desembolso o cambio con fecha anterior recalcula los
  intereses causados desde esa fecha.
- **Cada abono paga primero los intereses pendientes y luego el capital** (art. 1653 del Código Civil). El reparto, el
  capital pendiente y el estado del préstamo se **derivan** de los movimientos; no se guardan.
- **Forma de pago**: **cuando se pueda** (por defecto; fecha esperada opcional) o **cuotas fijas** (número de cuotas y
  día de pago). Con base "saldo" la cuota es fija por el sistema francés (la tabla de 18.13); con base "monto prestado",
  cuota = capital / n + tasa × monto. El estado de cada cuota se deriva de los abonos.
- **Telegram**: consultar (`/prestamos`) y registrar abonos y préstamos nuevos **siempre con borrador y confirmación**;
  recordatorios de cobro y de pago con el esquema idempotente de los de CDT y tarjetas.

## Consecuencias

- **Buenas:** historial, filtros, CSV, saldos y patrimonio funcionan sin casos especiales; prestar o abonar no infla
  gastos ni ingresos; la deuda aparece como pasivo; los intereses quedan registrados sin hacerlo a mano y se ven en
  Tableros; las reglas (intereses primero, sin anatocismo) coinciden con la ley colombiana.
- **Malas o a vigilar:** los dos tipos nuevos deben entrar de forma explícita en cada lista de tipos (formularios,
  Movimientos, Cuentas, patrimonio, bot); los intereses causados dependen de la fecha de cada movimiento, así que un
  abono registrado tarde obliga a recalcular; con "capital al inicio del periodo" el interés de un mes no es exacto por
  días (simplificación aceptada); un préstamo con varias personas o en dólares no está cubierto.

## Alternativas

- **Una cuenta de efectivo por préstamo** (lo que se puede hacer hoy): la deuda no es pasivo, no hay condiciones ni
  intereses automáticos ni resumen.
- **Tabla de préstamos aparte, fuera del libro:** rompe el libro unificado (ADR 0003) y obliga a casos especiales en
  saldos, historial y patrimonio.
- **Un solo tipo de cuenta `LOAN`** con la dirección en la ficha: el patrimonio y los reportes por tipo tendrían que
  mirar la ficha para saber si es activo o pasivo.
- **Calcular los intereses al vuelo** sin registrarlos: no aparecerían en Movimientos, el saldo de la cuenta no
  cuadraría con lo que se debe y los reportes de intereses necesitarían otro camino.
- **Interés proporcional por días:** más exacto, pero difícil de verificar a mano para préstamos entre personas.

## Referencias

Fase 19 de [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md), [ADR 0016](0016-tarjetas-en-el-libro-contable.md) (el mismo
patrón con tarjetas), `src/modules/cards/domain/installments.ts` (tabla de amortización), `src/modules/cards/installment-ledger.ts`
(intereses causados una sola vez), `src/modules/dashboard/domain/net-worth.ts` (`LIABILITY_TYPES`),
`src/modules/telegram/notifications.ts` (recordatorios idempotentes).
