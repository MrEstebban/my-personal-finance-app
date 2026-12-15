import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Los módulos de servidor importan "server-only"; en tests es un no-op.
      "server-only": fileURLToPath(new URL("./src/test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Las de integración necesitan BD: van aparte (vitest.integration.config.mts).
    exclude: [...configDefaults.exclude, "src/**/*.int.test.ts"],
  },
});
