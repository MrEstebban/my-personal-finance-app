# Registro de decisiones de arquitectura (ADR)

Cada archivo registra **una** decisión importante: el contexto en que se tomó, qué se decidió, qué consecuencias trae
(buenas y malas) y qué alternativas había. Sirven para no volver a discutir lo ya decidido y para saber qué revisar si
el contexto cambia. El resumen de todas las decisiones (D-1 a D-26) está en la sección 6 del
[plan de desarrollo](../DEVELOPMENT_PLAN.md#6-decisiones-de-arquitectura-adr-resumidas); aquí se desarrollan las clave.

| ADR | Decisión | Estado | Decisiones del plan |
|---|---|---|---|
| [0001](0001-monolito-modular-nextjs.md) | Monolito modular en Next.js (App Router), páginas siempre dinámicas | Aceptada | D-1, D-2 |
| [0002](0002-postgres-prisma-adapter-pg.md) | PostgreSQL con Prisma 7 y `adapter-pg` (Neon en producción) | Aceptada | D-4 |
| [0003](0003-libro-contable-unificado.md) | Libro contable unificado: todo es `Account` + `Transaction` | Aceptada | D-5, D-8, D-9 |
| [0004](0004-saldos-calculados-en-sql.md) | Saldos calculados en SQL, nunca guardados | Aceptada | D-6 |
| [0005](0005-dinero-tasas-y-fechas.md) | Dinero `Decimal` + `number`, tasas en %, fechas ISO en hora de Bogotá | Aceptada | D-7, D-10, D-11 |
| [0006](0006-autenticacion-propia-2fa.md) | Autenticación propia con 2FA TOTP y tres barreras | Aceptada | D-3, D-12 |
| [0007](0007-server-actions-authedaction.md) | Server Actions con `authedAction` y formularios con `useFormAction` | Aceptada | D-13, D-14, D-15 |
| [0008](0008-cdt-liquidacion-manual.md) | CDTs con liquidación manual en una sola transacción | Aceptada | D-20 |
| [0009](0009-fondos-cuadre-por-extractos.md) | Fondos cuadrados contra el extracto mensual | Aceptada | D-22 |
| [0010](0010-inversiones-precios-manuales.md) | Inversiones con precios y TRM manuales detrás de `PriceProvider` | Aceptada | D-23 |
| [0011](0011-bot-parser-determinista-ia-opcional.md) | Bot de Telegram: parser determinista primero, IA opcional con confirmación | Aceptada | D-24 |
| [0012](0012-cron-diario-idempotente.md) | Un solo cron diario de Vercel, con tareas idempotentes | Aceptada | D-25 |
| [0013](0013-sistema-visual-graficas-accesibles.md) | Sistema visual con tokens y gráficas aptas para daltonismo | Aceptada | D-17, D-18 |
| [0014](0014-pruebas-en-tres-niveles.md) | Pruebas en tres niveles: unitarias, integración con Postgres y humo E2E | Aceptada | — (Fase 15) |
| [0015](0015-pwa-sin-service-worker.md) | PWA instalable sin service worker | Aceptada | — (paso 14.2) |
| [0016](0016-tarjetas-en-el-libro-contable.md) | Tarjetas de crédito y débito dentro del libro contable | Aceptada | D-27 a D-30 (Fase 18) |
| [0017](0017-prestamos-en-el-libro-contable.md) | Préstamos entre personas dentro del libro contable | Aceptada | D-31 a D-34 (Fase 19) |

Las decisiones menores que no tienen ADR propia (filtros en la URL D-19, cajitas D-21, encabezados HTTP D-26,
scripts con `--conditions=react-server` D-16) siguen documentadas en el plan.

## Cómo agregar una ADR

1. Copia [`plantilla.md`](plantilla.md) como `NNNN-titulo-corto.md` con el siguiente número.
2. Escríbela **antes** (o junto con) el cambio de código, en el mismo commit o pull request.
3. Agrégala a la tabla de arriba.
4. Una ADR no se edita para cambiar la decisión: si cambia, se escribe una nueva y la anterior pasa a
   "Reemplazada por [NNNN]".
