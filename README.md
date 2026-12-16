# Mis Finanzas

[![CI](https://github.com/MrEstebban/my-personal-finance-app/actions/workflows/ci.yml/badge.svg)](https://github.com/MrEstebban/my-personal-finance-app/actions/workflows/ci.yml)

App web personal para llevar las finanzas en Colombia: ingresos y gastos, cuentas, tarjetas de crédito y débito,
cajitas, CDTs, fondos de inversión colectiva e inversiones en bolsa, con tableros, un bot de Telegram y acceso protegido con verificación en dos pasos.
Pesos (COP) y dólares (USD), en español.

## Qué hace

- **Resumen del mes**: ingresos, gastos, ahorro, tasa de ahorro, patrimonio (con las deudas de tarjetas restadas),
  gastos por categoría, evolución del patrimonio, deuda y próximo pago de las tarjetas, próximos vencimientos de CDT,
  metas de las cajitas y últimos movimientos.
- **Movimientos**: registrar ingresos, gastos (pagando con una cuenta o una tarjeta) y transferencias (también entre
  monedas) desde cualquier pantalla; historial con filtros (fechas, tipo, cuenta, tarjeta, entidad, categoría, origen,
  monto, texto) y exportación a CSV.
- **Cuentas** de ahorros, billeteras y efectivo, con "cuadrar saldo" contra el banco.
- **Tarjetas de crédito** con deuda, cupo, fechas de corte con historial, extractos (cerrados solos y con el mínimo del
  banco) y pagos con **mínimo, total o abono**; intereses y cuota de manejo como gasto financiero aparte. **Tarjetas
  de débito** para saber con cuál pagaste. Nunca se guarda el número completo de la tarjeta.
- **Cajitas** con historial de tasas, saldo estimado con el interés diario y metas de ahorro.
- **CDTs** con proyección de intereses y retención, liquidación hacia la cuenta que elijas, reversión y renovación.
- **Fondos (FIC)** cuadrados contra el extracto mensual, con rentabilidad por periodo.
- **Inversiones** (ETFs, acciones…): compras, ventas, dividendos, costo promedio, ganancia realizada y no realizada,
  precios y TRM manuales.
- **Tableros**: comparativos por categoría, rentabilidad de cajitas, CDTs y fondos, flujo de caja y tarjetas (gasto
  por tarjeta, intereses y cuotas, evolución de la deuda).
- **Recurrentes** (salario, arriendo, suscripciones, también cargadas a una tarjeta) que se generan solos cada día.
- **Bot de Telegram**: `g 25k almuerzo @nequi` registra un gasto (`@visa` o `@4321` para pagar con una tarjeta);
  consultas de saldo, del mes y de las tarjetas; pagar una tarjeta (`pago tarjeta visa minimo`) siempre con
  confirmación; recordatorios de CDT y de pago de tarjetas; interpretación con IA (Claude) opcional, siempre con
  confirmación.
- **Seguridad**: sin registro público, contraseña + 2FA (Google Authenticator) con códigos de recuperación, sesiones
  revocables.
- Modo oscuro, diseño para celular y escritorio, e instalable como app (PWA).

## Tecnología

Next.js 16 (App Router, React 19, TypeScript) · PostgreSQL con Prisma 7 (Neon en producción) · Tailwind CSS 4 y
shadcn/ui · Recharts · Zod · grammY · Vitest y Playwright · Vercel. Detalle y razones en
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) y en las [decisiones de arquitectura](docs/adr/README.md).

## Arranque rápido (local)

Requisitos: Node.js 22 o superior (recomendado 24) y Git. La guía completa, paso a paso para macOS, está en
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

```bash
git clone https://github.com/MrEstebban/my-personal-finance-app.git
cd my-personal-finance-app
npm install                     # también genera el cliente de Prisma
cp .env.example .env            # completa los secretos (DEPLOYMENT.md § 2.3)
npm run db:dev                  # Postgres local; déjalo abierto en otra terminal
npm run db:deploy               # aplica las migraciones
npm run user:create -- --username <usuario> --name "<Tu nombre>"
npm run dev                     # http://localhost:3000
```

## Comandos principales

| Comando                                                      | Qué hace                                                                                  |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `npm run dev`                                                | App en modo desarrollo                                                                    |
| `npm run check`                                              | Tipos, lint, formato, pruebas unitarias y build (lo mismo que la CI)                      |
| `npm test` · `npm run test:integration` · `npm run test:e2e` | Pruebas unitarias · de integración (BD local) · de humo en el navegador                   |
| `npm run db:dev` · `npm run db:deploy` · `npm run db:studio` | Postgres local · aplicar migraciones · ver la BD                                          |
| `npm run user:create`                                        | Crear usuario, cambiar contraseña (`--reset-password`) o desactivar 2FA (`--disable-2fa`) |
| `npm run bot:dev` · `npm run telegram:set-webhook`           | Bot de Telegram en local · registrar el webhook en producción                             |

La lista completa y los problemas frecuentes están en [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentación

| Documento                                              | Para qué                                                     |
| ------------------------------------------------------ | ------------------------------------------------------------ |
| [Guía de uso](docs/USER_GUIDE.md)                      | Cómo usar cada pantalla                                      |
| [Bot de Telegram](docs/TELEGRAM_BOT.md)                | Crear y vincular el bot, sintaxis de mensajes y comandos     |
| [Instalación y despliegue](docs/DEPLOYMENT.md)         | Entorno local, comandos, Vercel + Neon, problemas frecuentes |
| [Seguridad](docs/SECURITY.md)                          | Amenazas, 2FA, qué hacer si pierdes el celular, secretos     |
| [Arquitectura](docs/ARCHITECTURE.md)                   | Capas, módulos, flujos y modelo de datos con diagramas       |
| [Modelo de datos](docs/DATA_MODEL.md)                  | Cada tabla, sus campos y reglas                              |
| [Cálculos financieros](docs/FINANCIAL_CALCULATIONS.md) | Fórmulas con ejemplos numéricos                              |
| [Sistema de diseño](docs/DESIGN_SYSTEM.md)             | Colores, componentes, gráficas y accesibilidad               |
| [Decisiones de arquitectura](docs/adr/README.md)       | Por qué se eligió cada cosa (ADR)                            |
| [Plan de desarrollo](docs/DEVELOPMENT_PLAN.md)         | Estado de cada paso y registro de lo hecho                   |
| [Plan de pruebas](docs/PLAN_DE_PRUEBAS.md)             | Casos manuales en el navegador                               |

## Estado

Las funciones están construidas y probadas (unitarias, integración, humo E2E y CI). Falta publicar en Vercel + Neon
(Fase 16) y algunos pasos de pulido; el detalle está en el [plan de desarrollo](docs/DEVELOPMENT_PLAN.md).

Proyecto personal, de un solo usuario.
