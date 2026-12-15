# 0003. Libro contable unificado: todo es `Account` + `Transaction`

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Relacionadas:** D-5, D-8, D-9; [0004](0004-saldos-calculados-en-sql.md)

## Contexto

La app maneja productos muy distintos: cuentas de ahorros, billeteras, efectivo, cajitas con rentabilidad, CDTs, fondos
de inversión colectiva y cuentas de broker. El dinero se mueve entre ellos (liquidar un CDT hacia una cajita, fondear un
fondo desde el banco) y el usuario quiere un historial general, saldos correctos y un patrimonio total. Con un modelo
por producto, cada combinación necesitaría su propio caso especial.

## Decisión

- **Todo lo que guarda dinero es una `Account`** con un `type` (`BANK`, `WALLET`, `CASH`, `POCKET`, `CDT`, `FUND`,
  `BROKERAGE`) y, si lo necesita, una tabla de detalle 1:1 (`PocketDetails`, `CdtDetails`, `FundDetails`).
- **Todo movimiento de dinero es una `Transaction`** con un tipo y un efecto definido sobre el saldo:
  `INCOME`/`INVESTMENT_SELL` suman; `EXPENSE`/`TAX`/`FEE`/`INVESTMENT_BUY` restan; `YIELD` y `ADJUSTMENT` llevan signo;
  `TRANSFER` resta en el origen y suma `counterpartAmount ?? amount` en el destino (permite COP → USD).
- Rendimientos, impuestos y comisiones son **tipos propios**, separados de ingresos y gastos, para no inflar el "ingreso
  del mes". El origen se marca con `source` (`WEB`, `TELEGRAM`, `SYSTEM`).
- La regla vive en un solo lugar: `modules/transactions/domain/ledger.ts` (`accountDelta` y su equivalente SQL
  `SQL_ACCOUNT_DELTA`, que deben coincidir).

## Consecuencias

- **Buenas:** historial, filtros, CSV, saldos, transferencias y patrimonio funcionan igual para todos los productos; un
  producto nuevo solo agrega su detalle y sus reglas de dominio; los movimientos automáticos (liquidación, extractos,
  operaciones) son movimientos normales que el usuario ve en Movimientos.
- **Malas o a vigilar:** la convención de signos debe respetarse en todas partes (TS y SQL); los tipos con signo
  (`YIELD`, `ADJUSTMENT`) son la excepción a "monto siempre positivo"; los reportes deben elegir qué tipos cuentan
  como ingreso/gasto.

## Alternativas

- **Tablas por producto** (`cdt_movements`, `fund_movements`…): saldos y patrimonio con uniones y casos especiales.
- **Partida doble completa** (débitos/créditos y cuentas contables): más rigor del que necesita una app personal y
  más difícil de entender para el usuario.

## Referencias

`prisma/schema.prisma`, `src/modules/transactions/domain/ledger.ts`, [ARCHITECTURE.md § 7](../ARCHITECTURE.md#7-modelo-de-datos),
[DATA_MODEL.md](../DATA_MODEL.md).
