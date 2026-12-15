import "server-only";
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";
import { randomBytes } from "node:crypto";
import { decrypt, encrypt, sha256 } from "@/lib/crypto";

const ISSUER = "Mis Finanzas";
const RECOVERY_CODE_COUNT = 10;

/**
 * El secreto guardado no se puede descifrar: casi siempre porque cambió
 * ENCRYPTION_KEY después de activar el 2FA. Los códigos de recuperación siguen
 * sirviendo (se guardan como hash, no cifrados).
 */
export class TotpSecretUnreadableError extends Error {
  constructor() {
    super("No se pudo descifrar el secreto de 2FA (¿cambió ENCRYPTION_KEY?)");
    this.name = "TotpSecretUnreadableError";
  }
}

/** Qué hacer si el secreto no se puede leer (mensaje para la persona). */
export const TOTP_UNREADABLE_HELP =
  "No se pudo verificar el código: la clave de cifrado del servidor cambió después de activar la verificación en dos pasos. " +
  "Entra con un código de recuperación, o desactívala con npm run user:create -- --username <usuario> --disable-2fa y vuelve a activarla.";

export function newTotpSecret(): { secret: string; encrypted: string } {
  const secret = generateSecret();
  return { secret, encrypted: encrypt(secret) };
}

export async function totpQrDataUrl(secret: string, username: string): Promise<string> {
  const uri = generateURI({ issuer: ISSUER, label: username, secret });
  return QRCode.toDataURL(uri, { margin: 1, width: 220 });
}

/**
 * Verifica un código TOTP de 6 dígitos con tolerancia de ±30 s (desfase del
 * reloj del celular). `lastStep` evita que el mismo código se use dos veces.
 * Devuelve el time-step aceptado o null.
 */
export async function verifyTotp(
  encryptedSecret: string,
  code: string,
  lastStep: number | null,
): Promise<number | null> {
  const token = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return null;
  let secret: string;
  try {
    secret = decrypt(encryptedSecret);
  } catch {
    throw new TotpSecretUnreadableError();
  }
  const result = await verify({
    secret,
    token,
    epochTolerance: 30,
    ...(lastStep !== null ? { afterTimeStep: lastStep } : {}),
  });
  // verify() es genérico (HOTP/TOTP); solo el resultado TOTP trae timeStep.
  return result.valid && "timeStep" in result ? result.timeStep : null;
}

// ───────────── Códigos de recuperación ─────────────
// Formato XXXX-XXXX legible. Se guardan solo como hash SHA-256.

export function generateRecoveryCodes(): { plain: string[]; hashes: string[] } {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const plain = Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const bytes = randomBytes(8);
    const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4)}`;
  });
  return { plain, hashes: plain.map(hashRecoveryCode) };
}

export function hashRecoveryCode(code: string): string {
  return sha256(
    code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, ""),
  );
}
