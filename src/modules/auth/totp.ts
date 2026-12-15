import "server-only";
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";
import { randomBytes } from "node:crypto";
import { decrypt, encrypt, sha256 } from "@/lib/crypto";

const ISSUER = "Mis Finanzas";
const RECOVERY_CODE_COUNT = 10;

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
  const result = await verify({
    secret: decrypt(encryptedSecret),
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
