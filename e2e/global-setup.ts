import { execSync } from "node:child_process";

/**
 * Crea el usuario temporal de las pruebas (scripts/e2e-user.ts, con el código
 * de la app) y lo deja en E2E_USERNAME / E2E_PASSWORD. La función devuelta la
 * llama Playwright al terminar: borra el usuario y todo lo que registró.
 */
const run = (args: string) =>
  execSync(`npx tsx --conditions=react-server scripts/e2e-user.ts ${args}`, { encoding: "utf8" });

export default function globalSetup() {
  const user = JSON.parse(run("create")) as { username: string; password: string; displayName: string };
  process.env.E2E_USERNAME = user.username;
  process.env.E2E_PASSWORD = user.password;
  process.env.E2E_DISPLAY_NAME = user.displayName;

  return () => {
    run(`delete ${user.username}`);
  };
}
