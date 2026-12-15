import "dotenv/config";

/**
 * Antes de importar `@/lib/db`: elige la base y se niega a correr contra una
 * remota (Neon) para no tocar datos reales por accidente.
 *  - TEST_DATABASE_URL si existe (p. ej. la base de servicio de la CI); si no, DATABASE_URL de .env.
 *  - Solo hosts locales, salvo INTEGRATION_ALLOW_REMOTE=1.
 */
const url = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  throw new Error("Pruebas de integración: falta DATABASE_URL (o TEST_DATABASE_URL). Levanta la base con npm run db:dev.");
}
const host = new URL(url).hostname;
const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
if (!isLocal && process.env.INTEGRATION_ALLOW_REMOTE !== "1") {
  throw new Error(
    `Pruebas de integración: la base "${host}" no es local. Usa la base de npm run db:dev o define TEST_DATABASE_URL.`,
  );
}
process.env.DATABASE_URL = url;
