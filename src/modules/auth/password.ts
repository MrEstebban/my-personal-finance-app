import "server-only";
import bcrypt from "bcryptjs";

const COST = 12;
export { PASSWORD_MIN_LENGTH } from "./schemas";

/** Hash de relleno: si el usuario no existe igual se compara, para no revelar por tiempo de respuesta qué usuarios existen. */
let dummyHash: Promise<string> | undefined;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

export async function verifyPassword(password: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) {
    dummyHash ??= bcrypt.hash("dummy-password", COST);
    await bcrypt.compare(password, await dummyHash);
    return false;
  }
  return bcrypt.compare(password, hash);
}
