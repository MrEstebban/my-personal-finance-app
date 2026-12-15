import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** vercel.json no tiene tipos: estas pruebas evitan que el cron apunte a una ruta que ya no existe. */
const root = process.cwd();
const config = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8")) as {
  crons: { path: string; schedule: string }[];
};

describe("vercel.json", () => {
  it("programa el cron diario a las 11:00 UTC (6:00 a. m. en Bogotá)", () => {
    expect(config.crons).toEqual([{ path: "/api/cron/daily", schedule: "0 11 * * *" }]);
  });
  it("cada cron apunta a un route handler existente, sin barra final (Vercel no sigue redirecciones)", () => {
    for (const { path } of config.crons) {
      expect(path.endsWith("/")).toBe(false);
      expect(existsSync(join(root, "src/app", path, "route.ts"))).toBe(true);
    }
  });
  it("ningún cron corre más de una vez al día (límite del plan Hobby)", () => {
    for (const { schedule } of config.crons) {
      const [minute, hour] = schedule.split(" ");
      expect(minute).toMatch(/^\d+$/);
      expect(hour).toMatch(/^\d+$/);
    }
  });
});
