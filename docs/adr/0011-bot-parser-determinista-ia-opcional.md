# 0011. Bot de Telegram: parser determinista primero, IA opcional con confirmación

- **Estado:** Aceptada
- **Fecha:** 2026-12-13
- **Relacionadas:** D-24; revisión del uso de Claude en el paso 12.4

## Contexto

Registrar un gasto debe ser tan rápido como escribir un mensaje ("g 25k almuerzo @nequi"). Los mensajes reales usan
montos colombianos (25k, 25 mil, 1,5M, "dos palos"), fechas relativas y abreviaturas. Un modelo de lenguaje entiende casi
todo, pero cuesta dinero, depende de la red y puede equivocarse; un error al registrar dinero es peor que no entender.

## Decisión

- Un **parser determinista** (`telegram/parser.ts`) interpreta tipo, monto, fecha, `#categoría` y `@cuenta`; la
  categoría y la cuenta se emparejan de forma difusa con las del usuario y, si faltan, se usan las palabras clave de las
  categorías y la cuenta predeterminada. Lo que el parser entiende **se guarda de inmediato** con botones para deshacer o
  cambiar la categoría.
- **Solo si el parser no encuentra un monto** y hay `ANTHROPIC_API_KEY`, se le pide a Claude (modelo configurable,
  `claude-haiku-5-5` por defecto, salida estructurada) que extraiga el movimiento. El resultado **nunca se guarda sin
  confirmación**: queda como borrador (`TelegramDraft`, 30 minutos) con "Guardar"/"Cancelar".
- Solo responden **chats privados vinculados** con un código de un solo uso generado en la app; el webhook se verifica
  con un secreto. El bot usa el mismo `createTransaction` que la web.

## Consecuencias

- **Buenas:** el caso común es gratis, instantáneo, predecible y probado (pruebas del parser); la IA amplía lo que se
  entiende sin riesgo de registrar algo que el usuario no vio; las mismas reglas en web y bot.
- **Malas o a vigilar:** el parser tiene límites (lo que no tiene monto en cifras va a la IA o no se entiende); el texto
  del mensaje y los nombres de cuentas y categorías se envían a Anthropic cuando se usa la IA.

## Alternativas

- **Solo IA:** costo por mensaje, latencia, dependencia de la red y riesgo de errores silenciosos.
- **Solo comandos estrictos** (`/gasto 25000 almuerzo`): predecible pero incómodo para el uso diario.
- **Guardar directamente lo que diga la IA:** inaceptable para dinero sin una confirmación.

## Referencias

`src/modules/telegram/*`, `src/app/api/telegram/webhook/route.ts`, [TELEGRAM_BOT.md](../TELEGRAM_BOT.md),
[ARCHITECTURE.md § 6.4](../ARCHITECTURE.md#64-mensaje-al-bot-de-telegram).
