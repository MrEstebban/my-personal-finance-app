/**
 * Pruebas que escriben en la BD (integración y E2E) solo corren contra una base
 * local, para no tocar datos reales (Neon) por accidente. Se puede forzar con
 * INTEGRATION_ALLOW_REMOTE=1 (p. ej. una CI con su propia base).
 *
 * `useTestUrl`: las de integración pueden usar una base aparte (TEST_DATABASE_URL);
 * las E2E no, porque el usuario de prueba debe estar en la misma base que lee el servidor.
 */
export function resolveTestDatabaseUrl(label: string, { useTestUrl = true } = {}): string {
  const url = (useTestUrl && process.env.TEST_DATABASE_URL) || process.env.DATABASE_URL;
  if (!url) {
    throw new Error(`${label}: falta DATABASE_URL (o TEST_DATABASE_URL). Levanta la base con npm run db:dev.`);
  }
  const host = new URL(url).hostname;
  const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  if (!isLocal && process.env.INTEGRATION_ALLOW_REMOTE !== "1") {
    throw new Error(
      `${label}: la base "${host}" no es local. Usa la base de npm run db:dev o define TEST_DATABASE_URL.`,
    );
  }
  return url;
}
