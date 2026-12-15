import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Cliente Prisma único por proceso. En desarrollo se guarda en globalThis
 * para que el hot-reload no abra conexiones nuevas en cada cambio.
 *
 * Pool de máximo 5 conexiones por proceso (DATABASE_POOL_MAX para cambiarlo):
 * la base local de `prisma dev` acepta 10 en total, y la app, el bot local y los
 * scripts comparten ese cupo (con el valor por defecto de `pg`, 10, la app sola
 * lo agotaba). En Vercel cada instancia abre su propio pool contra Neon.
 */
function createClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DATABASE_POOL_MAX) || 5,
  });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export type Db = typeof db;
/** Cliente dentro de una transacción interactiva (`db.$transaction(async (tx) => ...)`). */
export type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];
