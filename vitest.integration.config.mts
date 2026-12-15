import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Pruebas de integración: servicios reales contra una base Postgres local
 * (`npm run test:integration`). Cada prueba crea su propio usuario temporal y lo
 * borra al final (todo cuelga del usuario con onDelete: Cascade).
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.int.test.ts"],
    setupFiles: ["src/test/integration/setup.ts"],
    // Una sola base: los archivos corren uno tras otro.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
