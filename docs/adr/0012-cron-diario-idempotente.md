# 0012. Un solo cron diario de Vercel, con tareas idempotentes

- **Estado:** Aceptada
- **Fecha:** 2026-12-15
- **Relacionadas:** D-25; pasos 13.1 y 13.2

## Contexto

Hay trabajo que debe ocurrir sin que el usuario abra la app: generar los ingresos y gastos recurrentes (salario,
arriendo, suscripciones), recordar los CDTs que vencen y limpiar datos temporales vencidos. El plan Hobby de Vercel solo
permite crons **una vez al día** y los ejecuta en cualquier minuto de la hora programada. Vercel advierte además que una
corrida puede no llegar o llegar **dos veces**, y no reintenta las que fallan.

## Decisión

- **Un solo endpoint** `GET /api/cron/daily`, programado en `vercel.json` a las 11:00 UTC (6:00–6:59 a. m. en Bogotá) y
  protegido con `Authorization: Bearer CRON_SECRET` (sin secreto configurado responde 503 y nunca corre).
- Corre tres tareas **aisladas** (si una falla, las demás siguen; la respuesta es 500 para que se vea en los logs):
  recurrentes vencidos, recordatorios de CDT por Telegram y limpieza.
- **Todas son idempotentes:** los recurrentes "reclaman" cada regla con una actualización condicional y omiten fechas que
  ya tienen movimiento; los recordatorios marcan el día en `TelegramLink.lastCdtReminderOn` antes de enviar (y lo
  liberan si el envío falla); la limpieza solo borra lo vencido. Las corridas perdidas se recuperan solas (los
  recurrentes generan todo lo pendiente hasta hoy).

## Consecuencias

- **Buenas:** compatible con el plan gratuito; repetir la llamada (Vercel o a mano con `curl`) no duplica nada; una sola
  cosa que monitorear.
- **Malas o a vigilar:** los recordatorios llegan entre las 6:00 y las 6:59; si Vercel no entrega una corrida, ese día no
  hay recordatorio de "vence en 3 días"; Vercel ahora llama "legado" a los Cron Jobs (migrar a *Schedules* está en el
  backlog).

## Alternativas

- **Varios crons** (uno por tarea): más configuración y el mismo límite diario.
- **Colas o servicios externos** (QStash, workers): infraestructura extra para tres tareas pequeñas.
- **Generar recurrentes al abrir la app:** no funciona si el usuario no entra, y los recordatorios necesitan correr solos.

## Referencias

`vercel.json`, `src/app/api/cron/daily/route.ts`, `src/modules/cron/*`, `src/modules/recurring/service.ts`,
`src/modules/telegram/notifications.ts`, [ARCHITECTURE.md § 6.5](../ARCHITECTURE.md#65-cron-diario).
