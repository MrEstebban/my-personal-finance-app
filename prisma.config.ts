import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
    // Solo para `prisma migrate dev` en local (ver docs/DEPLOYMENT.md).
    shadowDatabaseUrl: process.env["SHADOW_DATABASE_URL"],
  },
});
