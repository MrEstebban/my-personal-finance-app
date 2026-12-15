import "dotenv/config";
import { resolveTestDatabaseUrl } from "../local-db";

/**
 * Antes de importar `@/lib/db`: elige la base (TEST_DATABASE_URL si existe, si
 * no DATABASE_URL de .env) y se niega a correr contra una remota.
 */
process.env.DATABASE_URL = resolveTestDatabaseUrl("Pruebas de integración");
