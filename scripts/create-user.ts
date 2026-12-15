/**
 * Crea (o actualiza la contraseña de) un usuario de la app.
 * No hay registro público: esta es la única forma de crear usuarios.
 *
 *   npm run user:create -- --username esteban --name "Esteban"
 *   npm run user:create -- --username esteban --reset-password
 *   npm run user:create -- --username esteban --disable-2fa   (si perdiste el celular)
 *
 * La contraseña se pide por consola (no queda en el historial de la terminal).
 */
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { db } from "@/lib/db";
import { hashPassword, PASSWORD_MIN_LENGTH } from "@/modules/auth/password";
import { seedUserDefaults } from "@/modules/onboarding/defaults";

async function askPassword(): Promise<string> {
  const fromEnv = process.env.NEW_USER_PASSWORD;
  if (fromEnv) return fromEnv;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const password = await rl.question(`Contraseña (mínimo ${PASSWORD_MIN_LENGTH} caracteres): `);
  const confirm = await rl.question("Confirma la contraseña: ");
  rl.close();
  if (password !== confirm) throw new Error("Las contraseñas no coinciden");
  return password;
}

async function main() {
  const { values } = parseArgs({
    options: {
      username: { type: "string" },
      name: { type: "string" },
      "reset-password": { type: "boolean", default: false },
      "disable-2fa": { type: "boolean", default: false },
    },
  });
  const username = values.username?.trim().toLowerCase();
  if (!username) throw new Error("Falta --username");

  const existing = await db.user.findUnique({ where: { username } });

  if (existing && values["disable-2fa"]) {
    await db.user.update({
      where: { id: existing.id },
      data: { totpEnabled: false, totpSecretEnc: null, totpLastStep: null },
    });
    await db.recoveryCode.deleteMany({ where: { userId: existing.id } });
    console.log(`2FA desactivado para "${username}". Actívalo de nuevo desde Configuración.`);
    return;
  }

  if (existing && !values["reset-password"]) {
    throw new Error(`El usuario "${username}" ya existe. Usa --reset-password para cambiar su contraseña.`);
  }

  const password = await askPassword();
  if (password.length < PASSWORD_MIN_LENGTH)
    throw new Error(`La contraseña debe tener mínimo ${PASSWORD_MIN_LENGTH} caracteres`);
  const passwordHash = await hashPassword(password);

  if (existing) {
    await db.user.update({ where: { id: existing.id }, data: { passwordHash } });
    await db.session.deleteMany({ where: { userId: existing.id } });
    console.log(`Contraseña actualizada para "${username}". Se cerraron todas sus sesiones.`);
    return;
  }

  await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { username, displayName: values.name?.trim() || username, passwordHash },
    });
    await seedUserDefaults(tx, user.id);
  });
  console.log(`Usuario "${username}" creado con entidades y categorías por defecto.`);
}

main()
  .catch((error) => {
    console.error(`Error: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
