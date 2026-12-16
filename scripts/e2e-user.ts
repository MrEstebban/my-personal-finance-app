/**
 * Usuario temporal para las pruebas E2E (Playwright, e2e/). Lo usan
 * e2e/global-setup.ts y e2e/global-teardown.ts; no hace falta correrlo a mano.
 *
 *   tsx --conditions=react-server scripts/e2e-user.ts create            → imprime {"username","password",...}
 *   tsx --conditions=react-server scripts/e2e-user.ts delete <usuario>
 *
 * Crea el usuario con las entidades y categorías por defecto y una cuenta de
 * ahorros como predeterminada (sin 2FA). Solo contra una base local.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { resolveTestDatabaseUrl } from "@/test/local-db";

resolveTestDatabaseUrl("Pruebas E2E", { useTestUrl: false });

async function main() {
  // Import dinámico: db.ts lee DATABASE_URL al cargarse.
  const { db } = await import("@/lib/db");
  const { hashPassword } = await import("@/modules/auth/password");
  const { seedUserDefaults } = await import("@/modules/onboarding/defaults");
  const [command, arg] = process.argv.slice(2);
  try {
    if (command === "create") {
      const tag = randomBytes(4).toString("hex");
      const username = `e2e-${tag}`;
      const password = randomBytes(12).toString("base64url");
      const passwordHash = await hashPassword(password);
      const user = await db.$transaction(async (tx) => {
        const created = await tx.user.create({ data: { username, displayName: "Prueba E2E", passwordHash } });
        await seedUserDefaults(tx, created.id);
        const account = await tx.account.create({
          data: { userId: created.id, type: "BANK", name: "Ahorros E2E", openingBalance: 1_000_000 },
        });
        // Segunda cuenta: la prueba de tarjetas paga desde aquí sin cambiar el saldo que revisa la de humo.
        await tx.account.create({
          data: { userId: created.id, type: "BANK", name: "Nómina E2E", openingBalance: 2_000_000 },
        });
        return tx.user.update({ where: { id: created.id }, data: { defaultAccountId: account.id } });
      });
      process.stdout.write(JSON.stringify({ username, password, displayName: user.displayName }));
    } else if (command === "delete" && arg?.startsWith("e2e-")) {
      await db.user.deleteMany({ where: { username: arg } });
      await db.loginAttempt.deleteMany({ where: { username: arg } });
    } else {
      throw new Error("Uso: e2e-user.ts create | delete e2e-<tag>");
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
