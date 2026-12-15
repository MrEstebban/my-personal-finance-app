# 0002. PostgreSQL con Prisma 7 y `adapter-pg` (Neon en producción)

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Relacionadas:** D-4; pool limitado en el paso 15.3

## Contexto

Los datos son relacionales (cuentas, movimientos, productos con detalle 1:1, operaciones) y los saldos se agregan con
SQL ([0004](0004-saldos-calculados-en-sql.md)). En producción se usa Neon desde el Marketplace de Vercel; en local, la
base de `prisma dev` (sin Docker). Se quiere un solo camino de código para los dos entornos y un esquema legible que sirva
de documentación.

## Decisión

- **PostgreSQL** como única base de datos.
- **Prisma 7** con el esquema comentado en `prisma/schema.prisma`, migraciones versionadas en `prisma/migrations/` y el
  cliente generado en `src/generated/prisma` (por `postinstall`, no se versiona).
- **`@prisma/adapter-pg`** (driver `pg`) también contra Neon, usando su cadena *pooled*.
- Pool de **máximo 5 conexiones por proceso** (`DATABASE_POOL_MAX`): la base local de `prisma dev` acepta 10 en total y
  la app, el bot local y los scripts la comparten.
- Las migraciones se aplican en cada despliegue (`vercel-build` = `prisma generate && prisma migrate deploy && next build`).

## Consecuencias

- **Buenas:** el mismo código en local, CI (Postgres 17 en un contenedor) y producción; consultas SQL crudas posibles
  donde conviene (`$queryRaw` en `ledgerDeltas`); tipos generados del esquema.
- **Malas o a vigilar:** el cliente generado debe existir antes de compilar o revisar tipos (lo garantiza `postinstall`);
  descargar los motores de Prisma falla detrás de redes que inspeccionan HTTPS (`NODE_OPTIONS=--use-system-ca`); el
  límite de conexiones de `prisma dev` exige no abrir pools grandes.

## Alternativas

- **`@prisma/adapter-neon`** (driver HTTP/WebSocket de Neon): obliga a otro camino para la base local.
- **Drizzle u otro ORM / SQL a mano:** viable, pero Prisma da migraciones y un esquema que se lee como documentación.
- **SQLite:** no está disponible de forma persistente en Vercel.

## Referencias

`prisma/schema.prisma`, `prisma.config.ts`, `src/lib/db.ts`, `package.json` (`vercel-build`), [DATA_MODEL.md](../DATA_MODEL.md).
