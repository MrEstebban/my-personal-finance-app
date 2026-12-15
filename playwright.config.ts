import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas E2E (humo) con Playwright: `npm run test:e2e`.
 *
 * Por defecto compila la app y la levanta con `next start` en el puerto 3210
 * (lo mismo que corre en Vercel), contra la base de .env (debe ser local:
 * `npm run db:dev`). Con E2E_BASE_URL se usa un servidor ya levantado.
 * El usuario de prueba lo crea y lo borra e2e/global-setup.ts.
 */
const PORT = 3210;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL,
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run build && npm run start -- -p ${PORT}`,
        url: `${baseURL}/login`,
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
        stdout: "ignore",
        stderr: "pipe",
      },
});
